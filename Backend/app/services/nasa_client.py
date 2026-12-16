from typing import Any, Optional

import httpx

from app.config import Settings
from app.singleton import SingletonMeta


class NasaApiClient(metaclass=SingletonMeta):
    def __init__(self, transport: Optional[httpx.AsyncBaseTransport] = None) -> None:
        self._transport = transport

    def create_async_client(self) -> httpx.AsyncClient:
        settings = Settings()
        return httpx.AsyncClient(
            timeout=settings.nasa_api_timeout,
            follow_redirects=True,
            transport=self._transport,
        )

    async def search_images(
        self, query: str, limit: int
    ) -> list[dict[str, Optional[str]]]:
        settings = Settings()
        async with self.create_async_client() as client:
            response = await client.get(
                settings.nasa_images_api_url,
                params={"q": query, "media_type": "image"},
            )
            response.raise_for_status()
            payload: dict[str, Any] = response.json()

        raw_items = payload.get("collection", {}).get("items", [])
        parsed: list[dict[str, Optional[str]]] = []
        for raw_item in raw_items:
            data_list = raw_item.get("data") or []
            if not data_list:
                continue
            metadata = data_list[0]
            title = (metadata.get("title") or "").strip()
            if not title:
                continue
            links = raw_item.get("links") or []
            image_url = next(
                (link["href"] for link in links if link.get("href")),
                None,
            )
            parsed.append(
                {
                    "nasa_id": metadata.get("nasa_id"),
                    "title": title,
                    "description": metadata.get("description"),
                    "image_url": image_url,
                    "date_created": metadata.get("date_created"),
                }
            )
            if len(parsed) >= limit:
                break
        return parsed
