from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import Settings
from app.database import DatabaseManager
from app.views.health_view import router as health_router
from app.views.item_view import router as item_router
from app.views.search_view import router as search_router


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    db_manager = DatabaseManager()
    db_manager.create_tables()
    yield
    db_manager.dispose()


def create_app() -> FastAPI:
    settings = Settings()
    application = FastAPI(title="ScienceNet API", lifespan=lifespan)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    application.include_router(health_router)
    application.include_router(item_router)
    application.include_router(search_router)
    return application


app = create_app()
