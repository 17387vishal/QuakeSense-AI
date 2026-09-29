import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple, Union

import numpy as np
import pandas as pd

from backend.app.core.config import settings

logger = logging.getLogger("quakesense.cleaner")


class DataCleaner:
    """
    Cleans, validates, deduplicates, and filters raw earthquake catalog data.
    Ensures scientific data integrity while keeping raw data strictly immutable.
    """

    def __init__(
        self,
        min_latitude: float = -90.0,
        max_latitude: float = 90.0,
        min_longitude: float = -180.0,
        max_longitude: float = 180.0,
        min_depth: float = -10.0,
        max_depth: float = 1000.0,
        min_magnitude: float = 0.0,
        max_magnitude: float = 10.0,
    ):
        self.min_lat = min_latitude
        self.max_lat = max_latitude
        self.min_lon = min_longitude
        self.max_lon = max_longitude
        self.min_depth = min_depth
        self.max_depth = max_depth
        self.min_mag = min_magnitude
        self.max_mag = max_magnitude

    def load_from_raw_geojson(self, file_path: Union[str, Path]) -> pd.DataFrame:
        """Load raw GeoJSON file without modifying original file."""
        path = Path(file_path)
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)

        features = data.get("features", [])
        rows = []
        for feat in features:
            props = feat.get("properties", {}) or {}
            geom = feat.get("geometry", {}) or {}
            coords = geom.get("coordinates", []) or []

            lon = coords[0] if len(coords) > 0 else None
            lat = coords[1] if len(coords) > 1 else None
            depth = coords[2] if len(coords) > 2 else None

            rows.append(
                {
                    "event_id": feat.get("id"),
                    "timestamp": props.get("time"),
                    "latitude": lat,
                    "longitude": lon,
                    "depth_km": depth,
                    "magnitude": props.get("mag"),
                    "magnitude_type": props.get("magType"),
                    "place": props.get("place"),
                    "status": props.get("status"),
                    "source": props.get("net") or "usgs",
                    "event_url": props.get("url"),
                }
            )

        return pd.DataFrame(rows)

    def clean_dataframe(
        self, df: pd.DataFrame
    ) -> Tuple[pd.DataFrame, pd.DataFrame, Dict[str, Any]]:
        """
        Validate, normalize UTC, deduplicate, and quarantine bad records.
        Returns: (cleaned_df, quarantined_df, quality_metrics)
        """
        initial_count = len(df)
        if initial_count == 0:
            empty_df = pd.DataFrame(
                columns=[
                    "event_id",
                    "timestamp_utc",
                    "latitude",
                    "longitude",
                    "depth_km",
                    "magnitude",
                    "magnitude_type",
                    "place",
                    "status",
                    "source",
                    "event_url",
                ]
            )
            return empty_df, pd.DataFrame(), {"initial_count": 0, "cleaned_count": 0}

        working_df = df.copy()

        # Track missing values before cleaning
        missing_before = working_df.isnull().sum().to_dict()

        # Track quarantine reasons
        quarantine_reasons = []

        # 1. Event ID Validation
        id_valid = working_df["event_id"].notnull() & (
            working_df["event_id"].astype(str).str.strip() != ""
        )

        # 2. Timestamp Normalization to UTC
        timestamps_utc = []
        timestamp_valid = []
        for val in working_df["timestamp"]:
            try:
                if pd.isnull(val):
                    timestamps_utc.append(None)
                    timestamp_valid.append(False)
                elif isinstance(val, (int, float, np.integer, np.floating)):
                    # Epoch milliseconds
                    dt = datetime.fromtimestamp(val / 1000.0, tz=timezone.utc)
                    timestamps_utc.append(dt)
                    timestamp_valid.append(True)
                elif isinstance(val, str):
                    dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
                    if dt.tzinfo is None:
                        dt = dt.replace(tzinfo=timezone.utc)
                    else:
                        dt = dt.astimezone(timezone.utc)
                    timestamps_utc.append(dt)
                    timestamp_valid.append(True)
                elif isinstance(val, datetime):
                    dt = val if val.tzinfo else val.replace(tzinfo=timezone.utc)
                    timestamps_utc.append(dt.astimezone(timezone.utc))
                    timestamp_valid.append(True)
                else:
                    timestamps_utc.append(None)
                    timestamp_valid.append(False)
            except Exception:
                timestamps_utc.append(None)
                timestamp_valid.append(False)

        working_df["timestamp_utc"] = timestamps_utc
        time_mask = pd.Series(timestamp_valid, index=working_df.index)

        # 3. Numeric coercions & coordinate boundaries
        lat_numeric = pd.to_numeric(working_df["latitude"], errors="coerce")
        lon_numeric = pd.to_numeric(working_df["longitude"], errors="coerce")
        depth_numeric = pd.to_numeric(working_df["depth_km"], errors="coerce")
        mag_numeric = pd.to_numeric(working_df["magnitude"], errors="coerce")

        coord_mask = (
            lat_numeric.notnull()
            & lon_numeric.notnull()
            & (lat_numeric >= self.min_lat)
            & (lat_numeric <= self.max_lat)
            & (lon_numeric >= self.min_lon)
            & (lon_numeric <= self.max_lon)
        )
        depth_mask = (
            depth_numeric.notnull()
            & (depth_numeric >= self.min_depth)
            & (depth_numeric <= self.max_depth)
        )
        mag_mask = (
            mag_numeric.notnull()
            & (mag_numeric >= self.min_mag)
            & (mag_numeric <= self.max_mag)
        )

        valid_mask = id_valid & time_mask & coord_mask & depth_mask & mag_mask

        # Assign reasons for quarantined records
        for idx in working_df.index:
            if not valid_mask.loc[idx]:
                reasons = []
                if not id_valid.loc[idx]:
                    reasons.append("Invalid/missing event_id")
                if not time_mask.loc[idx]:
                    reasons.append("Invalid/missing timestamp")
                if not coord_mask.loc[idx]:
                    reasons.append("Invalid coordinates (lat/lon out of bounds)")
                if not depth_mask.loc[idx]:
                    reasons.append("Invalid depth (out of bounds or NaN)")
                if not mag_mask.loc[idx]:
                    reasons.append("Invalid magnitude (out of bounds or NaN)")
                quarantine_reasons.append(", ".join(reasons))
            else:
                quarantine_reasons.append(None)

        working_df["quarantine_reason"] = quarantine_reasons

        quarantined_df = working_df[~valid_mask].copy()
        clean_subset = working_df[valid_mask].copy()

        # Update numeric columns with coerced values
        clean_subset["latitude"] = lat_numeric[valid_mask]
        clean_subset["longitude"] = lon_numeric[valid_mask]
        clean_subset["depth_km"] = depth_numeric[valid_mask]
        clean_subset["magnitude"] = mag_numeric[valid_mask]

        # 4. Deduplication by event_id
        duplicates_count = clean_subset.duplicated(subset=["event_id"]).sum()
        clean_subset = clean_subset.drop_duplicates(subset=["event_id"], keep="last")

        # 5. Impute categorical missing values gracefully
        clean_subset["magnitude_type"] = (
            clean_subset["magnitude_type"].fillna("unknown").astype(str)
        )
        clean_subset["place"] = (
            clean_subset["place"].fillna("Unknown Location").astype(str)
        )
        clean_subset["status"] = clean_subset["status"].fillna("automatic").astype(str)
        clean_subset["source"] = clean_subset["source"].fillna("usgs").astype(str)
        clean_subset["event_url"] = clean_subset["event_url"].fillna("").astype(str)

        # Drop interim raw timestamp and quarantine reason from cleaned dataset
        clean_subset = clean_subset.drop(
            columns=["timestamp", "quarantine_reason"], errors="ignore"
        )

        # Sort chronologically (oldest to newest) to preserve time-ordering
        clean_subset = clean_subset.sort_values(by="timestamp_utc").reset_index(
            drop=True
        )

        # 6. Quality Metrics Report
        cleaned_count = len(clean_subset)
        quarantined_count = len(quarantined_df)

        metrics = {
            "initial_raw_count": initial_count,
            "cleaned_valid_count": cleaned_count,
            "quarantined_count": quarantined_count,
            "duplicates_removed": int(duplicates_count),
            "missing_before_cleaning": missing_before,
            "missing_after_cleaning": clean_subset.isnull().sum().to_dict(),
        }

        if cleaned_count > 0:
            metrics["temporal_extent"] = {
                "min_timestamp_utc": clean_subset["timestamp_utc"].min().isoformat(),
                "max_timestamp_utc": clean_subset["timestamp_utc"].max().isoformat(),
                "span_days": round(
                    (
                        clean_subset["timestamp_utc"].max()
                        - clean_subset["timestamp_utc"].min()
                    ).total_seconds()
                    / 86400.0,
                    2,
                ),
            }
            metrics["spatial_extent"] = {
                "min_latitude": float(clean_subset["latitude"].min()),
                "max_latitude": float(clean_subset["latitude"].max()),
                "min_longitude": float(clean_subset["longitude"].min()),
                "max_longitude": float(clean_subset["longitude"].max()),
            }
            metrics["magnitude_summary"] = {
                "min": float(clean_subset["magnitude"].min()),
                "q25": float(clean_subset["magnitude"].quantile(0.25)),
                "median": float(clean_subset["magnitude"].median()),
                "mean": round(float(clean_subset["magnitude"].mean()), 3),
                "q75": float(clean_subset["magnitude"].quantile(0.75)),
                "max": float(clean_subset["magnitude"].max()),
                "std": round(float(clean_subset["magnitude"].std()), 3),
            }
            metrics["depth_summary_km"] = {
                "min": float(clean_subset["depth_km"].min()),
                "median": float(clean_subset["depth_km"].median()),
                "max": float(clean_subset["depth_km"].max()),
            }

        return clean_subset, quarantined_df, metrics

    def run_cleaning_pipeline(
        self,
        raw_file_path: Union[str, Path],
        output_interim_dir: Optional[Union[str, Path]] = None,
    ) -> Dict[str, Any]:
        """Execute full cleaning and validation pipeline from a raw GeoJSON file."""
        out_dir = Path(output_interim_dir or settings.INTERIM_DATA_DIR)
        out_dir.mkdir(parents=True, exist_ok=True)

        raw_df = self.load_from_raw_geojson(raw_file_path)
        clean_df, quarantined_df, metrics = self.clean_dataframe(raw_df)

        timestamp_tag = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")

        # Save cleaned dataset
        cleaned_path = out_dir / f"cleaned_earthquakes_{timestamp_tag}.csv"
        clean_df.to_csv(cleaned_path, index=False)
        metrics["cleaned_file_path"] = str(cleaned_path)

        # Save quarantined dataset if any invalid rows found
        if len(quarantined_df) > 0:
            quarantined_path = out_dir / f"quarantine_{timestamp_tag}.csv"
            quarantined_df.to_csv(quarantined_path, index=False)
            metrics["quarantined_file_path"] = str(quarantined_path)
        else:
            metrics["quarantined_file_path"] = None

        return metrics
