import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field

BASE_DIR = Path(__file__).resolve().parent.parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "QuakeSense AI"
    APP_VERSION: str = "0.1.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    LOG_LEVEL: str = "INFO"
    SECRET_KEY: str = "temporary-dev-secret-key-change-in-prod"
    BASE_DIR: Path = BASE_DIR

    # Scientific safety statement mandated by Phase 00/01
    RESEARCH_DISCLAIMER: str = (
        "AI-generated research estimate - not an official earthquake warning."
    )

    # Server
    API_HOST: str = "0.0.0.0"
    API_PORT: int = 8000
    ALLOWED_ORIGINS: str = (
        "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173"
    )

    # Database
    POSTGRES_USER: str = "quakesense"
    POSTGRES_PASSWORD: str = "quakesense_secret"
    POSTGRES_DB: str = "quakesense_db"
    POSTGRES_HOST: str = "localhost"
    POSTGRES_PORT: int = 5432
    DATABASE_URL: str = "postgresql+psycopg://quakesense:quakesense_secret@localhost:5432/quakesense_db"
    SQLITE_DATABASE_URL: str = f"sqlite:///{BASE_DIR}/data/quakesense_local.db"

    # USGS Catalog Source
    USGS_API_BASE_URL: str = "https://earthquake.usgs.gov/fdsnws/event/1"
    USGS_REQUEST_TIMEOUT_SECONDS: int = 30
    USGS_MAX_RETRIES: int = 5

    # Storage paths
    DATA_DIR: Path = BASE_DIR / "data"
    RAW_DATA_DIR: Path = BASE_DIR / "data" / "raw"
    INTERIM_DATA_DIR: Path = BASE_DIR / "data" / "interim"
    PROCESSED_DATA_DIR: Path = BASE_DIR / "data" / "processed"
    MODEL_ARTIFACTS_DIR: Path = BASE_DIR / "ml" / "models" / "artifacts"

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.ALLOWED_ORIGINS.split(",") if origin.strip()]


settings = Settings()

# Ensure directories exist
for directory in [
    settings.DATA_DIR,
    settings.RAW_DATA_DIR,
    settings.INTERIM_DATA_DIR,
    settings.PROCESSED_DATA_DIR,
    settings.MODEL_ARTIFACTS_DIR,
]:
    directory.mkdir(parents=True, exist_ok=True)
