from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.config import Settings
from app.controllers.item_controller import ItemController
from app.controllers.search_controller import SearchController
from app.database import DatabaseManager
from app.main import create_app
from app.services.nasa_client import NasaApiClient
from app.services.search_service import SearchService
from app.services.translation_service import TranslationService


def reset_all_singletons() -> None:
    if DatabaseManager in DatabaseManager._instances:
        DatabaseManager().dispose()
    DatabaseManager.reset_instance()
    SearchController.reset_instance()
    ItemController.reset_instance()
    SearchService.reset_instance()
    TranslationService.reset_instance()
    NasaApiClient.reset_instance()
    Settings.reset_instance()


@pytest.fixture(autouse=True)
def isolated_env(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> Generator[Path, None, None]:
    db_file = tmp_path / "test_sciencenet.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
    monkeypatch.setenv("NASA_IMAGES_API_URL", "https://images-api.nasa.gov/search")
    monkeypatch.setenv("NASA_API_TIMEOUT", "10.0")
    monkeypatch.setenv("STREAM_ITEM_DELAY_MS", "0")
    monkeypatch.setenv(
        "TRANSLATE_API_URL", "https://translate.googleapis.com/translate_a/single"
    )
    reset_all_singletons()
    yield db_file
    reset_all_singletons()


@pytest.fixture
def db_session() -> Generator[Session, None, None]:
    db_manager = DatabaseManager()
    db_manager.create_tables()
    session_gen = db_manager.get_session()
    session = next(session_gen)
    try:
        yield session
    finally:
        try:
            next(session_gen)
        except StopIteration:
            pass


@pytest.fixture
def client() -> Generator[TestClient, None, None]:
    app = create_app()
    with TestClient(app) as test_client:
        yield test_client
