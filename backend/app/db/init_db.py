import logging
from backend.app.db.session import engine, Base, SessionLocal
from backend.app.models.earthquake import EarthquakeEvent, Region, GridCell, PredictionRecord

logger = logging.getLogger("quakesense.init_db")

DEFAULT_REGIONS = [
    {
        "name": "California - San Andreas Fault System",
        "code": "california_saf",
        "min_lat": 32.0,
        "max_lat": 42.0,
        "min_lon": -125.0,
        "max_lon": -114.0,
        "description": "High-density strike-slip fault zone along the North American / Pacific plate boundary.",
    },
    {
        "name": "Japan - Honshu Subduction Arc",
        "code": "japan_honshu",
        "min_lat": 30.0,
        "max_lat": 41.0,
        "min_lon": 135.0,
        "max_lon": 145.0,
        "description": "Subduction megathrust zone between the Pacific, Philippine, and Okhotsk plates.",
    },
    {
        "name": "Cascadia Subduction Zone",
        "code": "cascadia_subduction",
        "min_lat": 40.0,
        "max_lat": 51.0,
        "min_lon": -128.0,
        "max_lon": -121.0,
        "description": "Juan de Fuca subduction boundary offshore Oregon and Washington.",
    },
]


def init_database():
    """Create tables and seed core baseline regions."""
    logger.info("Initializing database schema...")
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        for reg_data in DEFAULT_REGIONS:
            existing = db.query(Region).filter_by(code=reg_data["code"]).first()
            if not existing:
                region = Region(**reg_data)
                db.add(region)
        db.commit()
        logger.info("Database schema and baseline regions initialized successfully.")
    except Exception as e:
        db.rollback()
        logger.error(f"Error seeding baseline regions: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    init_database()
