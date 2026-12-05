"""FastAPI dependency helpers."""

from __future__ import annotations

from fastapi import Request, WebSocket

from app.services.session_manager import SessionManager


def get_session_manager(request: Request) -> SessionManager:
    """Retrieve the application-scoped SessionManager from FastAPI app state."""
    return request.app.state.session_manager  # type: ignore[no-any-return]


def get_ws_session_manager(websocket: WebSocket) -> SessionManager:
    """Retrieve the application-scoped SessionManager for WebSocket endpoints."""
    return websocket.app.state.session_manager  # type: ignore[no-any-return]
