"""Health check route."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.dependencies import get_session_manager
from app.config import settings
from app.schemas.simulation import HealthResponse
from app.services.session_manager import SessionManager

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health_check(
    manager: SessionManager = Depends(get_session_manager),
) -> HealthResponse:
    """Return service availability and engine metadata."""
    return HealthResponse(
        status="ok",
        service=settings.title,
        version=settings.version,
        active_sessions=manager.active_count,
        model="2D Cartesian Constant Velocity Kalman Filter",
    )
