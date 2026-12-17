from typing import Any, NoReturn, Optional

import httpx
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.config import Settings
from app.models.orm import ScienceItem, utc_now
from app.singleton import SingletonMeta


class TranslationService(metaclass=SingletonMeta):
    def __init__(self, transport: Optional[httpx.AsyncBaseTransport] = None) -> None:
        self._transport = transport

    def create_async_client(self) -> httpx.AsyncClient:
        settings = Settings()
        return httpx.AsyncClient(
            timeout=settings.nasa_api_timeout,
            follow_redirects=True,
            transport=self._transport,
        )

    @staticmethod
    def _raise_translation_error(exc: Optional[Exception] = None) -> NoReturn:
        raise HTTPException(
            status_code=502,
            detail="Failed to translate item",
        ) from exc

    @classmethod
    def _extract_translation(cls, payload: Any) -> str:
        if (
            not isinstance(payload, list)
            or not payload
            or not isinstance(payload[0], list)
        ):
            cls._raise_translation_error()
        parts = [
            segment[0]
            for segment in payload[0]
            if isinstance(segment, list) and segment and isinstance(segment[0], str)
        ]
        translated = "".join(parts).strip()
        if not translated:
            cls._raise_translation_error()
        return translated

    async def translate_to_polish(self, text: str) -> str:
        settings = Settings()
        try:
            async with self.create_async_client() as client:
                response = await client.get(
                    settings.translate_api_url,
                    params={
                        "client": "gtx",
                        "sl": "auto",
                        "tl": "pl",
                        "dt": "t",
                        "q": text,
                    },
                )
                response.raise_for_status()
                payload: Any = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            self._raise_translation_error(exc)
        return self._extract_translation(payload)

    async def translate_item(self, db: Session, item_id: int) -> ScienceItem:
        item = db.get(ScienceItem, item_id)
        if item is None:
            raise HTTPException(status_code=404, detail="Item not found")

        needs_title = item.title_pl is None
        description_to_translate = (
            item.description
            if item.description is not None
            and item.description.strip() != ""
            and item.description_pl is None
            else None
        )
        if not needs_title and description_to_translate is None:
            return item

        if needs_title:
            item.title_pl = await self.translate_to_polish(item.title)
        if description_to_translate is not None:
            item.description_pl = await self.translate_to_polish(
                description_to_translate
            )

        item.updated_at = utc_now()
        db.commit()
        db.refresh(item)
        return item
