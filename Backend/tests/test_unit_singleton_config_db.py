from datetime import datetime
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from sqlalchemy import inspect
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import Settings
from app.database import DatabaseManager
from app.models.orm import ScienceItem, SearchQuery, utc_now
from app.singleton import SingletonMeta


class SampleSingletonA(metaclass=SingletonMeta):
    def __init__(self, value: int = 1) -> None:
        self.value = value


class SampleSingletonB(metaclass=SingletonMeta):
    def __init__(self, label: str = "b") -> None:
        self.label = label


class NestedSingletonOuter(metaclass=SingletonMeta):
    def __init__(self) -> None:
        self.inner = SampleSingletonA(42)


def test_singleton_meta_supports_nested_instantiation() -> None:
    SampleSingletonA.reset_instance()
    NestedSingletonOuter.reset_instance()

    outer = NestedSingletonOuter()
    assert outer is NestedSingletonOuter()
    assert outer.inner is SampleSingletonA()
    assert outer.inner.value == 42

    NestedSingletonOuter.reset_instance()
    SampleSingletonA.reset_instance()


def test_singleton_meta_returns_same_instance_and_resets() -> None:
    SampleSingletonA.reset_instance()
    SampleSingletonB.reset_instance()

    first = SampleSingletonA(10)
    second = SampleSingletonA(20)
    other = SampleSingletonB("other")

    assert first is second
    assert first.value == 10
    assert other is not first
    assert other.label == "other"

    SampleSingletonA.reset_instance()
    third = SampleSingletonA(30)
    assert third is not first
    assert third.value == 30

    SampleSingletonA.reset_instance()
    SampleSingletonB.reset_instance()


def test_settings_defaults_when_env_unset(monkeypatch: pytest.MonkeyPatch) -> None:
    for key in (
        "DATABASE_URL",
        "CORS_ORIGINS",
        "NASA_IMAGES_API_URL",
        "NASA_API_TIMEOUT",
        "STREAM_ITEM_DELAY_MS",
        "TRANSLATE_API_URL",
    ):
        monkeypatch.delenv(key, raising=False)

    Settings.reset_instance()
    with patch("app.config.load_dotenv"):
        settings = Settings()

    assert settings is Settings()
    assert settings.database_url == "sqlite:///./sciencenet.db"
    assert settings.cors_origins == [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    assert settings.nasa_images_api_url == "https://images-api.nasa.gov/search"
    assert settings.nasa_api_timeout == 15.0
    assert settings.stream_item_delay_ms == 0
    assert (
        settings.translate_api_url
        == "https://translate.googleapis.com/translate_a/single"
    )


def test_settings_parses_custom_env_values(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "sqlite:///./custom.db")
    monkeypatch.setenv("CORS_ORIGINS", " http://example.com , , https://science.net ")
    monkeypatch.setenv("NASA_IMAGES_API_URL", "https://custom.nasa.test/search")
    monkeypatch.setenv("NASA_API_TIMEOUT", "7.5")
    monkeypatch.setenv("STREAM_ITEM_DELAY_MS", "25")
    monkeypatch.setenv("TRANSLATE_API_URL", "https://custom.translate.test/single")

    Settings.reset_instance()
    with patch("app.config.load_dotenv"):
        settings = Settings()

    assert settings.database_url == "sqlite:///./custom.db"
    assert settings.cors_origins == ["http://example.com", "https://science.net"]
    assert settings.nasa_images_api_url == "https://custom.nasa.test/search"
    assert settings.nasa_api_timeout == 7.5
    assert settings.stream_item_delay_ms == 25
    assert settings.translate_api_url == "https://custom.translate.test/single"


def test_database_manager_creates_tables_and_manages_sessions(
    tmp_path: Path,
) -> None:
    manager = DatabaseManager()
    assert manager is DatabaseManager()

    manager.create_tables()
    inspector = inspect(manager.engine)
    table_names = set(inspector.get_table_names())
    assert "search_queries" in table_names
    assert "science_items" in table_names

    assert manager._session_factory.kw["autocommit"] is False
    assert manager._session_factory.kw["autoflush"] is False

    gen = manager.get_session()
    session = next(gen)
    assert session.is_active
    assert session.autoflush is False
    with pytest.raises(StopIteration):
        next(gen)


def test_orm_table_metadata_defaults_and_constraints(
    db_session: Session,
) -> None:
    sq_cols = SearchQuery.__table__.columns
    assert sq_cols["id"].primary_key is True
    assert sq_cols["id"].autoincrement is True
    assert sq_cols["query_text"].type.length == 150
    assert sq_cols["query_text"].unique is True
    assert sq_cols["query_text"].nullable is False
    assert sq_cols["results_count"].default.arg == 0
    assert sq_cols["results_count"].nullable is False
    assert sq_cols["fetched_at"].default.arg.__name__ == "utc_now"
    assert isinstance(sq_cols["fetched_at"].default.arg(None), datetime)
    assert sq_cols["fetched_at"].nullable is False
    assert sq_cols["origin"].type.length == 20
    assert sq_cols["origin"].default.arg == "nasa_api"
    assert sq_cols["origin"].nullable is False

    si_cols = ScienceItem.__table__.columns
    assert si_cols["id"].primary_key is True
    assert si_cols["id"].autoincrement is True
    assert si_cols["search_query_id"].nullable is True
    fk = next(iter(si_cols["search_query_id"].foreign_keys))
    assert fk.target_fullname == "search_queries.id"
    assert fk.ondelete == "SET NULL"
    assert si_cols["nasa_id"].type.length == 100
    assert si_cols["nasa_id"].unique is True
    assert si_cols["nasa_id"].nullable is True
    assert si_cols["title"].type.length == 255
    assert si_cols["title"].nullable is False
    assert si_cols["description"].nullable is True
    assert si_cols["title_pl"].type.length == 255
    assert si_cols["title_pl"].nullable is True
    assert si_cols["description_pl"].nullable is True
    assert si_cols["image_url"].type.length == 500
    assert si_cols["image_url"].nullable is True
    assert si_cols["query_tag"].type.length == 150
    assert si_cols["query_tag"].nullable is True
    assert si_cols["query_tag"].index is True
    assert si_cols["date_created"].type.length == 50
    assert si_cols["date_created"].nullable is True
    assert si_cols["source"].type.length == 20
    assert si_cols["source"].nullable is False
    assert si_cols["source"].default.arg == "manual"
    assert si_cols["created_at"].default.arg.__name__ == "utc_now"
    assert isinstance(si_cols["created_at"].default.arg(None), datetime)
    assert si_cols["created_at"].nullable is False
    assert si_cols["updated_at"].default.arg.__name__ == "utc_now"
    assert si_cols["updated_at"].onupdate.arg.__name__ == "utc_now"
    assert isinstance(si_cols["updated_at"].onupdate.arg(None), datetime)
    assert si_cols["updated_at"].nullable is False

    sq = SearchQuery(query_text="apollo")
    db_session.add(sq)
    db_session.commit()
    db_session.refresh(sq)
    assert sq.results_count == 0
    assert sq.origin == "nasa_api"
    assert sq.fetched_at is not None

    db_session.add(SearchQuery(query_text="apollo"))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

    item = ScienceItem(title="Default Source Item", nasa_id="NASA-UNIQ-1")
    db_session.add(item)
    db_session.commit()
    db_session.refresh(item)
    assert item.source == "manual"
    assert item.title_pl is None
    assert item.description_pl is None
    assert item.created_at is not None
    assert item.updated_at is not None

    db_session.add(ScienceItem(title="Duplicate NASA ID", nasa_id="NASA-UNIQ-1"))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_database_manager_sqlite_connect_args_and_utc_now() -> None:
    assert utc_now().tzinfo is None

    DatabaseManager.reset_instance()
    fake_engine = MagicMock()
    with patch("app.database.create_engine", return_value=fake_engine) as mock_create:
        manager = DatabaseManager()
        assert manager.engine is fake_engine
        _, kwargs = mock_create.call_args
        assert kwargs["connect_args"] == {"check_same_thread": False}
        manager.dispose()
        fake_engine.dispose.assert_called_once()


def test_database_manager_non_sqlite_connect_args(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://user:pass@localhost/sciencenet")
    Settings.reset_instance()
    DatabaseManager.reset_instance()

    fake_engine = MagicMock()
    with (
        patch("app.config.load_dotenv"),
        patch("app.database.create_engine", return_value=fake_engine) as mock_create,
    ):
        manager = DatabaseManager()
        assert manager.engine is fake_engine
        mock_create.assert_called_once_with(
            "postgresql://user:pass@localhost/sciencenet",
            connect_args={},
        )
        manager.dispose()
        fake_engine.dispose.assert_called_once()
