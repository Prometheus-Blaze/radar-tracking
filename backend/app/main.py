"""FastAPI application entry point for RADAR LAB."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.health import router as health_router
from app.api.routes.simulations import router as simulations_router
from app.api.websocket import router as websocket_router
from app.config import settings
from app.services.session_manager import SessionManager


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Manage SessionManager initialization and graceful background task shutdown."""
    manager = SessionManager(max_sessions=settings.max_sessions)
    app.state.session_manager = manager
    try:
        yield
    finally:
        await manager.shutdown()


def create_app() -> FastAPI:
    """Build and configure the FastAPI application."""
    application = FastAPI(
        title=settings.title,
        version=settings.version,
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_origin_regex=settings.cors_origin_regex,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.include_router(health_router, prefix=settings.api_prefix)
    application.include_router(simulations_router, prefix=settings.api_prefix)
    application.include_router(websocket_router)
    return application


app = create_app()
