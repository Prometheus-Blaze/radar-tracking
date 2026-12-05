"""WebSocket streaming endpoint for live simulation playback."""

from __future__ import annotations

import json

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.api.dependencies import get_ws_session_manager

router = APIRouter(tags=["websocket"])


@router.websocket("/api/v1/simulations/{run_id}/stream")
async def stream_simulation(websocket: WebSocket, run_id: str) -> None:
    """Stream real-time simulation frames for an active simulation run."""
    manager = get_ws_session_manager(websocket)
    await websocket.accept()
    try:
        await manager.register_ws(run_id, websocket)
    except KeyError:
        await websocket.send_json(
            {"type": "error", "detail": f"Simulation run '{run_id}' was not found."}
        )
        await websocket.close(code=4404)
        return

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                continue
            if isinstance(msg, dict) and msg.get("action") == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        manager.unregister_ws(run_id, websocket)
