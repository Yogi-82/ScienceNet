from collections.abc import AsyncIterator
from typing import Optional

import httpx
from fastapi import HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.models.orm import ScienceItem
from app.models.schemas import SearchResponse
from app.services.nasa_client import NasaApiClient
from app.services.search_service import SearchService
from app.singleton import SingletonMeta


class SearchController(metaclass=SingletonMeta):
    def __init__(
        self,
        search_service: Optional[SearchService] = None,
        nasa_client: Optional[NasaApiClient] = None,
    ) -> None:
        self._search_service = search_service or SearchService()
        self._nasa_client = nasa_client or NasaApiClient()

    async def search(self, db: Session, q: str, limit: int = 20) -> SearchResponse:
        return await self._search_service.search(db, q, limit=limit)

    async def stream_search(
        self, db: Session, q: str, limit: int = 20
    ) -> StreamingResponse:
        result = await self._search_service.search(db, q, limit=limit)
        return StreamingResponse(
            self._search_service.stream_results(result),
            media_type="application/x-ndjson",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no",
            },
        )

    async def stream_image(self, db: Session, item_id: int) -> StreamingResponse:
        item = db.get(ScienceItem, item_id)
        if item is None or not item.image_url:
            raise HTTPException(status_code=404, detail="Image not found")

        client = self._nasa_client.create_async_client()
        try:
            request = client.build_request("GET", item.image_url)
            upstream = await client.send(request, stream=True)
        except httpx.HTTPError as exc:
            await client.aclose()
            raise HTTPException(
                status_code=502,
                detail="Failed to stream image from upstream",
            ) from exc

        if upstream.status_code >= 400:
            await upstream.aclose()
            await client.aclose()
            raise HTTPException(
                status_code=502,
                detail="Upstream image server returned an error",
            )

        content_type = upstream.headers.get("content-type", "application/octet-stream")

        async def byte_stream() -> AsyncIterator[bytes]:
            try:
                async for chunk in upstream.aiter_bytes():
                    yield chunk
            finally:
                await upstream.aclose()
                await client.aclose()

        return StreamingResponse(byte_stream(), media_type=content_type)
