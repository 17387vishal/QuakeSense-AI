#!/usr/bin/env python3
"""
CLI script to trigger historical or incremental earthquake data ingestion from USGS ComCat.
Usage:
    python scripts/ingest_earthquakes.py --days 30 --min-magnitude 2.5
    python scripts/ingest_earthquakes.py --start-date 2026-01-01 --end-date 2026-02-01 --min-magnitude 3.0
"""
import argparse
import asyncio
import logging
import sys
from pathlib import Path
from datetime import datetime, timezone, timedelta

# Ensure repo root is on sys.path
BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from backend.app.db.init_db import init_database
from backend.app.db.session import SessionLocal
from backend.app.services.ingestion import IngestionService

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("quakesense.cli.ingest")


async def main():
    parser = argparse.ArgumentParser(description="Ingest earthquake data from USGS ComCat API.")
    parser.add_argument("--days", type=int, default=None, help="Number of preceding days to ingest from today")
    parser.add_argument("--start-date", type=str, default=None, help="Start date (YYYY-MM-DD)")
    parser.add_argument("--end-date", type=str, default=None, help="End date (YYYY-MM-DD)")
    parser.add_argument("--min-magnitude", type=float, default=2.5, help="Minimum earthquake magnitude (default: 2.5)")
    parser.add_argument("--limit", type=int, default=2000, help="Max events per request (default: 2000)")
    parser.add_argument("--region", type=str, default=None, help="Optional region code (e.g. california_saf)")

    args = parser.parse_args()

    # Ensure DB tables are ready
    init_database()

    now = datetime.now(timezone.utc)
    if args.days is not None:
        end_time = now
        start_time = now - timedelta(days=args.days)
    elif args.start_date:
        start_time = datetime.fromisoformat(args.start_date).replace(tzinfo=timezone.utc)
        if args.end_date:
            end_time = datetime.fromisoformat(args.end_date).replace(tzinfo=timezone.utc)
        else:
            end_time = now
    else:
        # Default: last 14 days
        end_time = now
        start_time = now - timedelta(days=14)

    logger.info(
        f"Starting USGS ingestion from {start_time.isoformat()} to {end_time.isoformat()} "
        f"(min_magnitude={args.min_magnitude})..."
    )

    db = SessionLocal()
    try:
        service = IngestionService(db_session=db)
        summary = await service.run_pipeline(
            start_time=start_time,
            end_time=end_time,
            min_magnitude=args.min_magnitude,
            limit=args.limit,
        )

        logger.info("=== Ingestion Finished Successfully ===")
        logger.info(f"Total Fetched:    {summary['total_fetched']}")
        logger.info(f"Valid Records:    {summary['valid_records']}")
        logger.info(f"Invalid Records:  {summary['invalid_records']}")
        logger.info(f"Inserted to DB:   {summary['inserted']}")
        logger.info(f"Updated in DB:    {summary['updated']}")
        logger.info(f"Duplicates/Skip:  {summary['skipped']}")
        logger.info(f"Raw Storage File: {summary['raw_artifact']}")

    except Exception as e:
        logger.error(f"Ingestion failed: {e}", exc_info=True)
        raise
    finally:
        db.close()


if __name__ == "__main__":
    asyncio.run(main())
