from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


def _validate_non_empty_title(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Title must not be empty")
    return cleaned


class HealthResponse(BaseModel):
    status: str


class ScienceItemCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    image_url: Optional[str] = Field(default=None, max_length=500)
    query_tag: Optional[str] = Field(default=None, max_length=150)
    date_created: Optional[str] = Field(default=None, max_length=50)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        return _validate_non_empty_title(value)


class ScienceItemUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    description: Optional[str] = None
    image_url: Optional[str] = Field(default=None, max_length=500)
    query_tag: Optional[str] = Field(default=None, max_length=150)
    date_created: Optional[str] = Field(default=None, max_length=50)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        return _validate_non_empty_title(value)

    @model_validator(mode="after")
    def reject_explicit_null_title(self) -> "ScienceItemUpdate":
        if "title" in self.model_fields_set and self.title is None:
            raise ValueError("Title cannot be null")
        return self


class ScienceItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    search_query_id: Optional[int]
    nasa_id: Optional[str]
    title: str
    description: Optional[str]
    title_pl: Optional[str]
    description_pl: Optional[str]
    image_url: Optional[str]
    query_tag: Optional[str]
    date_created: Optional[str]
    source: str
    created_at: datetime
    updated_at: datetime


class SearchResponse(BaseModel):
    origin: Literal["nasa_api", "database"]
    query: str
    count: int
    items: list[ScienceItemResponse]
