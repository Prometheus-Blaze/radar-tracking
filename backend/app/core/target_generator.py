"""Synthetic 2D target trajectory generators for constant-velocity radar tracking."""

from __future__ import annotations

import math
from typing import Literal

import numpy as np
from numpy.typing import NDArray

ScenarioMode = Literal["constant_velocity", "piecewise_constant_velocity"]


def generate_target_trajectory(
    initial_x: float,
    initial_y: float,
    initial_vx: float,
    initial_vy: float,
    dt: float,
    num_steps: int,
    scenario_mode: ScenarioMode = "constant_velocity",
) -> tuple[NDArray[np.float64], NDArray[np.float64]]:
    """Generate ground-truth 2D target states [p_x, p_y, v_x, v_y] over time.

    Parameters
    ----------
    initial_x, initial_y:
        Initial Cartesian coordinates in meters.
    initial_vx, initial_vy:
        Initial velocity components in meters per second.
    dt:
        Sampling interval in seconds (dt > 0).
    num_steps:
        Total number of discrete samples (num_steps >= 2).
    scenario_mode:
        - "constant_velocity": exact linear constant-velocity trajectory.
        - "piecewise_constant_velocity": advanced model-mismatch demonstration where
          velocity undergoes a continuous-position heading maneuver at mid-trajectory.

    Returns
    -------
    times:
        1D array of sample timestamps in seconds, shape (num_steps,).
    truth_states:
        2D array of state vectors [p_x, p_y, v_x, v_y], shape (num_steps, 4).
    """
    if not math.isfinite(dt) or dt <= 0.0:
        raise ValueError(f"dt must be finite and strictly positive, got {dt}.")
    if num_steps < 2:
        raise ValueError(f"num_steps must be at least 2, got {num_steps}.")
    for val, name in [
        (initial_x, "initial_x"),
        (initial_y, "initial_y"),
        (initial_vx, "initial_vx"),
        (initial_vy, "initial_vy"),
    ]:
        if not math.isfinite(val):
            raise ValueError(f"{name} must be finite, got {val}.")

    if scenario_mode not in ("constant_velocity", "piecewise_constant_velocity"):
        raise ValueError(f"Unsupported scenario_mode: {scenario_mode}")

    times = np.arange(num_steps, dtype=np.float64) * dt
    states = np.zeros((num_steps, 4), dtype=np.float64)

    px = float(initial_x)
    py = float(initial_y)
    vx = float(initial_vx)
    vy = float(initial_vy)
    states[0] = [px, py, vx, vy]

    maneuver_step = num_steps // 2
    turn_angle_rad = math.radians(65.0)
    cos_a = math.cos(turn_angle_rad)
    sin_a = math.sin(turn_angle_rad)

    for k in range(1, num_steps):
        px = px + vx * dt
        py = py + vy * dt

        if scenario_mode == "piecewise_constant_velocity" and k == maneuver_step:
            speed = math.hypot(vx, vy)
            if speed < 1e-6:
                vx, vy = 12.0, -8.0
            else:
                # Rotate velocity vector to induce cross-track model mismatch
                vx_new = vx * cos_a - vy * sin_a
                vy_new = vx * sin_a + vy * cos_a
                vx, vy = vx_new, vy_new

        states[k] = [px, py, vx, vy]

    return times, states
