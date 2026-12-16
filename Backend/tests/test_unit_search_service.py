import asyncio
import json
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.config import Settings
from app.controllers.item_controller import ItemController
from app.controllers.search_controller import SearchController
from app.models.orm import ScienceItem, SearchQuery
from app.models.schemas import ScienceItemCreate, SearchResponse
from app.services.nasa_client import NasaApiClient
from app.services.search_service import SearchService


def _make_mock_nasa_client(
    items: list[dict[str, str | None]],
    call_counter: list[str],
) -> NasaApiClient:
    def handler(request: httpx.Request) -> httpx.Response:
        call_counter.append(request.url.params["q"])
        api_items = [
            {
                "data": [
                    {
                        "nasa_id": item["nasa_id"],
                        "title": item["title"],
                        "description": item["description"],
                        "date_created": item["date_created"],
                    }
                ],
                "links": ([{"href": item["image_url"]}] if item["image_url"] else []),
            }
            for item in items
        ]
        return httpx.Response(200, json={"collection": {"items": api_items}})

    NasaApiClient.reset_instance()
    return NasaApiClient(transport=httpx.MockTransport(handler))


def test_search_service_is_singleton_and_default_dependencies(
    db_session: Session,
) -> None:
    service = SearchService()
    assert service is SearchService()
    assert isinstance(service._nasa_client, NasaApiClient)

    controller = SearchController()
    assert controller is SearchController()
    assert isinstance(controller._nasa_client, NasaApiClient)
    assert isinstance(controller._search_service, SearchService)

    dummy_response = SearchResponse(origin="database", query="mars", count=0, items=[])
    mock_service = AsyncMock()
    mock_service.search = AsyncMock(return_value=dummy_response)
    mock_service.stream_results = lambda res: iter([])
    SearchController.reset_instance()
    ctrl_with_mock = SearchController(search_service=mock_service)

    asyncio.run(ctrl_with_mock.search(db_session, "mars"))
    mock_service.search.assert_awaited_once_with(db_session, "mars", limit=20)

    mock_service.search.reset_mock()
    asyncio.run(ctrl_with_mock.stream_search(db_session, "mars"))
    mock_service.search.assert_awaited_once_with(db_session, "mars", limit=20)


def test_search_service_default_limit_is_20(db_session: Session) -> None:
    calls: list[str] = []
    batch = [
        {
            "nasa_id": f"MARS-DEF-{idx}",
            "title": f"Mars Default {idx}",
            "description": "Default limit test",
            "image_url": None,
            "date_created": None,
        }
        for idx in range(21)
    ]
    nasa_client = _make_mock_nasa_client(batch, calls)
    SearchService.reset_instance()
    service = SearchService(nasa_client=nasa_client)

    from_nasa = asyncio.run(service.search(db_session, "mars"))
    assert from_nasa.origin == "nasa_api"
    assert from_nasa.count == 20
    assert len(from_nasa.items) == 20

    # Add 21st matching item to DB and verify local DB search default limit is also 20
    ItemController().create_item(
        db_session, ScienceItemCreate(title="Mars Default Extra", query_tag="mars")
    )
    from_db = asyncio.run(service.search(db_session, "mars"))
    assert from_db.origin == "database"
    assert from_db.count == 20
    assert len(from_db.items) == 20


def test_search_service_rejects_empty_query(db_session: Session) -> None:
    service = SearchService()
    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(service.search(db_session, "   ", limit=10))
    assert exc_info.value.status_code == 422
    assert exc_info.value.detail == "Query parameter 'q' must not be empty"


def test_search_service_empty_db_queries_nasa_then_serves_from_db(
    db_session: Session,
) -> None:
    calls: list[str] = []
    nasa_client = _make_mock_nasa_client(
        [
            {
                "nasa_id": "MARS-1",
                "title": "Curiosity Rover",
                "description": "Gale Crater exploration",
                "image_url": "https://images-assets.nasa.gov/mars1.jpg",
                "date_created": "2023-05-01T00:00:00Z",
            },
            {
                "nasa_id": "MARS-1",
                "title": "Duplicate In Same Batch",
                "description": "Should be deduplicated",
                "image_url": "https://images-assets.nasa.gov/mars1-dup.jpg",
                "date_created": "2023-05-01T00:00:00Z",
            },
            {
                "nasa_id": None,
                "title": "Mars Panorama No ID",
                "description": "Item without nasa_id",
                "image_url": None,
                "date_created": None,
            },
        ],
        calls,
    )
    SearchService.reset_instance()
    service = SearchService(nasa_client=nasa_client)

    first = asyncio.run(service.search(db_session, "  Mars  ", limit=20))
    assert first.origin == "nasa_api"
    assert first.query == "mars"
    assert first.count == 2
    assert len(first.items) == 2
    assert first.items[0].nasa_id == "MARS-1"
    assert first.items[0].source == "nasa_api"
    assert first.items[0].query_tag == "mars"
    assert first.items[1].nasa_id is None
    assert calls == ["mars"]

    stored_query = (
        db_session.query(SearchQuery).filter(SearchQuery.query_text == "mars").one()
    )
    assert stored_query.results_count == 2
    assert stored_query.origin == "nasa_api"

    second = asyncio.run(service.search(db_session, "MARS", limit=1))
    assert second.origin == "database"
    assert second.query == "mars"
    assert second.count == 1
    assert second.items[0].id == first.items[0].id
    assert calls == ["mars"]

    # Mutate stored item text so only search_query_id links it to "mars"
    db_item = db_session.get(ScienceItem, first.items[0].id)
    assert db_item is not None
    db_item.title = "Renamed Entry"
    db_item.description = "Completely different text"
    db_item.query_tag = "other"
    db_session.commit()

    by_query_fk = asyncio.run(service.search(db_session, "mars", limit=1))
    assert by_query_fk.origin == "database"
    assert by_query_fk.items[0].id == first.items[0].id
    assert calls == ["mars"]


def test_search_service_finds_manual_items_in_db_before_nasa(
    db_session: Session,
) -> None:
    ItemController().create_item(
        db_session,
        ScienceItemCreate(
            title="Saturn Rings Overview",
            description="Cassini imagery of icy rings",
            query_tag="saturn",
        ),
    )

    calls: list[str] = []
    nasa_client = _make_mock_nasa_client([], calls)
    SearchService.reset_instance()
    service = SearchService(nasa_client=nasa_client)

    by_title = asyncio.run(service.search(db_session, "rings", limit=10))
    assert by_title.origin == "database"
    assert by_title.count == 1
    assert by_title.items[0].title == "Saturn Rings Overview"

    by_desc = asyncio.run(service.search(db_session, "cassini", limit=10))
    assert by_desc.origin == "database"
    assert by_desc.count == 1

    assert calls == []


def test_search_service_falls_back_to_nasa_and_deduplicates_existing_nasa_id(
    db_session: Session,
) -> None:
    calls: list[str] = []
    first_client = _make_mock_nasa_client(
        [
            {
                "nasa_id": "SHARED-ID",
                "title": "Hubble Deep Field",
                "description": "Galaxies in deep space",
                "image_url": "https://images-assets.nasa.gov/hubble.jpg",
                "date_created": "2020-01-01T00:00:00Z",
            }
        ],
        calls,
    )
    SearchService.reset_instance()
    first_service = SearchService(nasa_client=first_client)

    first = asyncio.run(first_service.search(db_session, "hubble", limit=10))
    assert first.origin == "nasa_api"
    assert first.count == 1

    # Query something that does not match DB; NASA returns existing nasa_id
    # FIRST followed by a brand-new item (kills continue -> break mutation)
    second_client = _make_mock_nasa_client(
        [
            {
                "nasa_id": "SHARED-ID",
                "title": "Hubble Deep Field Duplicate",
                "description": "Existing item",
                "image_url": "https://images-assets.nasa.gov/hubble.jpg",
                "date_created": "2020-01-01T00:00:00Z",
            },
            {
                "nasa_id": "QUASAR-NEW",
                "title": "Quasar Jet",
                "description": "Active galactic nucleus",
                "image_url": "https://images-assets.nasa.gov/quasar.jpg",
                "date_created": "2021-01-01T00:00:00Z",
            },
        ],
        calls,
    )
    SearchService.reset_instance()
    second_service = SearchService(nasa_client=second_client)

    second = asyncio.run(second_service.search(db_session, "quasar", limit=10))
    assert second.origin == "nasa_api"
    assert second.count == 2
    assert second.items[0].id == first.items[0].id
    assert second.items[1].nasa_id == "QUASAR-NEW"
    assert db_session.query(ScienceItem).count() == 2
    assert calls == ["hubble", "quasar"]


def test_search_service_refetches_and_updates_search_query_when_items_deleted(
    db_session: Session,
) -> None:
    calls: list[str] = []
    nasa_client = _make_mock_nasa_client(
        [
            {
                "nasa_id": "MOON-1",
                "title": "Lunar Crater",
                "description": "Tycho crater",
                "image_url": "https://images-assets.nasa.gov/moon1.jpg",
                "date_created": "2021-01-01T00:00:00Z",
            }
        ],
        calls,
    )
    SearchService.reset_instance()
    service = SearchService(nasa_client=nasa_client)

    first = asyncio.run(service.search(db_session, "moon", limit=10))
    assert first.origin == "nasa_api"

    # Keep another item so DB is non-empty, delete moon item, and mark query origin
    # as "database" to verify refetch resets SearchQuery.origin back to "nasa_api"
    ItemController().create_item(db_session, ScienceItemCreate(title="Unrelated Entry"))
    ItemController().delete_item(db_session, first.items[0].id)
    sq_before = db_session.query(SearchQuery).filter_by(query_text="moon").one()
    sq_before.origin = "database"
    db_session.commit()

    refetched = asyncio.run(service.search(db_session, "moon", limit=10))
    assert refetched.origin == "nasa_api"
    assert refetched.count == 1
    sq_after = db_session.query(SearchQuery).filter_by(query_text="moon").one()
    assert sq_after.origin == "nasa_api"
    assert db_session.query(SearchQuery).filter_by(query_text="moon").count() == 1
    assert calls == ["moon", "moon"]


def test_search_service_returns_502_on_nasa_http_error(
    db_session: Session,
) -> None:
    def failing_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Network down", request=request)

    NasaApiClient.reset_instance()
    SearchService.reset_instance()
    service = SearchService(
        nasa_client=NasaApiClient(transport=httpx.MockTransport(failing_handler))
    )

    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(service.search(db_session, "jupiter", limit=5))
    assert exc_info.value.status_code == 502
    assert exc_info.value.detail == "Failed to fetch data from NASA API"


def test_search_service_stream_ndjson_respects_delay(
    db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    ItemController().create_item(
        db_session,
        ScienceItemCreate(title="Europa Ice", query_tag="europa"),
    )

    service = SearchService()
    result = asyncio.run(service.search(db_session, "europa", limit=10))

    async def collect_lines() -> list[dict]:
        return [json.loads(line) async for line in service.stream_results(result)]

    with patch(
        "app.services.search_service.asyncio.sleep", new_callable=AsyncMock
    ) as mock_sleep:
        lines = asyncio.run(collect_lines())
        mock_sleep.assert_not_awaited()

    assert lines[0] == {
        "type": "meta",
        "origin": "database",
        "query": "europa",
        "total": 1,
    }
    assert lines[1]["type"] == "item"
    assert lines[1]["data"]["title"] == "Europa Ice"
    assert lines[2] == {"type": "done"}

    monkeypatch.setenv("STREAM_ITEM_DELAY_MS", "1")
    Settings.reset_instance()
    with patch(
        "app.services.search_service.asyncio.sleep", new_callable=AsyncMock
    ) as mock_sleep:
        asyncio.run(collect_lines())
        mock_sleep.assert_awaited_once_with(0.001)

    monkeypatch.setenv("STREAM_ITEM_DELAY_MS", "50")
    Settings.reset_instance()
    with patch(
        "app.services.search_service.asyncio.sleep", new_callable=AsyncMock
    ) as mock_sleep:
        asyncio.run(collect_lines())
        mock_sleep.assert_awaited_once_with(0.05)
