import os

from dotenv import load_dotenv

from app.singleton import SingletonMeta


class Settings(metaclass=SingletonMeta):
    def __init__(self) -> None:
        load_dotenv()
        self.database_url: str = os.getenv("DATABASE_URL", "sqlite:///./sciencenet.db")
        raw_origins = os.getenv(
            "CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
        )
        self.cors_origins: list[str] = [
            origin.strip() for origin in raw_origins.split(",") if origin.strip()
        ]
        self.nasa_images_api_url: str = os.getenv(
            "NASA_IMAGES_API_URL", "https://images-api.nasa.gov/search"
        )
        self.nasa_api_timeout: float = float(os.getenv("NASA_API_TIMEOUT", "15.0"))
        self.stream_item_delay_ms: int = int(os.getenv("STREAM_ITEM_DELAY_MS", "0"))
        self.translate_api_url: str = os.getenv(
            "TRANSLATE_API_URL",
            "https://translate.googleapis.com/translate_a/single",
        )
