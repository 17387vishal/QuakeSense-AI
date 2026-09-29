from datetime import datetime, timezone
from typing import Generic, Optional, TypeVar
from pydantic import BaseModel, Field

T = TypeVar("T")

MANDATORY_DISCLAIMER = "AI-generated research estimate - not an official earthquake warning."


class HealthResponse(BaseModel):
    status: str = "ok"
    app_name: str
    version: str
    timestamp_utc: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    environment: str
    database_connected: bool
    disclaimer: str = MANDATORY_DISCLAIMER


class APIResponse(BaseModel, Generic[T]):
    success: bool = True
    data: Optional[T] = None
    message: Optional[str] = None
    disclaimer: str = MANDATORY_DISCLAIMER
    timestamp_utc: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
