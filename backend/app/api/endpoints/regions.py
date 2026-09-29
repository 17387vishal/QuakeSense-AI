from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel, ConfigDict

from backend.app.db.session import get_db
from backend.app.models.earthquake import Region, GridCell, PredictionRecord
from backend.app.schemas.common import APIResponse

router = APIRouter(prefix="/regions", tags=["Regions & Risk"])


class RegionSchema(BaseModel):
    id: int
    name: str
    code: str
    min_lat: float
    max_lat: float
    min_lon: float
    max_lon: float
    description: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class GridCellSchema(BaseModel):
    id: int
    cell_id: str
    region_code: str
    center_lat: float
    center_lon: float
    min_lat: float
    max_lat: float
    min_lon: float
    max_lon: float

    model_config = ConfigDict(from_attributes=True)


class RegionalRiskSummary(BaseModel):
    region_code: str
    region_name: str
    event_count_30d: int
    max_magnitude_30d: float
    estimated_b_value: float
    composite_risk_score: float  # [0.0 - 1.0]
    risk_level: str  # LOW, MODERATE, HIGH, SEVERE
    active_grid_cells: int
    latest_event_time: Optional[str] = None


@router.get("", response_model=APIResponse[List[RegionSchema]])
def list_regions(db: Session = Depends(get_db)):
    """List all configured seismic analysis regions."""
    regions = db.query(Region).order_by(Region.name).all()
    return APIResponse(
        success=True,
        data=[RegionSchema.model_validate(r) for r in regions],
        message=f"Retrieved {len(regions)} regions",
    )


@router.get("/{region_code}/cells", response_model=APIResponse[List[GridCellSchema]])
def list_region_cells(region_code: str, db: Session = Depends(get_db)):
    """List spatial grid cells for a given region."""
    cells = db.query(GridCell).filter(GridCell.region_code == region_code).all()
    return APIResponse(
        success=True,
        data=[GridCellSchema.model_validate(c) for c in cells],
        message=f"Retrieved {len(cells)} cells for region {region_code}",
    )
