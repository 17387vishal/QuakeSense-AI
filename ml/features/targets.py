import json
import logging
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple, Union

import numpy as np
import pandas as pd

from backend.app.core.config import settings
from ml.features.builder import FeaturePipeline
from ml.features.grid import SpatialGridManager

logger = logging.getLogger("quakesense.targets")

TARGET_DEFINITION_VERSION = "v1.0.0"


class TargetGenerator:
    """
    Constructs deterministic, leakage-safe prediction targets and chronological
    spatiotemporal ML datasets.
    """

    def __init__(
        self,
        forecast_horizon_hours: int = 168,  # 7 days forecast horizon
        magnitude_threshold: float = 4.5,   # Occurrence of M >= 4.5
        version: str = TARGET_DEFINITION_VERSION,
    ):
        self.horizon_hours = forecast_horizon_hours
        self.threshold = magnitude_threshold
        self.version = version

    def compute_cell_target(
        self,
        events_df: pd.DataFrame,
        cell_id: str,
        t_ref: datetime,
    ) -> Dict[str, Any]:
        """
        Calculates target labels for a single cell for the interval [t_ref, t_ref + horizon].
        STRICT TIME BOUNDARY: Uses events exclusively within [t_ref, t_ref + horizon].
        """
        t_start = t_ref if t_ref.tzinfo else t_ref.replace(tzinfo=timezone.utc)
        t_end = t_start + timedelta(hours=self.horizon_hours)

        # Target interval events
        forecast_events = events_df[
            (events_df["cell_id"] == cell_id)
            & (events_df["timestamp_utc"] > t_start)
            & (events_df["timestamp_utc"] <= t_end)
        ]

        count = len(forecast_events)
        max_mag = float(forecast_events["magnitude"].max()) if count > 0 else 0.0
        binary_target = 1 if (count > 0 and (forecast_events["magnitude"] >= self.threshold).any()) else 0

        return {
            "target_definition_version": self.version,
            "forecast_start_utc": t_start.isoformat(),
            "forecast_end_utc": t_end.isoformat(),
            "target_horizon_hours": self.horizon_hours,
            "target_threshold_magnitude": self.threshold,
            "target_binary_occurrence": binary_target,
            "target_max_magnitude": round(max_mag, 2),
            "target_event_count": count,
        }

    def build_chronological_dataset(
        self,
        cleaned_events_df: pd.DataFrame,
        grid_cells: List[Dict[str, Any]],
        start_time: Optional[datetime] = None,
        end_time: Optional[datetime] = None,
        step_hours: int = 24,  # Advance reference time by 1 day per step
    ) -> Tuple[pd.DataFrame, Dict[str, Any]]:
        """
        Assembles feature matrix paired with subsequent forecast targets over time.
        """
        events_df = cleaned_events_df.copy()
        events_df["timestamp_utc"] = pd.to_datetime(
            events_df["timestamp_utc"], utc=True, format="ISO8601"
        )
        events_df = events_df.sort_values(by="timestamp_utc").reset_index(drop=True)

        min_catalog_time = events_df["timestamp_utc"].min()
        max_catalog_time = events_df["timestamp_utc"].max()

        # Start reference time after the largest feature lookback window (e.g. 720h = 30d, or 168h = 7d if short catalog)
        # For an MVP / shorter sample catalog, use available warm-up
        available_span_hours = (max_catalog_time - min_catalog_time).total_seconds() / 3600.0
        warmup_hours = min(72, int(available_span_hours * 0.3))

        t_start = start_time or (min_catalog_time + timedelta(hours=warmup_hours))
        t_end = end_time or (max_catalog_time - timedelta(hours=self.horizon_hours))

        if t_end <= t_start:
            # Fallback if catalog is shorter than horizon
            t_end = max_catalog_time
            t_start = min_catalog_time

        logger.info(
            f"Building dataset: reference times from {t_start.isoformat()} to {t_end.isoformat()} "
            f"in {step_hours}h steps across {len(grid_cells)} cells..."
        )

        pipeline = FeaturePipeline()
        records = []

        current_t = t_start
        while current_t <= t_end:
            for cell in grid_cells:
                cid = cell["cell_id"]
                neighbors = cell.get("neighbor_cell_ids", [])

                # 1. Compute features using strictly past events
                feats = pipeline.compute_cell_features_at_time(
                    events_df=events_df,
                    cell_id=cid,
                    t_ref=current_t,
                    neighbor_cell_ids=neighbors,
                )

                # 2. Compute targets using strictly future events in the forecast horizon
                targs = self.compute_cell_target(
                    events_df=events_df,
                    cell_id=cid,
                    t_ref=current_t,
                )

                # 3. Combine into unified record
                row = {**feats, **targs}
                row["center_lat"] = cell["center_lat"]
                row["center_lon"] = cell["center_lon"]
                row["region_code"] = cell["region_code"]
                records.append(row)

            current_t += timedelta(hours=step_hours)

        dataset_df = pd.DataFrame(records)

        # Calculate dataset statistics and class imbalance
        total_samples = len(dataset_df)
        pos_samples = int(dataset_df["target_binary_occurrence"].sum()) if total_samples > 0 else 0
        neg_samples = total_samples - pos_samples
        pos_ratio = round(pos_samples / total_samples, 4) if total_samples > 0 else 0.0
        class_weight = round(neg_samples / max(pos_samples, 1), 2)

        metadata = {
            "target_version": self.version,
            "forecast_horizon_hours": self.horizon_hours,
            "threshold_magnitude": self.threshold,
            "step_hours": step_hours,
            "total_samples": total_samples,
            "positive_samples": pos_samples,
            "negative_samples": neg_samples,
            "positive_ratio": pos_ratio,
            "recommended_scale_pos_weight": class_weight,
            "created_at_utc": datetime.now(timezone.utc).isoformat(),
        }

        logger.info(
            f"Dataset assembled: {total_samples} samples. Class distribution: "
            f"{pos_samples} positive ({pos_ratio * 100}%), {neg_samples} negative. "
            f"Recommended scale_pos_weight: {class_weight}"
        )

        return dataset_df, metadata

    def chronological_train_val_test_split(
        self,
        df: pd.DataFrame,
        train_ratio: float = 0.70,
        val_ratio: float = 0.15,
        test_ratio: float = 0.15,
    ) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
        """
        STRICT CHRONOLOGICAL SPLIT. Never randomly shuffles time series!
        """
        sorted_df = df.sort_values(by="timestamp_ref_utc").reset_index(drop=True)
        unique_timestamps = sorted_df["timestamp_ref_utc"].drop_duplicates().tolist()

        n_times = len(unique_timestamps)
        train_idx = int(np.floor(n_times * train_ratio))
        val_idx = int(np.floor(n_times * (train_ratio + val_ratio)))

        train_times = set(unique_timestamps[:train_idx])
        val_times = set(unique_timestamps[train_idx:val_idx])
        test_times = set(unique_timestamps[val_idx:])

        train_df = sorted_df[sorted_df["timestamp_ref_utc"].isin(train_times)].reset_index(drop=True)
        val_df = sorted_df[sorted_df["timestamp_ref_utc"].isin(val_times)].reset_index(drop=True)
        test_df = sorted_df[sorted_df["timestamp_ref_utc"].isin(test_times)].reset_index(drop=True)

        logger.info(
            f"Chronological split completed: train={len(train_df)}, val={len(val_df)}, test={len(test_df)}"
        )
        return train_df, val_df, test_df
