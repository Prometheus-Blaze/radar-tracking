"""Pydantic v2 API request, response, and WebSocket frame schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

PlaybackStatus = Literal["idle", "running", "paused", "completed"]
ScenarioModeType = Literal["constant_velocity", "piecewise_constant_velocity"]


class SimulationCreateRequest(BaseModel):
    """Validated parameters for creating a synthetic radar tracking simulation."""

    model_config = ConfigDict(extra="forbid")

    initial_x: float = Field(default=-350.0, ge=-10000.0, le=10000.0)
    initial_y: float = Field(default=-180.0, ge=-10000.0, le=10000.0)
    initial_vx: float = Field(default=18.0, ge=-500.0, le=500.0)
    initial_vy: float = Field(default=9.5, ge=-500.0, le=500.0)
    dt: float = Field(default=0.5, ge=0.05, le=10.0)
    num_steps: int = Field(default=80, ge=5, le=1000)
    measurement_noise_x: float = Field(default=18.0, ge=0.1, le=250.0)
    measurement_noise_y: float | None = Field(default=None, ge=0.1, le=250.0)
    process_noise_intensity: float = Field(default=0.25, ge=0.0, le=50.0)
    initial_velocity_std: float = Field(default=25.0, ge=0.5, le=200.0)
    seed: int = Field(default=42, ge=0, le=2_147_483_647)
    playback_speed: float = Field(default=1.0, ge=0.25, le=10.0)
    scenario_mode: ScenarioModeType = Field(default="constant_velocity")
    missing_measurement_rate: float = Field(default=0.0, ge=0.0, le=0.75)


class PlaybackStartRequest(BaseModel):
    """Optional override when starting WebSocket playback."""

    model_config = ConfigDict(extra="forbid")

    playback_speed: float | None = Field(default=None, ge=0.25, le=10.0)


class PlaybackSpeedRequest(BaseModel):
    """Request body for updating playback speed on an existing simulation."""

    model_config = ConfigDict(extra="forbid")

    playback_speed: float = Field(..., ge=0.25, le=10.0)


class ConfidenceEllipseSchema(BaseModel):
    """95% Gaussian uncertainty ellipse derived from 2x2 position covariance."""

    cx: float
    cy: float
    semi_major: float
    semi_minor: float
    angle_rad: float
    chi2_scale: float


class SimulationFrameSchema(BaseModel):
    """Single simulation frame transmitted via REST results and WebSocket stream."""

    type: Literal["frame"] = "frame"
    sequence: int
    time: float
    is_initial_step: bool
    has_measurement: bool
    truth_state: list[float]
    measurement: list[float] | None
    predicted_state: list[float] | None
    estimated_state: list[float]
    covariance_diagonal: list[float]
    innovation: list[float] | None
    position_rmse: float
    raw_position_rmse: float | None
    position_error: float
    raw_position_error: float | None
    velocity_error: float
    position_uncertainty: float
    innovation_magnitude: float | None
    confidence_ellipse: ConfidenceEllipseSchema
    status: PlaybackStatus


class SimulationMetricsSchema(BaseModel):
    """Aggregate scientific evaluation metrics computed against ground truth."""

    sample_count: int
    valid_measurement_count: int
    raw_rmse_x: float | None
    raw_rmse_y: float | None
    raw_rmse_2d: float | None
    filtered_rmse_x: float
    filtered_rmse_y: float
    filtered_rmse_2d: float
    velocity_rmse_x: float
    velocity_rmse_y: float
    velocity_rmse_2d: float
    rmse_improvement_pct: float | None
    mean_innovation_magnitude: float | None
    final_position_uncertainty: float
    max_position_error: float
    final_position_error: float


class NoisePresetSchema(BaseModel):
    """Predefined measurement noise scenario metadata."""

    key: str
    label: str
    sigma: float
    description: str


class SimulationMetadataResponse(BaseModel):
    """Simulation session status and summary metrics."""

    run_id: str
    status: PlaybackStatus
    current_step: int
    total_steps: int
    playback_speed: float
    config: SimulationCreateRequest
    metrics: SimulationMetricsSchema


class SimulationResultsResponse(BaseModel):
    """Complete simulation trajectory, frames, metrics, and presets."""

    run_id: str
    status: PlaybackStatus
    current_step: int
    total_steps: int
    playback_speed: float
    config: SimulationCreateRequest
    metrics: SimulationMetricsSchema
    steps: list[SimulationFrameSchema]
    noise_presets: list[NoisePresetSchema]


class NoiseComparisonEntrySchema(BaseModel):
    """Results for one predefined noise level in a controlled comparison."""

    preset: NoisePresetSchema
    metrics: SimulationMetricsSchema
    steps: list[SimulationFrameSchema]


class NoiseComparisonResponse(BaseModel):
    """Controlled comparison across low, medium, and high noise on identical truth."""

    base_config: SimulationCreateRequest
    scenarios: dict[str, NoiseComparisonEntrySchema]


class HealthResponse(BaseModel):
    """Service health status payload."""

    status: str
    service: str
    version: str
    active_sessions: int
    model: str
