import asyncio
from datetime import timedelta

import httpx
import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.config import Settings
from app.models.orm import ScienceItem
from app.services.translation_service import TranslationService


def test_translation_service_is_singleton_and_resets() -> None:
    first = TranslationService()
    second = TranslationService()
    assert first is second

    TranslationService.reset_instance()
    third = TranslationService()
    assert third is not first


def test_translation_service_create_async_client_uses_timeout() -> None:
    settings = Settings()
    client = TranslationService().create_async_client()
    try:
        assert isinstance(client, httpx.AsyncClient)
        assert client.timeout.connect == settings.nasa_api_timeout
        assert client.follow_redirects is True
    finally:
        asyncio.run(client.aclose())


def test_translate_to_polish_request_params_and_segment_joining() -> None:
    captured_requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_requests.append(request)
        payload = [
            [
                ["Łazik ", "Mars "],
                ["marsjański", "Rover"],
                None,
                "not-a-list",
                [],
                [123, "non-string-translation"],
                [" w akcji"],
            ],
            None,
            "en",
        ]
        return httpx.Response(200, json=payload)

    service = TranslationService(transport=httpx.MockTransport(handler))
    translated = asyncio.run(service.translate_to_polish("Mars Rover in action"))

    assert translated == "Łazik marsjański w akcji"
    assert len(captured_requests) == 1
    req = captured_requests[0]
    assert str(req.url).startswith(
        "https://translate.googleapis.com/translate_a/single"
    )
    assert req.url.params["client"] == "gtx"
    assert req.url.params["sl"] == "auto"
    assert req.url.params["tl"] == "pl"
    assert req.url.params["dt"] == "t"
    assert req.url.params["q"] == "Mars Rover in action"


@pytest.mark.parametrize(
    "response_factory",
    [
        lambda req: httpx.Response(503, text="Service unavailable"),
        lambda req: (_ for _ in ()).throw(
            httpx.ConnectError("Connection refused", request=req)
        ),
        lambda req: httpx.Response(200, content=b"not-valid-json"),
        lambda req: httpx.Response(200, json={"unexpected": "dict"}),
        lambda req: httpx.Response(200, json=[]),
        lambda req: httpx.Response(200, json=[None, "en"]),
        lambda req: httpx.Response(200, json=[[], None, "en"]),
        lambda req: httpx.Response(200, json=[[["   ", "Mars"]], None, "en"]),
        lambda req: httpx.Response(200, json=[[[123, "Mars"]], None, "en"]),
    ],
)
def test_translate_to_polish_raises_502_on_errors_and_malformed_payloads(
    response_factory,
) -> None:
    TranslationService.reset_instance()
    service = TranslationService(transport=httpx.MockTransport(response_factory))

    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(service.translate_to_polish("Mars Rover"))

    assert exc_info.value.status_code == 502
    assert exc_info.value.detail == "Failed to translate item"


def test_translate_item_404_when_missing(db_session: Session) -> None:
    service = TranslationService()
    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(service.translate_item(db_session, 99999))

    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == "Item not found"


def test_translate_item_translates_caches_and_handles_partial_and_empty_descriptions(
    db_session: Session,
) -> None:
    translated_inputs: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        text = request.url.params["q"]
        translated_inputs.append(text)
        mapping = {
            "Mars Rover": "Łazik marsjański",
            "Red planet explorer": "Eksplorator czerwonej planety",
            "Updated Rover": "Zaktualizowany łazik",
            "Updated description": "Zaktualizowany opis",
            "No Desc Title": "Tytuł bez opisu",
            "Blank Desc Title": "Tytuł z pustym opisem",
        }
        return httpx.Response(200, json=[[[mapping[text], text]], None, "en"])

    service = TranslationService(transport=httpx.MockTransport(handler))

    # 1. Item with title and description -> translates both, updates updated_at
    item = ScienceItem(title="Mars Rover", description="Red planet explorer")
    db_session.add(item)
    db_session.commit()
    db_session.refresh(item)
    item.updated_at = item.updated_at - timedelta(seconds=10)
    db_session.commit()
    previous_updated_at = item.updated_at

    first = asyncio.run(service.translate_item(db_session, item.id))
    assert first.title_pl == "Łazik marsjański"
    assert first.description_pl == "Eksplorator czerwonej planety"
    assert first.updated_at > previous_updated_at
    assert translated_inputs == ["Mars Rover", "Red planet explorer"]

    # 2. Second call hits DB cache -> 0 external calls, updated_at unchanged
    cached_updated_at = first.updated_at
    second = asyncio.run(service.translate_item(db_session, item.id))
    assert second.title_pl == "Łazik marsjański"
    assert second.description_pl == "Eksplorator czerwonej planety"
    assert second.updated_at == cached_updated_at
    assert translated_inputs == ["Mars Rover", "Red planet explorer"]

    # 3. Partial cache: only title_pl cleared -> translates ONLY title
    item.title = "Updated Rover"
    item.title_pl = None
    db_session.commit()
    partial_title = asyncio.run(service.translate_item(db_session, item.id))
    assert partial_title.title_pl == "Zaktualizowany łazik"
    assert partial_title.description_pl == "Eksplorator czerwonej planety"
    assert translated_inputs == [
        "Mars Rover",
        "Red planet explorer",
        "Updated Rover",
    ]

    # 4. Partial cache: only description_pl cleared -> translates ONLY description
    item.description = "Updated description"
    item.description_pl = None
    db_session.commit()
    partial_desc = asyncio.run(service.translate_item(db_session, item.id))
    assert partial_desc.title_pl == "Zaktualizowany łazik"
    assert partial_desc.description_pl == "Zaktualizowany opis"
    assert translated_inputs == [
        "Mars Rover",
        "Red planet explorer",
        "Updated Rover",
        "Updated description",
    ]

    # 5. Item with description=None -> translates only title, second call cached
    no_desc = ScienceItem(title="No Desc Title", description=None)
    db_session.add(no_desc)
    db_session.commit()
    db_session.refresh(no_desc)
    translated_inputs.clear()

    no_desc_first = asyncio.run(service.translate_item(db_session, no_desc.id))
    assert no_desc_first.title_pl == "Tytuł bez opisu"
    assert no_desc_first.description_pl is None
    assert translated_inputs == ["No Desc Title"]

    no_desc_second = asyncio.run(service.translate_item(db_session, no_desc.id))
    assert no_desc_second.title_pl == "Tytuł bez opisu"
    assert no_desc_second.description_pl is None
    assert translated_inputs == ["No Desc Title"]

    # 6. Item with whitespace-only description -> translates only title, cached after
    blank_desc = ScienceItem(title="Blank Desc Title", description="   ")
    db_session.add(blank_desc)
    db_session.commit()
    db_session.refresh(blank_desc)
    translated_inputs.clear()

    blank_first = asyncio.run(service.translate_item(db_session, blank_desc.id))
    assert blank_first.title_pl == "Tytuł z pustym opisem"
    assert blank_first.description_pl is None
    assert translated_inputs == ["Blank Desc Title"]

    blank_second = asyncio.run(service.translate_item(db_session, blank_desc.id))
    assert blank_second.title_pl == "Tytuł z pustym opisem"
    assert blank_second.description_pl is None
    assert translated_inputs == ["Blank Desc Title"]
