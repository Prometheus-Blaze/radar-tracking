"""Reproducible Cartesian radar measurement generator with Gaussian noise."""

from __future__ import annotations

import math

import numpy as np
from numpy.typing import NDArray


def generate_noisy_measurements(
    truth_states: NDArray[np.float64],
    sigma_x: float,
    sigma_y: float | None = None,
    seed: int = 42,
    missing_probability: float = 0.0,
) -> list[NDArray[np.float64] | None]:
    """Generate simulated noisy 2D Cartesian radar measurements z_k = H x_k + v_k.

    Uses `numpy.random.default_rng(seed)` and standard normal draws scaled by
    (sigma_x, sigma_y) so low/medium/high noise comparisons share identical
    normalized noise realizations for the same seed.
    """
    states = np.asarray(truth_states, dtype=np.float64)
    if states.ndim != 2 or states.shape[1] != 4 or states.shape[0] < 1:
        raise ValueError(f"truth_states must have shape (N, 4) with N >= 1, got {states.shape}.")
    if not math.isfinite(sigma_x) or sigma_x <= 0.0:
        raise ValueError(f"sigma_x must be finite and strictly positive, got {sigma_x}.")
    sy = float(sigma_x) if sigma_y is None else float(sigma_y)
    if not math.isfinite(sy) or sy <= 0.0:
        raise ValueError(f"sigma_y must be finite and strictly positive, got {sy}.")
    if not math.isfinite(missing_probability) or not (0.0 <= missing_probability < 1.0):
        raise ValueError(f"missing_probability must be in [0.0, 1.0), got {missing_probability}.")

    rng = np.random.default_rng(seed)
    num_steps = states.shape[0]
    unit_noise = rng.normal(loc=0.0, scale=1.0, size=(num_steps, 2))
    noise = np.column_stack((unit_noise[:, 0] * float(sigma_x), unit_noise[:, 1] * sy))

    if missing_probability > 0.0:
        drop_draws = np.asarray(rng.random(size=num_steps), dtype=np.float64)
        drop_draws[0] = 1.0  # Keep step 0 valid for clean filter initialization
    else:
        drop_draws = np.ones(num_steps, dtype=np.float64)

    measurements: list[NDArray[np.float64] | None] = []
    for k in range(num_steps):
        if drop_draws[k] < missing_probability:
            measurements.append(None)
        else:
            z_k = states[k, :2] + noise[k]
            measurements.append(np.asarray(z_k, dtype=np.float64))
    return measurements
