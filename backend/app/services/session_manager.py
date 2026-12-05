"""Simulation session lifecycle and WebSocket playback streaming manager."""

from __future__ import annotations

import asyncio
import contextlib
import uuid
from collections import OrderedDict
from dataclasses import dataclass, field

from fastapi import WebSocket

from app.config import settings
from app.core.metrics import SimulationMetrics
from app.core.simulation import (
    NOISE_PRESETS,
    SimulationConfig,
    SimulationResult,
    SimulationStep,
    run_noise_comparison,
    run_simulation,
)
from app.schemas.simulation import (
    ConfidenceEllipseSchema,
    NoiseComparisonEntrySchema,
    NoiseComparisonResponse,
    NoisePresetSchema,
    PlaybackStatus,
    SimulationCreateRequest,
    SimulationFrameSchema,
    SimulationMetadataResponse,
    SimulationMetricsSchema,
    SimulationResultsResponse,
)


def to_core_config(req: SimulationCreateRequest) -> SimulationConfig:
    """Map validated Pydantic API request into pure scientific SimulationConfig."""
    return SimulationConfig(
        initial_x=req.initial_x,
        initial_y=req.initial_y,
        initial_vx=req.initial_vx,
        initial_vy=req.initial_vy,
        dt=req.dt,
        num_steps=req.num_steps,
        measurement_noise_x=req.measurement_noise_x,
        measurement_noise_y=req.measurement_noise_y,
        process_noise_intensity=req.process_noise_intensity,
        initial_velocity_std=req.initial_velocity_std,
        seed=req.seed,
        scenario_mode=req.scenario_mode,
        missing_measurement_rate=req.missing_measurement_rate,
    )


def serialize_metrics(metrics: SimulationMetrics) -> SimulationMetricsSchema:
    """Convert core SimulationMetrics dataclass to API schema."""
    return SimulationMetricsSchema(
        sample_count=metrics.sample_count,
        valid_measurement_count=metrics.valid_measurement_count,
        raw_rmse_x=metrics.raw_rmse_x,
        raw_rmse_y=metrics.raw_rmse_y,
        raw_rmse_2d=metrics.raw_rmse_2d,
        filtered_rmse_x=metrics.filtered_rmse_x,
        filtered_rmse_y=metrics.filtered_rmse_y,
        filtered_rmse_2d=metrics.filtered_rmse_2d,
        velocity_rmse_x=metrics.velocity_rmse_x,
        velocity_rmse_y=metrics.velocity_rmse_y,
        velocity_rmse_2d=metrics.velocity_rmse_2d,
        rmse_improvement_pct=metrics.rmse_improvement_pct,
        mean_innovation_magnitude=metrics.mean_innovation_magnitude,
        final_position_uncertainty=metrics.final_position_uncertainty,
        max_position_error=metrics.max_position_error,
        final_position_error=metrics.final_position_error,
    )


def serialize_step(step: SimulationStep, status: PlaybackStatus) -> SimulationFrameSchema:
    """Convert a single SimulationStep into a validated WebSocket/REST frame."""
    return SimulationFrameSchema(
        type="frame",
        sequence=step.sequence,
        time=step.time,
        is_initial_step=step.is_initial_step,
        has_measurement=step.has_measurement,
        truth_state=[float(v) for v in step.truth_state],
        measurement=None if step.measurement is None else [float(v) for v in step.measurement],
        predicted_state=(
            None if step.predicted_state is None else [float(v) for v in step.predicted_state]
        ),
        estimated_state=[float(v) for v in step.estimated_state],
        covariance_diagonal=[float(v) for v in step.covariance_diagonal],
        innovation=None if step.innovation is None else [float(v) for v in step.innovation],
        position_rmse=float(step.running_position_rmse),
        raw_position_rmse=step.running_raw_rmse,
        position_error=float(step.position_error),
        raw_position_error=step.raw_position_error,
        velocity_error=float(step.velocity_error),
        position_uncertainty=float(step.position_uncertainty),
        innovation_magnitude=step.innovation_magnitude,
        confidence_ellipse=ConfidenceEllipseSchema(
            cx=step.confidence_ellipse.cx,
            cy=step.confidence_ellipse.cy,
            semi_major=step.confidence_ellipse.semi_major,
            semi_minor=step.confidence_ellipse.semi_minor,
            angle_rad=step.confidence_ellipse.angle_rad,
            chi2_scale=step.confidence_ellipse.chi2_scale,
        ),
        status=status,
    )


def get_noise_presets() -> list[NoisePresetSchema]:
    """Return predefined measurement noise preset metadata."""
    return [
        NoisePresetSchema(
            key=str(spec["key"]),
            label=str(spec["label"]),
            sigma=float(spec["sigma"]),
            description=str(spec["description"]),
        )
        for spec in NOISE_PRESETS.values()
    ]


@dataclass
class SimulationSession:
    """In-memory simulation session holding computed outputs and playback cursor."""

    run_id: str
    config: SimulationCreateRequest
    result: SimulationResult
    playback_speed: float
    status: PlaybackStatus = "idle"
    current_step: int = 0
    subscribers: set[WebSocket] = field(default_factory=set)
    playback_task: asyncio.Task[None] | None = None
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    @property
    def total_steps(self) -> int:
        return len(self.result.steps)

    def current_frame(self) -> SimulationFrameSchema:
        return serialize_step(self.result.steps[self.current_step], self.status)

    def to_metadata(self) -> SimulationMetadataResponse:
        return SimulationMetadataResponse(
            run_id=self.run_id,
            status=self.status,
            current_step=self.current_step,
            total_steps=self.total_steps,
            playback_speed=self.playback_speed,
            config=self.config,
            metrics=serialize_metrics(self.result.metrics),
        )

    def to_results(self) -> SimulationResultsResponse:
        return SimulationResultsResponse(
            run_id=self.run_id,
            status=self.status,
            current_step=self.current_step,
            total_steps=self.total_steps,
            playback_speed=self.playback_speed,
            config=self.config,
            metrics=serialize_metrics(self.result.metrics),
            steps=[serialize_step(step, self.status) for step in self.result.steps],
            noise_presets=get_noise_presets(),
        )


class SessionManager:
    """Bounded in-memory simulation session registry and WebSocket broadcaster."""

    def __init__(self, max_sessions: int = settings.max_sessions) -> None:
        self._max_sessions = max_sessions
        self._sessions: OrderedDict[str, SimulationSession] = OrderedDict()

    @property
    def active_count(self) -> int:
        return len(self._sessions)

    async def create_session(self, req: SimulationCreateRequest) -> SimulationSession:
        core_cfg = to_core_config(req)
        result = run_simulation(core_cfg)
        run_id = uuid.uuid4().hex[:12]
        session = SimulationSession(
            run_id=run_id,
            config=req,
            result=result,
            playback_speed=req.playback_speed,
        )

        while len(self._sessions) >= self._max_sessions:
            _, evicted = self._sessions.popitem(last=False)
            await self._cancel_playback_task(evicted)

        self._sessions[run_id] = session
        return session

    def get_session(self, run_id: str) -> SimulationSession:
        session = self._sessions.get(run_id)
        if session is None:
            raise KeyError(run_id)
        self._sessions.move_to_end(run_id)
        return session

    def compare_noise(self, req: SimulationCreateRequest) -> NoiseComparisonResponse:
        core_cfg = to_core_config(req)
        comparison = run_noise_comparison(core_cfg)
        presets_by_key = {p.key: p for p in get_noise_presets()}
        entries: dict[str, NoiseComparisonEntrySchema] = {}
        for key, res in comparison.items():
            entries[key] = NoiseComparisonEntrySchema(
                preset=presets_by_key[key],
                metrics=serialize_metrics(res.metrics),
                steps=[serialize_step(s, "completed") for s in res.steps],
            )
        return NoiseComparisonResponse(base_config=req, scenarios=entries)

    async def _cancel_playback_task(self, session: SimulationSession) -> None:
        task = session.playback_task
        session.playback_task = None
        if task is not None and not task.done():
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await task

    async def _broadcast_json(
        self,
        session: SimulationSession,
        payload: dict[str, object],
    ) -> None:
        if not session.subscribers:
            return
        dead: list[WebSocket] = []
        for ws in list(session.subscribers):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            session.subscribers.discard(ws)

    async def _broadcast_current_frame(self, session: SimulationSession) -> None:
        frame = session.current_frame()
        await self._broadcast_json(session, frame.model_dump())

    async def start(
        self,
        run_id: str,
        playback_speed: float | None = None,
    ) -> SimulationSession:
        session = self.get_session(run_id)
        async with session.lock:
            await self._cancel_playback_task(session)
            if playback_speed is not None:
                session.playback_speed = playback_speed
            if session.status == "completed" or session.current_step >= session.total_steps - 1:
                session.current_step = 0
            session.status = "running"
            await self._broadcast_current_frame(session)
            session.playback_task = asyncio.create_task(self._playback_loop(session))
            return session

    async def pause(self, run_id: str) -> SimulationSession:
        session = self.get_session(run_id)
        async with session.lock:
            await self._cancel_playback_task(session)
            if session.status == "running":
                session.status = "paused"
                await self._broadcast_current_frame(session)
            return session

    async def reset(self, run_id: str) -> SimulationSession:
        session = self.get_session(run_id)
        async with session.lock:
            await self._cancel_playback_task(session)
            session.current_step = 0
            session.status = "idle"
            await self._broadcast_current_frame(session)
            return session

    async def step_forward(self, run_id: str) -> tuple[SimulationSession, SimulationFrameSchema]:
        session = self.get_session(run_id)
        async with session.lock:
            await self._cancel_playback_task(session)
            if session.current_step < session.total_steps - 1:
                session.current_step += 1
            if session.current_step >= session.total_steps - 1:
                session.status = "completed"
            else:
                session.status = "paused"
            frame = session.current_frame()
            await self._broadcast_json(session, frame.model_dump())
            return session, frame

    async def set_speed(self, run_id: str, playback_speed: float) -> SimulationSession:
        session = self.get_session(run_id)
        async with session.lock:
            session.playback_speed = playback_speed
            return session

    async def register_ws(self, run_id: str, websocket: WebSocket) -> SimulationSession:
        session = self.get_session(run_id)
        session.subscribers.add(websocket)
        await websocket.send_json(session.current_frame().model_dump())
        return session

    def unregister_ws(self, run_id: str, websocket: WebSocket) -> None:
        session = self._sessions.get(run_id)
        if session is not None:
            session.subscribers.discard(websocket)

    async def _playback_loop(self, session: SimulationSession) -> None:
        try:
            while session.status == "running":
                interval = max(
                    settings.min_ws_interval_sec,
                    session.config.dt / max(session.playback_speed, 0.1),
                )
                await asyncio.sleep(interval)

                async with session.lock:
                    if session.status != "running":
                        break
                    if session.current_step >= session.total_steps - 1:
                        session.status = "completed"
                        await self._broadcast_current_frame(session)
                        break

                    session.current_step += 1
                    if session.current_step >= session.total_steps - 1:
                        session.status = "completed"
                    await self._broadcast_current_frame(session)
                    if session.status == "completed":
                        break
        except asyncio.CancelledError:
            raise

    async def shutdown(self) -> None:
        for session in list(self._sessions.values()):
            await self._cancel_playback_task(session)
            for ws in list(session.subscribers):
                with contextlib.suppress(Exception):
                    await ws.close()
            session.subscribers.clear()
        self._sessions.clear()
