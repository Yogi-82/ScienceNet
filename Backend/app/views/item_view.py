from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.controllers.item_controller import ItemController
from app.database import get_db
from app.models.schemas import (
    ScienceItemCreate,
    ScienceItemResponse,
    ScienceItemUpdate,
)

router = APIRouter(prefix="/api/items", tags=["items"])


@router.get("", response_model=list[ScienceItemResponse])
def list_items(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    q: Optional[str] = Query(default=None),
    source: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
) -> list[ScienceItemResponse]:
    items = ItemController().list_items(db, skip=skip, limit=limit, q=q, source=source)
    return [ScienceItemResponse.model_validate(item) for item in items]


@router.post(
    "",
    response_model=ScienceItemResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_item(
    payload: ScienceItemCreate,
    db: Session = Depends(get_db),
) -> ScienceItemResponse:
    item = ItemController().create_item(db, payload)
    return ScienceItemResponse.model_validate(item)


@router.get("/{item_id}", response_model=ScienceItemResponse)
def get_item(
    item_id: int,
    db: Session = Depends(get_db),
) -> ScienceItemResponse:
    item = ItemController().get_item(db, item_id)
    return ScienceItemResponse.model_validate(item)


@router.put("/{item_id}", response_model=ScienceItemResponse)
def replace_item(
    item_id: int,
    payload: ScienceItemUpdate,
    db: Session = Depends(get_db),
) -> ScienceItemResponse:
    item = ItemController().update_item(db, item_id, payload)
    return ScienceItemResponse.model_validate(item)


@router.patch("/{item_id}", response_model=ScienceItemResponse)
def patch_item(
    item_id: int,
    payload: ScienceItemUpdate,
    db: Session = Depends(get_db),
) -> ScienceItemResponse:
    item = ItemController().update_item(db, item_id, payload)
    return ScienceItemResponse.model_validate(item)


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_item(
    item_id: int,
    db: Session = Depends(get_db),
) -> None:
    ItemController().delete_item(db, item_id)


@router.post("/{item_id}/translate", response_model=ScienceItemResponse)
async def translate_item(
    item_id: int,
    db: Session = Depends(get_db),
) -> ScienceItemResponse:
    item = await ItemController().translate_item(db, item_id)
    return ScienceItemResponse.model_validate(item)
