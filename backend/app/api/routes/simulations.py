"""REST endpoints for radar simulation creation, playback control, comparison, and export."""

from __future__ import annotations

import csv
import io
import json

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.responses import StreamingResponse

from app.api.dependencies import get_session_manager
from app.schemas.simulation import (
    NoiseComparisonResponse,
    NoisePresetSchema,
    PlaybackSpeedRequest,
    PlaybackStartRequest,
    SimulationCreateRequest,
    SimulationFrameSchema,
    SimulationMetadataResponse,
    SimulationResultsResponse,
)
from app.services.session_manager import SessionManager, SimulationSession, get_noise_presets

router = APIRouter(prefix="/simulations", tags=["simulations"])


def _require_session(manager: SessionManager, run_id: str) -> SimulationSession:
    try:
        return manager.get_session(run_id)
    except KeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Simulation run '{run_id}' was not found.",
        ) from exc


@router.get("/presets", response_model=list[NoisePresetSchema])
async def list_noise_presets() -> list[NoisePresetSchema]:
    """Return predefined measurement noise presets."""
    return get_noise_presets()


@router.post("/compare-noise", response_model=NoiseComparisonResponse)
async def compare_noise_scenarios(
    payload: SimulationCreateRequest,
    manager: SessionManager = Depends(get_session_manager),
) -> NoiseComparisonResponse:
    """Evaluate low, medium, and high measurement noise over the same ground-truth path."""
    return manager.compare_noise(payload)


@router.post(
    "",
    response_model=SimulationMetadataResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_simulation(
    payload: SimulationCreateRequest,
    manager: SessionManager = Depends(get_session_manager),
) -> SimulationMetadataResponse:
    """Create and compute a deterministic radar tracking simulation session."""
    session = await manager.create_session(payload)
    return session.to_metadata()


@router.get("/{run_id}", response_model=SimulationMetadataResponse)
async def get_simulation_metadata(
    run_id: str,
    manager: SessionManager = Depends(get_session_manager),
) -> SimulationMetadataResponse:
    """Return simulation session metadata and playback cursor status."""
    session = _require_session(manager, run_id)
    return session.to_metadata()


@router.get("/{run_id}/results", response_model=SimulationResultsResponse)
async def get_simulation_results(
    run_id: str,
    manager: SessionManager = Depends(get_session_manager),
) -> SimulationResultsResponse:
    """Return full trajectory, Kalman filter state sequence, and summary metrics."""
    session = _require_session(manager, run_id)
    return session.to_results()


@router.post("/{run_id}/start", response_model=SimulationMetadataResponse)
async def start_simulation_playback(
    run_id: str,
    payload: PlaybackStartRequest | None = None,
    manager: SessionManager = Depends(get_session_manager),
) -> SimulationMetadataResponse:
    """Start or resume WebSocket frame playback for a simulation."""
    _require_session(manager, run_id)
    speed = None if payload is None else payload.playback_speed
    session = await manager.start(run_id, playback_speed=speed)
    return session.to_metadata()


@router.post("/{run_id}/pause", response_model=SimulationMetadataResponse)
async def pause_simulation_playback(
    run_id: str,
    manager: SessionManager = Depends(get_session_manager),
) -> SimulationMetadataResponse:
    """Pause live WebSocket frame playback."""
    _require_session(manager, run_id)
    session = await manager.pause(run_id)
    return session.to_metadata()


@router.post("/{run_id}/reset", response_model=SimulationMetadataResponse)
async def reset_simulation_playback(
    run_id: str,
    manager: SessionManager = Depends(get_session_manager),
) -> SimulationMetadataResponse:
    """Reset playback cursor back to step 0."""
    _require_session(manager, run_id)
    session = await manager.reset(run_id)
    return session.to_metadata()


@router.post("/{run_id}/step", response_model=SimulationFrameSchema)
async def step_simulation_playback(
    run_id: str,
    manager: SessionManager = Depends(get_session_manager),
) -> SimulationFrameSchema:
    """Advance playback forward by one discrete simulation step."""
    _require_session(manager, run_id)
    _, frame = await manager.step_forward(run_id)
    return frame


@router.patch("/{run_id}/playback", response_model=SimulationMetadataResponse)
async def update_playback_speed(
    run_id: str,
    payload: PlaybackSpeedRequest,
    manager: SessionManager = Depends(get_session_manager),
) -> SimulationMetadataResponse:
    """Update playback speed multiplier on an active simulation."""
    _require_session(manager, run_id)
    session = await manager.set_speed(run_id, payload.playback_speed)
    return session.to_metadata()


@router.get("/{run_id}/export/csv")
async def export_simulation_csv(
    run_id: str,
    manager: SessionManager = Depends(get_session_manager),
) -> StreamingResponse:
    """Export per-step simulation truth, observations, estimates, and errors as CSV."""
    session = _require_session(manager, run_id)
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "sequence",
            "time_s",
            "truth_px_m",
            "truth_py_m",
            "truth_vx_mps",
            "truth_vy_mps",
            "meas_px_m",
            "meas_py_m",
            "pred_px_m",
            "pred_py_m",
            "pred_vx_mps",
            "pred_vy_mps",
            "est_px_m",
            "est_py_m",
            "est_vx_mps",
            "est_vy_mps",
            "cov_pxx_m2",
            "cov_pyy_m2",
            "cov_vxvx_m2s2",
            "cov_vyvy_m2s2",
            "innov_x_m",
            "innov_y_m",
            "position_error_m",
            "raw_position_error_m",
            "velocity_error_mps",
            "running_rmse_m",
            "position_uncertainty_m",
        ]
    )

    for step in session.result.steps:
        meas = step.measurement
        pred = step.predicted_state
        innov = step.innovation
        writer.writerow(
            [
                step.sequence,
                f"{step.time:.4f}",
                f"{step.truth_state[0]:.6f}",
                f"{step.truth_state[1]:.6f}",
                f"{step.truth_state[2]:.6f}",
                f"{step.truth_state[3]:.6f}",
                "" if meas is None else f"{meas[0]:.6f}",
                "" if meas is None else f"{meas[1]:.6f}",
                "" if pred is None else f"{pred[0]:.6f}",
                "" if pred is None else f"{pred[1]:.6f}",
                "" if pred is None else f"{pred[2]:.6f}",
                "" if pred is None else f"{pred[3]:.6f}",
                f"{step.estimated_state[0]:.6f}",
                f"{step.estimated_state[1]:.6f}",
                f"{step.estimated_state[2]:.6f}",
                f"{step.estimated_state[3]:.6f}",
                f"{step.covariance_diagonal[0]:.6f}",
                f"{step.covariance_diagonal[1]:.6f}",
                f"{step.covariance_diagonal[2]:.6f}",
                f"{step.covariance_diagonal[3]:.6f}",
                "" if innov is None else f"{innov[0]:.6f}",
                "" if innov is None else f"{innov[1]:.6f}",
                f"{step.position_error:.6f}",
                "" if step.raw_position_error is None else f"{step.raw_position_error:.6f}",
                f"{step.velocity_error:.6f}",
                f"{step.running_position_rmse:.6f}",
                f"{step.position_uncertainty:.6f}",
            ]
        )

    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="radar_simulation_{run_id}.csv"'},
    )


@router.get("/{run_id}/export/json")
async def export_simulation_json(
    run_id: str,
    manager: SessionManager = Depends(get_session_manager),
) -> Response:
    """Export complete structured simulation results as JSON."""
    session = _require_session(manager, run_id)
    body = json.dumps(session.to_results().model_dump(), indent=2)
    return Response(
        content=body,
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="radar_simulation_{run_id}.json"'},
    )
