import asyncio

import httpx
import pytest

from app.config import Settings
from app.services.nasa_client import NasaApiClient


def test_nasa_client_is_singleton() -> None:
    first = NasaApiClient()
    second = NasaApiClient()
    assert first is second


def test_nasa_client_create_async_client_uses_timeout() -> None:
    settings = Settings()
    client = NasaApiClient().create_async_client()
    try:
        assert isinstance(client, httpx.AsyncClient)
        assert client.timeout.connect == settings.nasa_api_timeout
        assert client.follow_redirects is True
    finally:
        asyncio.run(client.aclose())


def test_nasa_client_search_images_parses_and_limits_items() -> None:
    captured_requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_requests.append(request)
        payload = {
            "collection": {
                "items": [
                    {
                        "data": [
                            {
                                "nasa_id": "PIA001",
                                "title": "Mars Surface",
                                "description": "Red planet dust",
                                "date_created": "2024-01-01T00:00:00Z",
                            }
                        ],
                        "links": [
                            {"rel": "canonical"},
                            {"href": "https://images-assets.nasa.gov/pia001.jpg"},
                        ],
                    },
                    {
                        "data": [],
                        "links": [{"href": "https://ignored.example/no-data.jpg"}],
                    },
                    {
                        "data": [{"nasa_id": "PIA_NO_TITLE", "title": "   "}],
                        "links": [],
                    },
                    {
                        "data": [{"nasa_id": "PIA_NONE_TITLE", "title": None}],
                        "links": [],
                    },
                    {
                        "data": [{"nasa_id": "PIA_MISSING_TITLE"}],
                        "links": [],
                    },
                    {
                        "data": [
                            {
                                "nasa_id": "PIA002",
                                "title": "Mars Orbit",
                            }
                        ],
                        "links": [],
                    },
                    {
                        "data": [
                            {
                                "nasa_id": "PIA003",
                                "title": "Should Be Truncated By Limit",
                            }
                        ],
                        "links": [
                            {"href": "https://images-assets.nasa.gov/pia003.jpg"}
                        ],
                    },
                ]
            }
        }
        return httpx.Response(200, json=payload)

    transport = httpx.MockTransport(handler)
    client = NasaApiClient(transport=transport)

    results = asyncio.run(client.search_images("mars", limit=2))

    assert len(captured_requests) == 1
    req = captured_requests[0]
    assert str(req.url).startswith("https://images-api.nasa.gov/search")
    assert req.url.params["q"] == "mars"
    assert req.url.params["media_type"] == "image"

    assert len(results) == 2
    assert results[0] == {
        "nasa_id": "PIA001",
        "title": "Mars Surface",
        "description": "Red planet dust",
        "image_url": "https://images-assets.nasa.gov/pia001.jpg",
        "date_created": "2024-01-01T00:00:00Z",
    }
    assert results[1] == {
        "nasa_id": "PIA002",
        "title": "Mars Orbit",
        "description": None,
        "image_url": None,
        "date_created": None,
    }


def test_nasa_client_search_images_raises_on_http_error() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, json={"reason": "Service unavailable"})

    client = NasaApiClient(transport=httpx.MockTransport(handler))

    with pytest.raises(httpx.HTTPStatusError):
        asyncio.run(client.search_images("nebula", limit=5))
