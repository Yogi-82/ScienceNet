import json
from unittest.mock import patch

import httpx
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient

from app.controllers.item_controller import ItemController
from app.controllers.search_controller import SearchController
from app.services.nasa_client import NasaApiClient
from app.services.search_service import SearchService
from app.services.translation_service import TranslationService
from app.views.health_view import router as health_router
from app.views.item_view import router as item_router
from app.views.search_view import router as search_router


def _install_mock_transport(handler) -> None:
    NasaApiClient.reset_instance()
    SearchService.reset_instance()
    SearchController.reset_instance()
    client = NasaApiClient(transport=httpx.MockTransport(handler))
    service = SearchService(nasa_client=client)
    SearchController(search_service=service, nasa_client=client)


def _install_mock_translation_transport(handler) -> None:
    TranslationService.reset_instance()
    ItemController.reset_instance()
    service = TranslationService(transport=httpx.MockTransport(handler))
    ItemController(translation_service=service)


def test_health_endpoint_and_cors(client: TestClient) -> None:
    response = client.get(
        "/api/health",
        headers={"Origin": "http://localhost:3000"},
    )
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert (
        response.headers.get("access-control-allow-origin") == "http://localhost:3000"
    )
    assert response.headers.get("access-control-allow-credentials") == "true"

    preflight = client.options(
        "/api/items",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "DELETE",
            "Access-Control-Request-Headers": "X-Custom-Header",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers.get("access-control-allow-credentials") == "true"
    assert "DELETE" in preflight.headers.get("access-control-allow-methods", "")
    assert "X-Custom-Header" in preflight.headers.get(
        "access-control-allow-headers", ""
    )

    cors_mw = next(mw for mw in client.app.user_middleware if mw.cls is CORSMiddleware)
    assert cors_mw.kwargs["allow_credentials"] is True
    assert cors_mw.kwargs["allow_methods"] == ["*"]
    assert cors_mw.kwargs["allow_headers"] == ["*"]
    assert cors_mw.kwargs["allow_origins"] == [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]


def test_router_tags_and_openapi_parameter_contracts(client: TestClient) -> None:
    assert health_router.tags == ["health"]
    assert item_router.tags == ["items"]
    assert search_router.tags == ["search"]

    spec = client.get("/openapi.json").json()
    assert spec["info"]["title"] == "ScienceNet API"

    assert spec["paths"]["/api/health"]["get"]["tags"] == ["health"]
    assert spec["paths"]["/api/items"]["get"]["tags"] == ["items"]
    assert spec["paths"]["/api/items/{item_id}/translate"]["post"]["tags"] == ["items"]
    assert spec["paths"]["/api/search"]["get"]["tags"] == ["search"]
    assert spec["paths"]["/api/search/stream"]["get"]["tags"] == ["search"]

    items_params = {
        p["name"]: p["schema"] for p in spec["paths"]["/api/items"]["get"]["parameters"]
    }
    assert items_params["skip"]["default"] == 0
    assert items_params["skip"]["minimum"] == 0
    assert items_params["limit"]["default"] == 50
    assert items_params["limit"]["minimum"] == 1
    assert items_params["limit"]["maximum"] == 200

    for path in ("/api/search", "/api/search/stream"):
        params = {
            p["name"]: p["schema"] for p in spec["paths"][path]["get"]["parameters"]
        }
        assert params["q"]["minLength"] == 1
        assert params["limit"]["default"] == 20
        assert params["limit"]["minimum"] == 1
        assert params["limit"]["maximum"] == 100


def test_items_full_crud_lifecycle(client: TestClient) -> None:
    create_resp = client.post(
        "/api/items",
        json={
            "title": "James Webb Telescope",
            "description": "Infrared space observatory",
            "image_url": "https://images-assets.nasa.gov/jwst.jpg",
            "query_tag": "jwst",
            "date_created": "2022-07-12",
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    item_id = created["id"]
    assert created["title"] == "James Webb Telescope"
    assert created["source"] == "manual"
    assert created["nasa_id"] is None

    list_resp = client.get("/api/items?skip=0&limit=50&q=webb&source=manual")
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 1
    assert list_resp.json()[0]["id"] == item_id

    get_resp = client.get(f"/api/items/{item_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["description"] == "Infrared space observatory"

    put_resp = client.put(
        f"/api/items/{item_id}",
        json={"title": "JWST Deep Field", "query_tag": "deep field"},
    )
    assert put_resp.status_code == 200
    assert put_resp.json()["title"] == "JWST Deep Field"
    assert put_resp.json()["query_tag"] == "deep field"

    patch_resp = client.patch(
        f"/api/items/{item_id}",
        json={"description": "Updated infrared view"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["title"] == "JWST Deep Field"
    assert patch_resp.json()["description"] == "Updated infrared view"

    del_resp = client.delete(f"/api/items/{item_id}")
    assert del_resp.status_code == 204
    assert del_resp.content == b""

    assert client.get(f"/api/items/{item_id}").status_code == 404
    assert client.delete(f"/api/items/{item_id}").status_code == 404


def test_items_validation_errors(client: TestClient) -> None:
    assert client.post("/api/items", json={"title": ""}).status_code == 422
    assert client.post("/api/items", json={"title": "   "}).status_code == 422
    assert client.get("/api/items?skip=0").status_code == 200
    assert client.get("/api/items?skip=-1").status_code == 422
    assert client.get("/api/items?limit=0").status_code == 422
    assert client.get("/api/items?limit=201").status_code == 422

    created = client.post("/api/items", json={"title": "Valid Item"}).json()
    patch_null = client.patch(f"/api/items/{created['id']}", json={"title": None})
    assert patch_null.status_code == 422


def test_items_default_limit_50_over_http(client: TestClient) -> None:
    for idx in range(51):
        resp = client.post("/api/items", json={"title": f"HTTP Item {idx}"})
        assert resp.status_code == 201

    default_resp = client.get("/api/items")
    assert default_resp.status_code == 200
    assert len(default_resp.json()) == 50


def test_search_and_stream_endpoints_nasa_then_database(
    client: TestClient,
) -> None:
    nasa_calls: list[str] = []

    def nasa_handler(request: httpx.Request) -> httpx.Response:
        nasa_calls.append(request.url.params["q"])
        return httpx.Response(
            200,
            json={
                "collection": {
                    "items": [
                        {
                            "data": [
                                {
                                    "nasa_id": "NEBULA-42",
                                    "title": "Orion Nebula",
                                    "description": "Star-forming region",
                                    "date_created": "2023-01-10T00:00:00Z",
                                }
                            ],
                            "links": [
                                {"href": "https://images-assets.nasa.gov/orion.jpg"}
                            ],
                        }
                    ]
                }
            },
        )

    _install_mock_transport(nasa_handler)

    first = client.get("/api/search?q=Orion&limit=10")
    assert first.status_code == 200
    body = first.json()
    assert body["origin"] == "nasa_api"
    assert body["query"] == "orion"
    assert body["count"] == 1
    assert body["items"][0]["nasa_id"] == "NEBULA-42"
    assert nasa_calls == ["orion"]

    second = client.get("/api/search?q=orion&limit=10")
    assert second.status_code == 200
    assert second.json()["origin"] == "database"
    assert second.json()["count"] == 1
    assert nasa_calls == ["orion"]

    stream_resp = client.get("/api/search/stream?q=orion&limit=10")
    assert stream_resp.status_code == 200
    assert stream_resp.headers["content-type"].startswith("application/x-ndjson")
    assert stream_resp.headers["cache-control"] == "no-cache"
    assert stream_resp.headers["x-accel-buffering"] == "no"

    ndjson_lines = [
        json.loads(line) for line in stream_resp.text.strip().splitlines() if line
    ]
    assert ndjson_lines[0] == {
        "type": "meta",
        "origin": "database",
        "query": "orion",
        "total": 1,
    }
    assert ndjson_lines[1]["type"] == "item"
    assert ndjson_lines[1]["data"]["title"] == "Orion Nebula"
    assert ndjson_lines[2] == {"type": "done"}
    assert nasa_calls == ["orion"]


def test_search_validation_and_upstream_error(client: TestClient) -> None:
    assert SearchController() is SearchController()

    empty_search = client.get("/api/search?q=")
    assert empty_search.status_code == 422
    assert empty_search.json()["detail"][0]["type"] == "string_too_short"

    empty_stream = client.get("/api/search/stream?q=")
    assert empty_stream.status_code == 422
    assert empty_stream.json()["detail"][0]["type"] == "string_too_short"

    assert client.get("/api/search?q=   ").status_code == 422
    assert client.get("/api/search?q=mars&limit=0").status_code == 422
    assert client.get("/api/search?q=mars&limit=101").status_code == 422
    assert client.get("/api/search/stream?q=   ").status_code == 422
    assert client.get("/api/search/stream?q=mars&limit=0").status_code == 422
    assert client.get("/api/search/stream?q=mars&limit=101").status_code == 422

    def error_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, text="Internal error")

    _install_mock_transport(error_handler)
    err_resp = client.get("/api/search?q=pluto")
    assert err_resp.status_code == 502
    assert err_resp.json()["detail"] == "Failed to fetch data from NASA API"


def test_search_and_stream_default_limit_20(client: TestClient) -> None:
    def batch_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "collection": {
                    "items": [
                        {
                            "data": [
                                {
                                    "nasa_id": f"MARS-HTTP-{idx}",
                                    "title": f"Mars HTTP {idx}",
                                }
                            ],
                            "links": [],
                        }
                        for idx in range(21)
                    ]
                }
            },
        )

    _install_mock_transport(batch_handler)
    search_resp = client.get("/api/search?q=mars")
    assert search_resp.status_code == 200
    assert search_resp.json()["count"] == 20
    assert len(search_resp.json()["items"]) == 20

    # Add 21st matching item in DB so stream default limit=20 is exercised on 21 items
    client.post("/api/items", json={"title": "Mars Extra", "query_tag": "mars"})
    stream_resp = client.get("/api/search/stream?q=mars")
    assert stream_resp.status_code == 200
    lines = [json.loads(line) for line in stream_resp.text.strip().splitlines() if line]
    assert lines[0]["total"] == 20
    assert sum(1 for line in lines if line["type"] == "item") == 20


def test_image_stream_endpoint_success_404_and_502(
    client: TestClient,
) -> None:
    missing_resp = client.get("/api/images/stream/9999")
    assert missing_resp.status_code == 404
    assert missing_resp.json()["detail"] == "Image not found"

    no_img = client.post("/api/items", json={"title": "No Image Item"}).json()
    no_img_resp = client.get(f"/api/images/stream/{no_img['id']}")
    assert no_img_resp.status_code == 404
    assert no_img_resp.json()["detail"] == "Image not found"

    with_img = client.post(
        "/api/items",
        json={
            "title": "Image Item",
            "image_url": "https://images-assets.nasa.gov/sample.jpg",
        },
    ).json()

    image_bytes = b"\xff\xd8\xff\xe0MOCK_JPEG_DATA"
    observed_methods: list[str] = []

    def image_ok_handler(request: httpx.Request) -> httpx.Response:
        observed_methods.append(request.method)
        return httpx.Response(
            200,
            headers={"content-type": "image/jpeg"},
            content=image_bytes,
        )

    _install_mock_transport(image_ok_handler)
    stream_flags: list[bool] = []
    real_send = httpx.AsyncClient.send

    async def spy_send(self, request, *args, **kwargs):
        stream_flags.append(bool(kwargs.get("stream", False)))
        return await real_send(self, request, *args, **kwargs)

    with patch.object(httpx.AsyncClient, "send", spy_send):
        ok_resp = client.get(f"/api/images/stream/{with_img['id']}")

    assert ok_resp.status_code == 200
    assert ok_resp.headers["content-type"] == "image/jpeg"
    assert ok_resp.content == image_bytes
    assert observed_methods == ["GET"]
    assert stream_flags == [True]

    def image_default_ct_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=image_bytes)

    _install_mock_transport(image_default_ct_handler)
    default_ct_resp = client.get(f"/api/images/stream/{with_img['id']}")
    assert default_ct_resp.status_code == 200
    assert default_ct_resp.headers["content-type"] == "application/octet-stream"
    assert default_ct_resp.content == image_bytes

    def image_400_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(400, content=b"bad request")

    _install_mock_transport(image_400_handler)
    err_400 = client.get(f"/api/images/stream/{with_img['id']}")
    assert err_400.status_code == 502
    assert err_400.json()["detail"] == "Upstream image server returned an error"

    def image_network_error(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Connection refused", request=request)

    _install_mock_transport(image_network_error)
    err_net = client.get(f"/api/images/stream/{with_img['id']}")
    assert err_net.status_code == 502
    assert err_net.json()["detail"] == "Failed to stream image from upstream"


def test_translate_item_endpoint_cache_invalidation_404_and_502(
    client: TestClient,
) -> None:
    missing = client.post("/api/items/99999/translate")
    assert missing.status_code == 404
    assert missing.json()["detail"] == "Item not found"

    created = client.post(
        "/api/items",
        json={
            "title": "Mars Rover",
            "description": "Exploring the red planet",
        },
    ).json()
    item_id = created["id"]
    assert created["title_pl"] is None
    assert created["description_pl"] is None

    api_calls: list[str] = []

    def translate_handler(request: httpx.Request) -> httpx.Response:
        text = request.url.params["q"]
        api_calls.append(text)
        translations = {
            "Mars Rover": "Łazik marsjański",
            "Exploring the red planet": "Eksploracja czerwonej planety",
            "Curiosity Rover": "Łazik Curiosity",
            "Updated rover mission": "Zaktualizowana misja łazika",
        }
        return httpx.Response(200, json=[[[translations[text], text]], None, "en"])

    _install_mock_translation_transport(translate_handler)

    # First translate calls external API for title and description
    first = client.post(f"/api/items/{item_id}/translate")
    assert first.status_code == 200
    body = first.json()
    assert body["id"] == item_id
    assert body["title_pl"] == "Łazik marsjański"
    assert body["description_pl"] == "Eksploracja czerwonej planety"
    assert api_calls == ["Mars Rover", "Exploring the red planet"]

    # Persisted fields are exposed on GET /api/items/{id}
    fetched = client.get(f"/api/items/{item_id}")
    assert fetched.status_code == 200
    assert fetched.json()["title_pl"] == "Łazik marsjański"
    assert fetched.json()["description_pl"] == "Eksploracja czerwonej planety"

    # Second translate serves directly from DB cache (no upstream API calls)
    second = client.post(f"/api/items/{item_id}/translate")
    assert second.status_code == 200
    assert second.json()["title_pl"] == "Łazik marsjański"
    assert second.json()["description_pl"] == "Eksploracja czerwonej planety"
    assert api_calls == ["Mars Rover", "Exploring the red planet"]

    # PUT changing title invalidates title_pl while preserving description_pl
    put_resp = client.put(
        f"/api/items/{item_id}",
        json={"title": "Curiosity Rover"},
    )
    assert put_resp.status_code == 200
    assert put_resp.json()["title_pl"] is None
    assert put_resp.json()["description_pl"] == "Eksploracja czerwonej planety"

    # Re-translating only calls upstream for the invalidated title
    retranslated_title = client.post(f"/api/items/{item_id}/translate")
    assert retranslated_title.status_code == 200
    assert retranslated_title.json()["title_pl"] == "Łazik Curiosity"
    assert (
        retranslated_title.json()["description_pl"] == "Eksploracja czerwonej planety"
    )
    assert api_calls == [
        "Mars Rover",
        "Exploring the red planet",
        "Curiosity Rover",
    ]

    # PATCH changing description invalidates description_pl while preserving title_pl
    patch_resp = client.patch(
        f"/api/items/{item_id}",
        json={"description": "Updated rover mission"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["title_pl"] == "Łazik Curiosity"
    assert patch_resp.json()["description_pl"] is None

    retranslated_desc = client.post(f"/api/items/{item_id}/translate")
    assert retranslated_desc.status_code == 200
    assert retranslated_desc.json()["title_pl"] == "Łazik Curiosity"
    assert retranslated_desc.json()["description_pl"] == "Zaktualizowana misja łazika"
    assert api_calls == [
        "Mars Rover",
        "Exploring the red planet",
        "Curiosity Rover",
        "Updated rover mission",
    ]

    # PATCH with unchanged values preserves both translations
    noop_patch = client.patch(
        f"/api/items/{item_id}",
        json={
            "title": "Curiosity Rover",
            "description": "Updated rover mission",
        },
    )
    assert noop_patch.status_code == 200
    assert noop_patch.json()["title_pl"] == "Łazik Curiosity"
    assert noop_patch.json()["description_pl"] == "Zaktualizowana misja łazika"

    # Upstream failure returns 502
    untranslated = client.post("/api/items", json={"title": "Saturn Rings"}).json()

    def error_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, text="Upstream down")

    _install_mock_translation_transport(error_handler)
    err_resp = client.post(f"/api/items/{untranslated['id']}/translate")
    assert err_resp.status_code == 502
    assert err_resp.json()["detail"] == "Failed to translate item"
