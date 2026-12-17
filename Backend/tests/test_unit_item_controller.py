import asyncio
from datetime import timedelta

import httpx
import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.controllers.item_controller import ItemController
from app.models.schemas import ScienceItemCreate, ScienceItemUpdate
from app.services.translation_service import TranslationService


def test_item_controller_is_singleton() -> None:
    assert ItemController() is ItemController()


def test_schema_validation_rejects_blank_or_null_title() -> None:
    with pytest.raises(ValidationError, match="Title must not be empty"):
        ScienceItemCreate(title="   ")

    with pytest.raises(ValidationError, match="Title must not be empty"):
        ScienceItemUpdate(title="   ")

    with pytest.raises(ValidationError, match="Title cannot be null"):
        ScienceItemUpdate(title=None)


def test_schema_length_boundaries_and_json_schema() -> None:
    create_schema = ScienceItemCreate.model_json_schema()
    assert create_schema["properties"]["title"]["minLength"] == 1
    assert create_schema["properties"]["title"]["maxLength"] == 255

    update_schema = ScienceItemUpdate.model_json_schema()
    title_str_branch = next(
        branch
        for branch in update_schema["properties"]["title"]["anyOf"]
        if branch.get("type") == "string"
    )
    assert title_str_branch["minLength"] == 1
    assert title_str_branch["maxLength"] == 255

    # Exact max lengths succeed
    valid_create = ScienceItemCreate(
        title="t" * 255,
        image_url="u" * 500,
        query_tag="q" * 150,
        date_created="d" * 50,
    )
    assert len(valid_create.title) == 255

    valid_update = ScienceItemUpdate(
        title="t" * 255,
        image_url="u" * 500,
        query_tag="q" * 150,
        date_created="d" * 50,
    )
    assert valid_update.title is not None
    assert len(valid_update.title) == 255

    # Over max lengths fail for both Create and Update
    for schema_cls in (ScienceItemCreate, ScienceItemUpdate):
        with pytest.raises(ValidationError):
            schema_cls(title="t" * 256)
        with pytest.raises(ValidationError):
            schema_cls(title="ok", image_url="u" * 501)
        with pytest.raises(ValidationError):
            schema_cls(title="ok", query_tag="q" * 151)
        with pytest.raises(ValidationError):
            schema_cls(title="ok", date_created="d" * 51)


def test_item_controller_crud_and_filters(db_session: Session) -> None:
    controller = ItemController()

    first = controller.create_item(
        db_session,
        ScienceItemCreate(
            title="  Apollo 11  ",
            description="Moon landing archive",
            image_url="https://example.com/apollo.jpg",
            query_tag="moon",
            date_created="1969-07-20",
        ),
    )
    second = controller.create_item(
        db_session,
        ScienceItemCreate(
            title="Voyager 1",
            description="Interstellar probe",
            query_tag="deep space",
        ),
    )

    assert first.id > 0
    assert first.title == "Apollo 11"
    assert first.source == "manual"
    assert first.nasa_id is None
    assert first.search_query_id is None

    all_items = controller.list_items(db_session, skip=0, limit=50)
    assert [item.id for item in all_items] == [second.id, first.id]

    paginated = controller.list_items(db_session, skip=1, limit=1)
    assert [item.id for item in paginated] == [first.id]

    by_title = controller.list_items(db_session, q="voyager")
    assert [item.id for item in by_title] == [second.id]

    by_desc = controller.list_items(db_session, q="LANDING")
    assert [item.id for item in by_desc] == [first.id]

    by_tag = controller.list_items(db_session, q="deep space")
    assert [item.id for item in by_tag] == [second.id]

    by_blank_filters = controller.list_items(db_session, q="   ", source="  ")
    assert len(by_blank_filters) == 2

    by_source = controller.list_items(db_session, source="manual")
    assert len(by_source) == 2
    assert controller.list_items(db_session, source="nasa_api") == []

    fetched = controller.get_item(db_session, first.id)
    assert fetched.title == "Apollo 11"

    first.updated_at = first.updated_at - timedelta(seconds=10)
    db_session.commit()
    previous_updated_at = first.updated_at

    updated = controller.update_item(
        db_session,
        first.id,
        ScienceItemUpdate(title="  Apollo 11 Updated ", description=None),
    )
    assert updated.title == "Apollo 11 Updated"
    assert updated.description is None
    assert updated.query_tag == "moon"
    assert updated.updated_at > previous_updated_at

    controller.delete_item(db_session, first.id)

    with pytest.raises(HTTPException) as not_found_get:
        controller.get_item(db_session, first.id)
    assert not_found_get.value.status_code == 404
    assert not_found_get.value.detail == "Item not found"

    with pytest.raises(HTTPException) as not_found_update:
        controller.update_item(db_session, first.id, ScienceItemUpdate(title="Ghost"))
    assert not_found_update.value.status_code == 404
    assert not_found_update.value.detail == "Item not found"

    with pytest.raises(HTTPException) as not_found_delete:
        controller.delete_item(db_session, first.id)
    assert not_found_delete.value.status_code == 404
    assert not_found_delete.value.detail == "Item not found"


def test_item_controller_list_default_limit_is_50(db_session: Session) -> None:
    controller = ItemController()
    for idx in range(51):
        controller.create_item(db_session, ScienceItemCreate(title=f"Item {idx}"))

    default_list = controller.list_items(db_session)
    assert len(default_list) == 50
    assert default_list[0].title == "Item 50"


def test_item_controller_update_invalidates_stale_translations(
    db_session: Session,
) -> None:
    controller = ItemController()
    item = controller.create_item(
        db_session,
        ScienceItemCreate(
            title="Mars Rover",
            description="Exploring Gale Crater",
            query_tag="mars",
        ),
    )
    item.title_pl = "Łazik marsjański"
    item.description_pl = "Eksploracja krateru Gale"
    db_session.commit()

    # Unrelated update preserves both translations
    after_tag = controller.update_item(
        db_session, item.id, ScienceItemUpdate(query_tag="red planet")
    )
    assert after_tag.title_pl == "Łazik marsjański"
    assert after_tag.description_pl == "Eksploracja krateru Gale"

    # Identical title and description values preserve both translations
    after_same = controller.update_item(
        db_session,
        item.id,
        ScienceItemUpdate(title="Mars Rover", description="Exploring Gale Crater"),
    )
    assert after_same.title_pl == "Łazik marsjański"
    assert after_same.description_pl == "Eksploracja krateru Gale"

    # Changing title resets only title_pl
    after_title = controller.update_item(
        db_session, item.id, ScienceItemUpdate(title="Perseverance Rover")
    )
    assert after_title.title == "Perseverance Rover"
    assert after_title.title_pl is None
    assert after_title.description_pl == "Eksploracja krateru Gale"

    # Restore title_pl, then change description -> resets only description_pl
    after_title.title_pl = "Łazik Perseverance"
    db_session.commit()
    after_desc = controller.update_item(
        db_session, item.id, ScienceItemUpdate(description="Exploring Jezero Crater")
    )
    assert after_desc.title_pl == "Łazik Perseverance"
    assert after_desc.description == "Exploring Jezero Crater"
    assert after_desc.description_pl is None

    # Setting description to None also resets description_pl
    after_desc.description_pl = "Eksploracja krateru Jezero"
    db_session.commit()
    after_null_desc = controller.update_item(
        db_session, item.id, ScienceItemUpdate(description=None)
    )
    assert after_null_desc.title_pl == "Łazik Perseverance"
    assert after_null_desc.description is None
    assert after_null_desc.description_pl is None


def test_item_controller_translate_item_delegates_to_translation_service(
    db_session: Session,
) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        text = request.url.params["q"]
        return httpx.Response(200, json=[[[f"PL:{text}", text]], None, "en"])

    TranslationService.reset_instance()
    ItemController.reset_instance()
    TranslationService(transport=httpx.MockTransport(handler))
    controller = ItemController()

    created = controller.create_item(
        db_session,
        ScienceItemCreate(title="Solar Flare", description="Sun eruption"),
    )
    translated = asyncio.run(controller.translate_item(db_session, created.id))
    assert translated.title_pl == "PL:Solar Flare"
    assert translated.description_pl == "PL:Sun eruption"

    # Explicit dependency injection also works
    ItemController.reset_instance()
    TranslationService.reset_instance()
    custom_service = TranslationService(transport=httpx.MockTransport(handler))
    injected_controller = ItemController(translation_service=custom_service)
    assert injected_controller._translation_service is custom_service
