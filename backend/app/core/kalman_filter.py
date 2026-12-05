"""Constant Velocity Kalman Filter implementation using Joseph stabilized updates."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Sequence

import numpy as np
from numpy.typing import NDArray
from scipy.linalg import solve

from .state_space import (
    MEASUREMENT_DIM,
    STATE_DIM,
    build_measurement_covariance,
    build_observation_matrix,
    build_process_noise_covariance,
    build_transition_matrix,
    validate_covariance_matrix,
)


@dataclass(frozen=True)
class KalmanStepResult:
    """Immutable snapshot of a single Kalman filter cycle."""

    step_index: int
    time: float
    is_initial_step: bool
    has_measurement: bool
    measurement: NDArray[np.float64] | None
    predicted_state: NDArray[np.float64] | None
    predicted_covariance: NDArray[np.float64] | None
    estimated_state: NDArray[np.float64]
    estimated_covariance: NDArray[np.float64]
    innovation: NDArray[np.float64] | None
    innovation_covariance: NDArray[np.float64] | None
    kalman_gain: NDArray[np.float64] | None


def _coerce_vector(
    values: Sequence[float] | NDArray[np.float64],
    expected_dim: int,
    name: str,
) -> NDArray[np.float64]:
    """Convert a 1D vector input to a finite float64 NumPy array of expected length."""
    arr = np.asarray(values, dtype=np.float64)
    if arr.shape != (expected_dim,):
        raise ValueError(f"{name} must have shape ({expected_dim},), got {arr.shape}.")
    if not np.all(np.isfinite(arr)):
        raise ValueError(f"{name} contains non-finite values.")
    return arr.copy()


class ConstantVelocityKalmanFilter:
    """Discrete-time 2D Constant Velocity linear Kalman Filter.

    State vector: x = [p_x, p_y, v_x, v_y]^T
    Observation:  z = [p_x, p_y]^T + v_k,  v_k ~ N(0, R)

    Numerical guarantees:
    - Computes Kalman gain via Cholesky-backed linear system solve
      (`scipy.linalg.solve(..., assume_a="pos")`) without explicit matrix inversion.
    - Updates posterior covariance with Joseph's stabilized formula:
      P = (I - K H) P_pred (I - K H)^T + K R K^T.
    - Symmetrizes covariance matrices and verifies positive semidefiniteness.
    - Initializes on the first valid position measurement without counting it twice.
    """

    def __init__(
        self,
        dt: float,
        process_noise_intensity: float,
        measurement_noise_x: float,
        measurement_noise_y: float | None = None,
        initial_velocity_std: float = 25.0,
        initial_velocity_estimate: tuple[float, float] = (0.0, 0.0),
    ) -> None:
        self.dt = float(dt)
        self.process_noise_intensity = float(process_noise_intensity)
        self.measurement_noise_x = float(measurement_noise_x)
        self.measurement_noise_y = (
            self.measurement_noise_x if measurement_noise_y is None else float(measurement_noise_y)
        )

        if not np.isfinite(initial_velocity_std) or initial_velocity_std <= 0.0:
            raise ValueError(
                "initial_velocity_std must be finite and strictly positive, "
                f"got {initial_velocity_std}."
            )
        self.initial_velocity_std = float(initial_velocity_std)
        self.initial_velocity_estimate = _coerce_vector(
            initial_velocity_estimate, 2, "initial_velocity_estimate"
        )

        self.F: NDArray[np.float64] = build_transition_matrix(self.dt)
        self.H: NDArray[np.float64] = build_observation_matrix()
        self.Q: NDArray[np.float64] = build_process_noise_covariance(
            self.dt, self.process_noise_intensity
        )
        self.R: NDArray[np.float64] = build_measurement_covariance(
            self.measurement_noise_x, self.measurement_noise_y
        )
        self._identity: NDArray[np.float64] = np.eye(STATE_DIM, dtype=np.float64)

        self.state: NDArray[np.float64] | None = None
        self.covariance: NDArray[np.float64] | None = None
        self.is_initialized: bool = False
        self._step_index: int = 0

    def reset(self) -> None:
        """Reset filter state so a new measurement sequence can be processed."""
        self.state = None
        self.covariance = None
        self.is_initialized = False
        self._step_index = 0

    def initialize(
        self,
        measurement: Sequence[float] | NDArray[np.float64],
        initial_velocity_estimate: Sequence[float] | NDArray[np.float64] | None = None,
    ) -> tuple[NDArray[np.float64], NDArray[np.float64]]:
        """Initialize state and covariance from the first valid position measurement.

        Position is initialized directly from the observation z_0. Velocity defaults
        to zero (or `initial_velocity_estimate` if supplied) with diagonal variance
        `initial_velocity_std^2`. The initial measurement is not counted twice.
        """
        z0 = _coerce_vector(measurement, MEASUREMENT_DIM, "initial_measurement")
        v0 = (
            self.initial_velocity_estimate
            if initial_velocity_estimate is None
            else _coerce_vector(initial_velocity_estimate, 2, "initial_velocity_estimate")
        )

        x0 = np.array([z0[0], z0[1], v0[0], v0[1]], dtype=np.float64)
        p0 = np.diag(
            [
                self.R[0, 0],
                self.R[1, 1],
                self.initial_velocity_std**2,
                self.initial_velocity_std**2,
            ]
        ).astype(np.float64)

        validate_covariance_matrix(p0, STATE_DIM, name="initial_covariance")
        self.state = x0
        self.covariance = p0
        self.is_initialized = True
        return x0.copy(), p0.copy()

    def predict(self) -> tuple[NDArray[np.float64], NDArray[np.float64]]:
        """Run one prior state and covariance prediction step without mutating history."""
        if not self.is_initialized or self.state is None or self.covariance is None:
            raise RuntimeError("Kalman filter must be initialized before calling predict().")

        x_pred = self.F @ self.state
        p_pred = self.F @ self.covariance @ self.F.T + self.Q
        p_pred = 0.5 * (p_pred + p_pred.T)
        validate_covariance_matrix(p_pred, STATE_DIM, name="predicted_covariance")
        return x_pred, p_pred

    def compute_innovation(
        self,
        x_pred: NDArray[np.float64],
        p_pred: NDArray[np.float64],
        measurement: Sequence[float] | NDArray[np.float64],
    ) -> tuple[NDArray[np.float64], NDArray[np.float64]]:
        """Compute innovation y_k = z_k - H x_{k|k-1} and innovation covariance S_k."""
        x_p = _coerce_vector(x_pred, STATE_DIM, "x_pred")
        p_p = validate_covariance_matrix(p_pred, STATE_DIM, name="p_pred")
        z = _coerce_vector(measurement, MEASUREMENT_DIM, "measurement")

        y = z - (self.H @ x_p)
        s = self.H @ p_p @ self.H.T + self.R
        s = 0.5 * (s + s.T)
        validate_covariance_matrix(
            s,
            MEASUREMENT_DIM,
            name="innovation_covariance",
            require_positive_definite=True,
        )
        return y, s

    def compute_kalman_gain(
        self,
        p_pred: NDArray[np.float64],
        innovation_covariance: NDArray[np.float64],
    ) -> NDArray[np.float64]:
        """Solve S_k K_k^T = H P_{k|k-1} for K_k using symmetric positive-definite solve."""
        p_p = validate_covariance_matrix(p_pred, STATE_DIM, name="p_pred")
        s = validate_covariance_matrix(
            innovation_covariance,
            MEASUREMENT_DIM,
            name="innovation_covariance",
            require_positive_definite=True,
        )
        rhs = self.H @ p_p  # shape (2, 4); equals (P_pred @ H.T).T since P_pred is symmetric
        gain_t = np.asarray(solve(s, rhs, assume_a="pos"), dtype=np.float64)
        return np.asarray(gain_t.T, dtype=np.float64)

    def correct(
        self,
        x_pred: NDArray[np.float64],
        p_pred: NDArray[np.float64],
        measurement: Sequence[float] | NDArray[np.float64],
    ) -> tuple[
        NDArray[np.float64],
        NDArray[np.float64],
        NDArray[np.float64],
        NDArray[np.float64],
        NDArray[np.float64],
    ]:
        """Apply measurement correction and Joseph-stabilized covariance update."""
        y, s = self.compute_innovation(x_pred, p_pred, measurement)
        k_gain = self.compute_kalman_gain(p_pred, s)

        x_upd = x_pred + k_gain @ y
        i_minus_kh = self._identity - k_gain @ self.H
        p_upd = i_minus_kh @ p_pred @ i_minus_kh.T + k_gain @ self.R @ k_gain.T
        p_upd = 0.5 * (p_upd + p_upd.T)
        validate_covariance_matrix(p_upd, STATE_DIM, name="updated_covariance")
        return x_upd, p_upd, y, s, k_gain

    def step(
        self,
        measurement: Sequence[float] | NDArray[np.float64] | None,
        step_index: int | None = None,
    ) -> KalmanStepResult | None:
        """Advance the filter by one sampling interval dt.

        If not yet initialized:
        - When `measurement` is provided, initializes state without double-counting it.
        - When `measurement` is None, advances the step clock and returns None.

        Once initialized:
        - Runs prediction.
        - If `measurement` is None (radar dropout), carries forward the predicted state
          and covariance without measurement correction.
        - Otherwise performs full innovation, Kalman gain, and Joseph covariance update.
        """
        idx = self._step_index if step_index is None else int(step_index)
        time_sec = idx * self.dt
        self._step_index = idx + 1

        if not self.is_initialized:
            if measurement is None:
                return None
            x0, p0 = self.initialize(measurement)
            z0 = _coerce_vector(measurement, MEASUREMENT_DIM, "measurement")
            return KalmanStepResult(
                step_index=idx,
                time=time_sec,
                is_initial_step=True,
                has_measurement=True,
                measurement=z0,
                predicted_state=None,
                predicted_covariance=None,
                estimated_state=x0,
                estimated_covariance=p0,
                innovation=None,
                innovation_covariance=None,
                kalman_gain=None,
            )

        x_pred, p_pred = self.predict()

        if measurement is None:
            self.state = x_pred
            self.covariance = p_pred
            return KalmanStepResult(
                step_index=idx,
                time=time_sec,
                is_initial_step=False,
                has_measurement=False,
                measurement=None,
                predicted_state=x_pred.copy(),
                predicted_covariance=p_pred.copy(),
                estimated_state=x_pred.copy(),
                estimated_covariance=p_pred.copy(),
                innovation=None,
                innovation_covariance=None,
                kalman_gain=None,
            )

        z = _coerce_vector(measurement, MEASUREMENT_DIM, "measurement")
        x_upd, p_upd, y, s, k_gain = self.correct(x_pred, p_pred, z)
        self.state = x_upd
        self.covariance = p_upd

        return KalmanStepResult(
            step_index=idx,
            time=time_sec,
            is_initial_step=False,
            has_measurement=True,
            measurement=z,
            predicted_state=x_pred,
            predicted_covariance=p_pred,
            estimated_state=x_upd.copy(),
            estimated_covariance=p_upd.copy(),
            innovation=y,
            innovation_covariance=s,
            kalman_gain=k_gain,
        )

    def run_sequence(
        self,
        measurements: Sequence[Sequence[float] | NDArray[np.float64] | None],
    ) -> list[KalmanStepResult]:
        """Process a full sequence of observations from a clean filter state."""
        if len(measurements) == 0:
            raise ValueError("measurements sequence must not be empty.")
        self.reset()
        results: list[KalmanStepResult] = []
        for idx, z in enumerate(measurements):
            res = self.step(z, step_index=idx)
            if res is not None:
                results.append(res)
        if not results:
            raise ValueError("At least one valid (non-None) measurement is required.")
        return results
