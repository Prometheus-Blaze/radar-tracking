"""End-to-end deterministic radar tracking simulation orchestrator."""

from __future__ import annotations

from dataclasses import dataclass, replace

import numpy as np
from numpy.typing import NDArray

from .kalman_filter import ConstantVelocityKalmanFilter
from .measurement_generator import generate_noisy_measurements
from .metrics import (
    ConfidenceEllipse,
    SimulationMetrics,
    evaluate_simulation_metrics,
)
from .target_generator import ScenarioMode, generate_target_trajectory

NOISE_PRESETS: dict[str, dict[str, float | str]] = {
    "low": {
        "key": "low",
        "label": "Low Measurement Noise",
        "sigma": 5.0,
        "description": "High-precision simulated Cartesian observations (sigma = 5.0 m).",
    },
    "medium": {
        "key": "medium",
        "label": "Medium Measurement Noise",
        "sigma": 18.0,
        "description": "Baseline noisy simulated radar observations (sigma = 18.0 m).",
    },
    "high": {
        "key": "high",
        "label": "High Measurement Noise",
        "sigma": 40.0,
        "description": (
            "Heavy simulated sensor jitter demonstrating filter smoothing (sigma = 40.0 m)."
        ),
    },
}


@dataclass(frozen=True)
class SimulationConfig:
    """Configuration parameters for a deterministic 2D radar tracking simulation."""

    initial_x: float = -350.0
    initial_y: float = -180.0
    initial_vx: float = 18.0
    initial_vy: float = 9.5
    dt: float = 0.5
    num_steps: int = 80
    measurement_noise_x: float = 18.0
    measurement_noise_y: float | None = None
    process_noise_intensity: float = 0.25
    initial_velocity_std: float = 25.0
    seed: int = 42
    scenario_mode: ScenarioMode = "constant_velocity"
    missing_measurement_rate: float = 0.0


@dataclass(frozen=True)
class SimulationStep:
    """Unified simulation step payload containing truth, observation, filter, and error data."""

    sequence: int
    time: float
    is_initial_step: bool
    has_measurement: bool
    truth_state: NDArray[np.float64]
    measurement: NDArray[np.float64] | None
    predicted_state: NDArray[np.float64] | None
    estimated_state: NDArray[np.float64]
    covariance_diagonal: NDArray[np.float64]
    position_covariance_2x2: NDArray[np.float64]
    innovation: NDArray[np.float64] | None
    position_error: float
    raw_position_error: float | None
    velocity_error: float
    running_position_rmse: float
    running_raw_rmse: float | None
    position_uncertainty: float
    innovation_magnitude: float | None
    confidence_ellipse: ConfidenceEllipse


@dataclass(frozen=True)
class SimulationResult:
    """Complete output of a deterministic radar tracking simulation."""

    config: SimulationConfig
    steps: list[SimulationStep]
    metrics: SimulationMetrics


def run_simulation(config: SimulationConfig) -> SimulationResult:
    """Execute truth generation, noisy radar measurement sampling, Kalman filtering, and metrics."""
    times, truth_states = generate_target_trajectory(
        initial_x=config.initial_x,
        initial_y=config.initial_y,
        initial_vx=config.initial_vx,
        initial_vy=config.initial_vy,
        dt=config.dt,
        num_steps=config.num_steps,
        scenario_mode=config.scenario_mode,
    )

    sigma_y = (
        config.measurement_noise_x
        if config.measurement_noise_y is None
        else config.measurement_noise_y
    )
    measurements = generate_noisy_measurements(
        truth_states=truth_states,
        sigma_x=config.measurement_noise_x,
        sigma_y=sigma_y,
        seed=config.seed,
        missing_probability=config.missing_measurement_rate,
    )

    kf = ConstantVelocityKalmanFilter(
        dt=config.dt,
        process_noise_intensity=config.process_noise_intensity,
        measurement_noise_x=config.measurement_noise_x,
        measurement_noise_y=sigma_y,
        initial_velocity_std=config.initial_velocity_std,
    )
    filter_results = kf.run_sequence(measurements)
    step_metrics, summary = evaluate_simulation_metrics(truth_states, filter_results)

    steps: list[SimulationStep] = []
    for res, sm in zip(filter_results, step_metrics):
        idx = res.step_index
        steps.append(
            SimulationStep(
                sequence=idx,
                time=float(times[idx]),
                is_initial_step=res.is_initial_step,
                has_measurement=res.has_measurement,
                truth_state=truth_states[idx].copy(),
                measurement=None if res.measurement is None else res.measurement.copy(),
                predicted_state=None if res.predicted_state is None else res.predicted_state.copy(),
                estimated_state=res.estimated_state.copy(),
                covariance_diagonal=np.diag(res.estimated_covariance).copy(),
                position_covariance_2x2=res.estimated_covariance[:2, :2].copy(),
                innovation=None if res.innovation is None else res.innovation.copy(),
                position_error=sm.position_error,
                raw_position_error=sm.raw_position_error,
                velocity_error=sm.velocity_error,
                running_position_rmse=sm.running_position_rmse,
                running_raw_rmse=sm.running_raw_rmse,
                position_uncertainty=sm.position_uncertainty,
                innovation_magnitude=sm.innovation_magnitude,
                confidence_ellipse=sm.confidence_ellipse,
            )
        )

    return SimulationResult(
        config=config,
        steps=steps,
        metrics=summary,
    )


def run_noise_comparison(
    base_config: SimulationConfig,
    noise_levels: dict[str, float] | None = None,
) -> dict[str, SimulationResult]:
    """Compare low, medium, and high measurement noise on the exact same target path."""
    levels = (
        {key: float(spec["sigma"]) for key, spec in NOISE_PRESETS.items()}
        if noise_levels is None
        else noise_levels
    )
    results: dict[str, SimulationResult] = {}
    for label, sigma in levels.items():
        cfg = replace(
            base_config,
            measurement_noise_x=float(sigma),
            measurement_noise_y=None,
        )
        results[label] = run_simulation(cfg)
    return results
