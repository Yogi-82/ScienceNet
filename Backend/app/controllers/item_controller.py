from typing import Optional

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models.orm import ScienceItem, utc_now
from app.models.schemas import ScienceItemCreate, ScienceItemUpdate
from app.services.translation_service import TranslationService
from app.singleton import SingletonMeta


class ItemController(metaclass=SingletonMeta):
    def __init__(
        self,
        translation_service: Optional[TranslationService] = None,
    ) -> None:
        self._translation_service = translation_service or TranslationService()

    def list_items(
        self,
        db: Session,
        skip: int = 0,
        limit: int = 50,
        q: Optional[str] = None,
        source: Optional[str] = None,
    ) -> list[ScienceItem]:
        query = db.query(ScienceItem)
        if q is not None and q.strip():
            pattern = f"%{q.strip()}%"
            query = query.filter(
                or_(
                    ScienceItem.title.ilike(pattern),
                    ScienceItem.description.ilike(pattern),
                    ScienceItem.query_tag.ilike(pattern),
                )
            )
        if source is not None and source.strip():
            query = query.filter(ScienceItem.source == source.strip())
        return query.order_by(ScienceItem.id.desc()).offset(skip).limit(limit).all()

    def get_item(self, db: Session, item_id: int) -> ScienceItem:
        item = db.get(ScienceItem, item_id)
        if item is None:
            raise HTTPException(status_code=404, detail="Item not found")
        return item

    def create_item(self, db: Session, payload: ScienceItemCreate) -> ScienceItem:
        item = ScienceItem(
            title=payload.title,
            description=payload.description,
            image_url=payload.image_url,
            query_tag=payload.query_tag,
            date_created=payload.date_created,
            source="manual",
        )
        db.add(item)
        db.commit()
        db.refresh(item)
        return item

    def update_item(
        self, db: Session, item_id: int, payload: ScienceItemUpdate
    ) -> ScienceItem:
        item = self.get_item(db, item_id)
        updates = payload.model_dump(exclude_unset=True)
        if "title" in updates and updates["title"] != item.title:
            item.title_pl = None
        if "description" in updates and updates["description"] != item.description:
            item.description_pl = None
        for field, value in updates.items():
            setattr(item, field, value)
        item.updated_at = utc_now()
        db.commit()
        db.refresh(item)
        return item

    def delete_item(self, db: Session, item_id: int) -> None:
        item = self.get_item(db, item_id)
        db.delete(item)
        db.commit()

    async def translate_item(self, db: Session, item_id: int) -> ScienceItem:
        return await self._translation_service.translate_item(db, item_id)
