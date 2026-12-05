"""State-space matrix constructors and numerical validators for 2D CV Kalman filtering."""

from __future__ import annotations

import math

import numpy as np
from numpy.typing import NDArray

STATE_DIM: int = 4
MEASUREMENT_DIM: int = 2


def _validate_positive_finite(value: float, name: str) -> float:
    """Validate that a scalar parameter is finite and strictly positive."""
    if not isinstance(value, (int, float)) or isinstance(value, bool):
        raise ValueError(f"{name} must be a real number, got {type(value).__name__}.")
    scalar = float(value)
    if not math.isfinite(scalar) or scalar <= 0.0:
        raise ValueError(f"{name} must be finite and strictly positive, got {value}.")
    return scalar


def _validate_non_negative_finite(value: float, name: str) -> float:
    """Validate that a scalar parameter is finite and non-negative."""
    if not isinstance(value, (int, float)) or isinstance(value, bool):
        raise ValueError(f"{name} must be a real number, got {type(value).__name__}.")
    scalar = float(value)
    if not math.isfinite(scalar) or scalar < 0.0:
        raise ValueError(f"{name} must be finite and non-negative, got {value}.")
    return scalar


def build_transition_matrix(dt: float) -> NDArray[np.float64]:
    """Construct the 4x4 discrete constant-velocity state transition matrix F.

    State vector ordering is [p_x, p_y, v_x, v_y]^T with sampling interval dt (seconds).
    """
    dt_val = _validate_positive_finite(dt, "dt")
    return np.array(
        [
            [1.0, 0.0, dt_val, 0.0],
            [0.0, 1.0, 0.0, dt_val],
            [0.0, 0.0, 1.0, 0.0],
            [0.0, 0.0, 0.0, 1.0],
        ],
        dtype=np.float64,
    )


def build_observation_matrix() -> NDArray[np.float64]:
    """Construct the 2x4 Cartesian position observation matrix H.

    Measures [p_x, p_y]^T directly from the 4D state vector [p_x, p_y, v_x, v_y]^T.
    """
    return np.array(
        [
            [1.0, 0.0, 0.0, 0.0],
            [0.0, 1.0, 0.0, 0.0],
        ],
        dtype=np.float64,
    )


def build_process_noise_covariance(dt: float, q: float) -> NDArray[np.float64]:
    """Construct the 4x4 continuous white-noise acceleration process covariance Q.

    Parameters
    ----------
    dt:
        Sampling interval in seconds (dt > 0).
    q:
        Continuous acceleration noise power spectral density in m^2/s^3 (q >= 0).
        Represents uncertainty in the constant-velocity motion assumption.
    """
    dt_val = _validate_positive_finite(dt, "dt")
    q_val = _validate_non_negative_finite(q, "process_noise_intensity")

    dt2 = dt_val * dt_val
    dt3 = (dt2 * dt_val) * 0.5
    dt4 = (dt2 * dt2) * 0.25

    return q_val * np.array(
        [
            [dt4, 0.0, dt3, 0.0],
            [0.0, dt4, 0.0, dt3],
            [dt3, 0.0, dt2, 0.0],
            [0.0, dt3, 0.0, dt2],
        ],
        dtype=np.float64,
    )


def build_measurement_covariance(
    sigma_x: float,
    sigma_y: float | None = None,
) -> NDArray[np.float64]:
    """Construct the 2x2 diagonal measurement noise covariance matrix R.

    Parameters
    ----------
    sigma_x:
        Standard deviation of X-axis position measurements in meters (sigma_x > 0).
    sigma_y:
        Standard deviation of Y-axis position measurements in meters (sigma_y > 0).
        Defaults to sigma_x for isotropic measurement noise R = sigma_x^2 * I_2.
    """
    sx = _validate_positive_finite(sigma_x, "sigma_x")
    sy = sx if sigma_y is None else _validate_positive_finite(sigma_y, "sigma_y")
    return np.array(
        [
            [sx * sx, 0.0],
            [0.0, sy * sy],
        ],
        dtype=np.float64,
    )


def is_symmetric_positive_semidefinite(
    matrix: NDArray[np.float64],
    atol: float = 1e-9,
) -> tuple[bool, bool, float]:
    """Check whether a square matrix is symmetric and positive semidefinite.

    Returns (is_symmetric, is_psd, min_eigenvalue).
    """
    arr = np.asarray(matrix, dtype=np.float64)
    if arr.ndim != 2 or arr.shape[0] != arr.shape[1]:
        raise ValueError(f"Expected a square 2D matrix, got shape {arr.shape}.")
    if not np.all(np.isfinite(arr)):
        return False, False, float("nan")

    is_sym = bool(np.allclose(arr, arr.T, rtol=1e-9, atol=atol))
    sym_part = 0.5 * (arr + arr.T)
    eigenvalues = np.linalg.eigvalsh(sym_part)
    min_eig = float(np.min(eigenvalues))
    is_psd = is_sym and (min_eig >= -atol)
    return is_sym, is_psd, min_eig


def validate_covariance_matrix(
    matrix: NDArray[np.float64],
    expected_dim: int,
    name: str = "covariance",
    require_positive_definite: bool = False,
    atol: float = 1e-9,
) -> NDArray[np.float64]:
    """Validate shape, finiteness, symmetry, and definiteness of a covariance matrix."""
    arr = np.asarray(matrix, dtype=np.float64)
    if arr.shape != (expected_dim, expected_dim):
        raise ValueError(
            f"{name} must have shape ({expected_dim}, {expected_dim}), got {arr.shape}."
        )
    if not np.all(np.isfinite(arr)):
        raise ValueError(f"{name} contains non-finite values.")

    is_sym, is_psd, min_eig = is_symmetric_positive_semidefinite(arr, atol=atol)
    if not is_sym:
        raise ValueError(f"{name} must be symmetric within tolerance {atol}.")
    if require_positive_definite:
        if min_eig <= 0.0:
            raise ValueError(
                f"{name} must be strictly positive definite (min eigenvalue={min_eig:.3e})."
            )
    elif not is_psd:
        raise ValueError(
            f"{name} must be positive semidefinite (min eigenvalue={min_eig:.3e})."
        )
    return arr
