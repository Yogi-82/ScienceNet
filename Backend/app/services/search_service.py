import asyncio
import json
from collections.abc import AsyncIterator
from typing import Optional

import httpx
from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.config import Settings
from app.models.orm import ScienceItem, SearchQuery, utc_now
from app.models.schemas import ScienceItemResponse, SearchResponse
from app.services.nasa_client import NasaApiClient
from app.singleton import SingletonMeta


class SearchService(metaclass=SingletonMeta):
    def __init__(self, nasa_client: Optional[NasaApiClient] = None) -> None:
        self._nasa_client = nasa_client or NasaApiClient()

    def _find_local_matches(
        self, db: Session, normalized_query: str, limit: int
    ) -> list[ScienceItem]:
        search_query = (
            db.query(SearchQuery)
            .filter(SearchQuery.query_text == normalized_query)
            .first()
        )
        pattern = f"%{normalized_query}%"
        conditions = [
            ScienceItem.query_tag.ilike(pattern),
            ScienceItem.title.ilike(pattern),
            ScienceItem.description.ilike(pattern),
        ]
        if search_query is not None:
            conditions.append(ScienceItem.search_query_id == search_query.id)
        return (
            db.query(ScienceItem)
            .filter(or_(*conditions))
            .order_by(ScienceItem.id.asc())
            .limit(limit)
            .all()
        )

    async def search(self, db: Session, query: str, limit: int = 20) -> SearchResponse:
        normalized = query.strip().lower()
        if not normalized:
            raise HTTPException(
                status_code=422,
                detail="Query parameter 'q' must not be empty",
            )

        has_items = db.query(ScienceItem.id).first() is not None
        if has_items:
            local_items = self._find_local_matches(db, normalized, limit)
            if local_items:
                serialized = [
                    ScienceItemResponse.model_validate(item) for item in local_items
                ]
                return SearchResponse(
                    origin="database",
                    query=normalized,
                    count=len(serialized),
                    items=serialized,
                )

        try:
            raw_items = await self._nasa_client.search_images(normalized, limit)
        except httpx.HTTPError as exc:
            raise HTTPException(
                status_code=502,
                detail="Failed to fetch data from NASA API",
            ) from exc

        search_query = (
            db.query(SearchQuery).filter(SearchQuery.query_text == normalized).first()
        )
        if search_query is None:
            search_query = SearchQuery(
                query_text=normalized,
                origin="nasa_api",
            )
            db.add(search_query)
        else:
            search_query.fetched_at = utc_now()
            search_query.origin = "nasa_api"
        db.flush()

        persisted: list[ScienceItem] = []
        seen_nasa_ids: set[str] = set()
        for entry in raw_items:
            nasa_id = entry["nasa_id"]
            if nasa_id is not None:
                if nasa_id in seen_nasa_ids:
                    continue
                seen_nasa_ids.add(nasa_id)
                existing = (
                    db.query(ScienceItem).filter(ScienceItem.nasa_id == nasa_id).first()
                )
                if existing is not None:
                    persisted.append(existing)
                    continue

            item = ScienceItem(
                search_query_id=search_query.id,
                nasa_id=nasa_id,
                title=entry["title"],
                description=entry["description"],
                image_url=entry["image_url"],
                query_tag=normalized,
                date_created=entry["date_created"],
                source="nasa_api",
            )
            db.add(item)
            persisted.append(item)

        search_query.results_count = len(persisted)
        db.commit()
        for item in persisted:
            db.refresh(item)

        serialized = [ScienceItemResponse.model_validate(item) for item in persisted]
        return SearchResponse(
            origin="nasa_api",
            query=normalized,
            count=len(serialized),
            items=serialized,
        )

    async def stream_results(self, result: SearchResponse) -> AsyncIterator[str]:
        delay_ms = Settings().stream_item_delay_ms
        meta_event = {
            "type": "meta",
            "origin": result.origin,
            "query": result.query,
            "total": result.count,
        }
        yield json.dumps(meta_event) + "\n"

        for item in result.items:
            if delay_ms > 0:
                await asyncio.sleep(delay_ms / 1000.0)
            item_event = {
                "type": "item",
                "data": item.model_dump(mode="json"),
            }
            yield json.dumps(item_event) + "\n"

        yield json.dumps({"type": "done"}) + "\n"
