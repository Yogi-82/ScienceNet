from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.controllers.search_controller import SearchController
from app.database import get_db
from app.models.schemas import SearchResponse

router = APIRouter(prefix="/api", tags=["search"])


@router.get("/search", response_model=SearchResponse)
async def search_items(
    q: str = Query(..., min_length=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> SearchResponse:
    return await SearchController().search(db, q=q, limit=limit)


@router.get("/search/stream")
async def stream_search_items(
    q: str = Query(..., min_length=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    return await SearchController().stream_search(db, q=q, limit=limit)


@router.get("/images/stream/{item_id}")
async def stream_item_image(
    item_id: int,
    db: Session = Depends(get_db),
) -> StreamingResponse:
    return await SearchController().stream_image(db, item_id=item_id)
