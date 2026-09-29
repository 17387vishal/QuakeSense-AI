import logging
from typing import Generator
from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker, Session

from backend.app.core.config import settings

logger = logging.getLogger("quakesense.db")

Base = declarative_base()


def get_engine():
    # Attempt PostgreSQL first if configured, fallback to SQLite if unavailable in local dev
    db_url = settings.DATABASE_URL
    try:
        if db_url.startswith("postgresql"):
            eng = create_engine(
                db_url,
                pool_pre_ping=True,
                pool_size=10,
                max_overflow=20,
                connect_args={"connect_timeout": 3},
            )
            with eng.connect() as conn:
                conn.execute(text("SELECT 1"))
            logger.info("Connected successfully to PostgreSQL database.")
            return eng
    except Exception as e:
        logger.warning(
            f"PostgreSQL connection failed ({e}). Falling back to local SQLite engine: {settings.SQLITE_DATABASE_URL}"
        )

    # Fallback to local SQLite engine
    eng = create_engine(
        settings.SQLITE_DATABASE_URL,
        connect_args={"check_same_thread": False},
    )
    return eng


engine = get_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
