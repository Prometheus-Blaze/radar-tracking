"""Independent scientific computing core for 2D Constant Velocity Kalman filtering."""

from .kalman_filter import ConstantVelocityKalmanFilter, KalmanStepResult
from .measurement_generator import generate_noisy_measurements
from .metrics import (
    CHI2_95_DF2,
    ConfidenceEllipse,
    SimulationMetrics,
    StepErrorMetrics,
    compute_confidence_ellipse_95,
    compute_rmse_arrays,
    evaluate_simulation_metrics,
)
from .simulation import (
    NOISE_PRESETS,
    SimulationConfig,
    SimulationResult,
    SimulationStep,
    run_noise_comparison,
    run_simulation,
)
from .state_space import (
    MEASUREMENT_DIM,
    STATE_DIM,
    build_measurement_covariance,
    build_observation_matrix,
    build_process_noise_covariance,
    build_transition_matrix,
    is_symmetric_positive_semidefinite,
    validate_covariance_matrix,
)
from .target_generator import ScenarioMode, generate_target_trajectory

__all__ = [
    "CHI2_95_DF2",
    "ConfidenceEllipse",
    "ConstantVelocityKalmanFilter",
    "KalmanStepResult",
    "MEASUREMENT_DIM",
    "NOISE_PRESETS",
    "STATE_DIM",
    "ScenarioMode",
    "SimulationConfig",
    "SimulationMetrics",
    "SimulationResult",
    "SimulationStep",
    "StepErrorMetrics",
    "build_measurement_covariance",
    "build_observation_matrix",
    "build_process_noise_covariance",
    "build_transition_matrix",
    "compute_confidence_ellipse_95",
    "compute_rmse_arrays",
    "evaluate_simulation_metrics",
    "generate_noisy_measurements",
    "generate_target_trajectory",
    "is_symmetric_positive_semidefinite",
    "run_noise_comparison",
    "run_simulation",
    "validate_covariance_matrix",
]
