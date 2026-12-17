from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Base(DeclarativeBase):
    pass


class SearchQuery(Base):
    __tablename__ = "search_queries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    query_text: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    results_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    fetched_at: Mapped[datetime] = mapped_column(
        DateTime, default=utc_now, nullable=False
    )
    origin: Mapped[str] = mapped_column(String(20), default="nasa_api", nullable=False)


class ScienceItem(Base):
    __tablename__ = "science_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    search_query_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("search_queries.id", ondelete="SET NULL"),
        nullable=True,
    )
    nasa_id: Mapped[Optional[str]] = mapped_column(
        String(100), unique=True, nullable=True
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    title_pl: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    description_pl: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    image_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    query_tag: Mapped[Optional[str]] = mapped_column(
        String(150), nullable=True, index=True
    )
    date_created: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    source: Mapped[str] = mapped_column(String(20), nullable=False, default="manual")
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=utc_now, onupdate=utc_now, nullable=False
    )
