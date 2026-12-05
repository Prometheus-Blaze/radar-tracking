"""Independent scientific computing core for 2D Constant Velocity Kalman filtering."""

from .kalman_filter import ConstantVelocityKalmanFilter, KalmanStepResult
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

__all__ = [
    "ConstantVelocityKalmanFilter",
    "KalmanStepResult",
    "MEASUREMENT_DIM",
    "STATE_DIM",
    "build_measurement_covariance",
    "build_observation_matrix",
    "build_process_noise_covariance",
    "build_transition_matrix",
    "is_symmetric_positive_semidefinite",
    "validate_covariance_matrix",
]
