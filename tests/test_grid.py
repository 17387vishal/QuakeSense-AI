import pytest
import pandas as pd
from ml.features.grid import SpatialGridManager
from backend.app.db.init_db import init_database
from backend.app.db.session import SessionLocal
from backend.app.models.earthquake import GridCell


def test_grid_generation_and_topology():
    manager = SpatialGridManager(cell_size_deg=1.0)
    cells = manager.generate_grid_for_bounds(
        region_code="test_reg",
        min_lat=30.0,
        max_lat=33.0,  # 3 lat steps
        min_lon=-120.0,
        max_lon=-117.0,  # 3 lon steps
    )

    # 3x3 = 9 cells
    assert len(cells) == 9

    # Check center cell (1, 1) has exactly 8 neighbors
    center = next(c for c in cells if c["lat_idx"] == 1 and c["lon_idx"] == 1)
    assert len(center["neighbor_cell_ids"]) == 8

    # Check corner cell (0, 0) has exactly 3 neighbors
    corner = next(c for c in cells if c["lat_idx"] == 0 and c["lon_idx"] == 0)
    assert len(corner["neighbor_cell_ids"]) == 3

    # Check edge cell (0, 1) has exactly 5 neighbors
    edge = next(c for c in cells if c["lat_idx"] == 0 and c["lon_idx"] == 1)
    assert len(edge["neighbor_cell_ids"]) == 5


def test_point_cell_assignment():
    manager = SpatialGridManager(cell_size_deg=1.0)

    # Point clearly inside cell (1, 1)
    cell_id = manager.assign_cell_to_point(
        lat=31.5,
        lon=-118.5,
        region_code="test_reg",
        min_lat=30.0,
        max_lat=33.0,
        min_lon=-120.0,
        max_lon=-117.0,
    )
    assert cell_id == "test_reg_cell_1_1"

    # Point outside bounds -> None
    out_cell = manager.assign_cell_to_point(
        lat=45.0,
        lon=-118.5,
        region_code="test_reg",
        min_lat=30.0,
        max_lat=33.0,
        min_lon=-120.0,
        max_lon=-117.0,
    )
    assert out_cell is None


def test_dataframe_vectorized_assignment():
    manager = SpatialGridManager(cell_size_deg=1.0)
    df = pd.DataFrame(
        [
            {"latitude": 30.5, "longitude": -119.5},
            {"latitude": 32.5, "longitude": -117.5},
            {"latitude": 50.0, "longitude": 0.0},  # Out of bounds
        ]
    )

    assigned = manager.assign_cells_to_dataframe(
        df=df,
        region_code="test_reg",
        min_lat=30.0,
        max_lat=33.0,
        min_lon=-120.0,
        max_lon=-117.0,
    )

    assert assigned["cell_id"].iloc[0] == "test_reg_cell_0_0"
    assert assigned["cell_id"].iloc[1] == "test_reg_cell_2_2"
    assert pd.isna(assigned["cell_id"].iloc[2])


def test_database_sync():
    init_database()
    db = SessionLocal()
    try:
        manager = SpatialGridManager(cell_size_deg=2.0)
        sync_result = manager.sync_grid_to_database(db, region_code="california_saf")
        assert sync_result["total_cells"] > 0

        # Verify query for newly synced grid cells
        db_cells = (
            db.query(GridCell)
            .filter(
                GridCell.region_code == "california_saf",
                GridCell.cell_id.like("california_saf_cell_%"),
            )
            .all()
        )
        assert len(db_cells) == sync_result["total_cells"]
    finally:
        db.close()
