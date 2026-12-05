"""Performance evaluation metrics and 95% confidence ellipse geometry."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Sequence

import numpy as np
from numpy.typing import NDArray
from scipy.stats import chi2

from .kalman_filter import KalmanStepResult

CHI2_95_DF2: float = float(chi2.ppf(0.95, df=2))


@dataclass(frozen=True)
class ConfidenceEllipse:
    """2D 95% Gaussian position confidence ellipse derived from P[0:2, 0:2].

    Note: Represents the filter's estimated uncertainty under Gaussian model assumptions,
    not a deterministic guarantee that the true target lies inside the ellipse.
    """

    cx: float
    cy: float
    semi_major: float
    semi_minor: float
    angle_rad: float
    chi2_scale: float = CHI2_95_DF2


@dataclass(frozen=True)
class StepErrorMetrics:
    """Per-step error and uncertainty telemetry."""

    position_error: float
    raw_position_error: float | None
    velocity_error: float
    running_position_rmse: float
    running_raw_rmse: float | None
    position_uncertainty: float
    innovation_magnitude: float | None
    confidence_ellipse: ConfidenceEllipse


@dataclass(frozen=True)
class SimulationMetrics:
    """Summary tracking accuracy metrics for a complete simulation run."""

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


def compute_confidence_ellipse_95(
    position_covariance: NDArray[np.float64],
    center_x: float,
    center_y: float,
) -> ConfidenceEllipse:
    """Compute 95% confidence ellipse parameters from a 2x2 position covariance."""
    cov = np.asarray(position_covariance, dtype=np.float64)
    if cov.shape != (2, 2):
        raise ValueError(f"position_covariance must have shape (2, 2), got {cov.shape}.")
    sym_cov = 0.5 * (cov + cov.T)
    evals, evecs = np.linalg.eigh(sym_cov)
    order = np.argsort(evals)[::-1]
    evals = evals[order]
    evecs = evecs[:, order]

    semi_major = math.sqrt(CHI2_95_DF2 * max(float(evals[0]), 0.0))
    semi_minor = math.sqrt(CHI2_95_DF2 * max(float(evals[1]), 0.0))
    major_vec = evecs[:, 0]
    if major_vec[0] < 0.0 or (abs(float(major_vec[0])) < 1e-12 and major_vec[1] < 0.0):
        major_vec = -major_vec
    angle_rad = math.atan2(float(major_vec[1]), float(major_vec[0]))
    return ConfidenceEllipse(
        cx=float(center_x),
        cy=float(center_y),
        semi_major=semi_major,
        semi_minor=semi_minor,
        angle_rad=angle_rad,
        chi2_scale=CHI2_95_DF2,
    )


def compute_rmse_arrays(
    truth_positions: NDArray[np.float64],
    estimated_positions: NDArray[np.float64],
) -> tuple[float, float, float]:
    """Compute (rmse_x, rmse_y, rmse_2d) for paired Nx2 position arrays."""
    truth = np.asarray(truth_positions, dtype=np.float64)
    est = np.asarray(estimated_positions, dtype=np.float64)
    if truth.ndim != 2 or truth.shape[1] != 2 or truth.shape[0] == 0:
        raise ValueError(f"truth_positions must be non-empty Nx2, got {truth.shape}.")
    if est.shape != truth.shape:
        raise ValueError(
            f"estimated_positions shape {est.shape} does not match truth {truth.shape}."
        )
    diff = truth - est
    rmse_x = float(np.sqrt(np.mean(diff[:, 0] ** 2)))
    rmse_y = float(np.sqrt(np.mean(diff[:, 1] ** 2)))
    rmse_2d = float(np.sqrt(np.mean(np.sum(diff**2, axis=1))))
    return rmse_x, rmse_y, rmse_2d


def evaluate_simulation_metrics(
    truth_states: NDArray[np.float64],
    filter_results: Sequence[KalmanStepResult],
) -> tuple[list[StepErrorMetrics], SimulationMetrics]:
    """Compute per-step and aggregate accuracy metrics against ground truth."""
    truth = np.asarray(truth_states, dtype=np.float64)
    if truth.ndim != 2 or truth.shape[1] != 4 or truth.shape[0] == 0:
        raise ValueError(f"truth_states must have shape (N, 4) with N >= 1, got {truth.shape}.")
    if len(filter_results) == 0:
        raise ValueError("filter_results must not be empty.")

    n = len(filter_results)
    step_metrics: list[StepErrorMetrics] = []

    filt_pos_sq_x_sum = 0.0
    filt_pos_sq_y_sum = 0.0
    vel_sq_x_sum = 0.0
    vel_sq_y_sum = 0.0

    raw_sq_x_sum = 0.0
    raw_sq_y_sum = 0.0
    raw_count = 0

    innov_mags: list[float] = []
    pos_errors: list[float] = []

    for i, res in enumerate(filter_results):
        idx = res.step_index
        if idx < 0 or idx >= truth.shape[0]:
            raise ValueError(f"Step index {idx} out of bounds for truth length {truth.shape[0]}.")

        tx, ty, tvx, tvy = truth[idx]
        ex, ey, evx, evy = res.estimated_state

        dx_f = float(tx - ex)
        dy_f = float(ty - ey)
        pos_err = math.hypot(dx_f, dy_f)
        pos_errors.append(pos_err)

        filt_pos_sq_x_sum += dx_f * dx_f
        filt_pos_sq_y_sum += dy_f * dy_f

        dvx = float(tvx - evx)
        dvy = float(tvy - evy)
        vel_err = math.hypot(dvx, dvy)
        vel_sq_x_sum += dvx * dvx
        vel_sq_y_sum += dvy * dvy

        count_so_far = i + 1
        running_filt_rmse = math.sqrt((filt_pos_sq_x_sum + filt_pos_sq_y_sum) / count_so_far)

        raw_err: float | None = None
        if res.measurement is not None:
            dx_r = float(tx - res.measurement[0])
            dy_r = float(ty - res.measurement[1])
            raw_err = math.hypot(dx_r, dy_r)
            raw_sq_x_sum += dx_r * dx_r
            raw_sq_y_sum += dy_r * dy_r
            raw_count += 1

        running_raw_rmse = (
            math.sqrt((raw_sq_x_sum + raw_sq_y_sum) / raw_count) if raw_count > 0 else None
        )

        p_pos = res.estimated_covariance[:2, :2]
        pos_uncertainty = math.sqrt(max(float(p_pos[0, 0] + p_pos[1, 1]), 0.0))

        innov_mag: float | None = None
        if res.innovation is not None:
            innov_mag = float(np.linalg.norm(res.innovation))
            innov_mags.append(innov_mag)

        ellipse = compute_confidence_ellipse_95(p_pos, ex, ey)
        step_metrics.append(
            StepErrorMetrics(
                position_error=pos_err,
                raw_position_error=raw_err,
                velocity_error=vel_err,
                running_position_rmse=running_filt_rmse,
                running_raw_rmse=running_raw_rmse,
                position_uncertainty=pos_uncertainty,
                innovation_magnitude=innov_mag,
                confidence_ellipse=ellipse,
            )
        )

    filtered_rmse_x = math.sqrt(filt_pos_sq_x_sum / n)
    filtered_rmse_y = math.sqrt(filt_pos_sq_y_sum / n)
    filtered_rmse_2d = math.sqrt((filt_pos_sq_x_sum + filt_pos_sq_y_sum) / n)

    velocity_rmse_x = math.sqrt(vel_sq_x_sum / n)
    velocity_rmse_y = math.sqrt(vel_sq_y_sum / n)
    velocity_rmse_2d = math.sqrt((vel_sq_x_sum + vel_sq_y_sum) / n)

    if raw_count > 0:
        raw_rmse_x: float | None = math.sqrt(raw_sq_x_sum / raw_count)
        raw_rmse_y: float | None = math.sqrt(raw_sq_y_sum / raw_count)
        raw_2d_val = math.sqrt((raw_sq_x_sum + raw_sq_y_sum) / raw_count)
        raw_rmse_2d: float | None = raw_2d_val
        if raw_2d_val > 0.0:
            improvement_pct: float | None = ((raw_2d_val - filtered_rmse_2d) / raw_2d_val) * 100.0
        else:
            improvement_pct = 0.0
    else:
        raw_rmse_x = None
        raw_rmse_y = None
        raw_rmse_2d = None
        improvement_pct = None

    mean_innov = float(np.mean(innov_mags)) if innov_mags else None

    summary = SimulationMetrics(
        sample_count=n,
        valid_measurement_count=raw_count,
        raw_rmse_x=raw_rmse_x,
        raw_rmse_y=raw_rmse_y,
        raw_rmse_2d=raw_rmse_2d,
        filtered_rmse_x=filtered_rmse_x,
        filtered_rmse_y=filtered_rmse_y,
        filtered_rmse_2d=filtered_rmse_2d,
        velocity_rmse_x=velocity_rmse_x,
        velocity_rmse_y=velocity_rmse_y,
        velocity_rmse_2d=velocity_rmse_2d,
        rmse_improvement_pct=improvement_pct,
        mean_innovation_magnitude=mean_innov,
        final_position_uncertainty=step_metrics[-1].position_uncertainty,
        max_position_error=max(pos_errors),
        final_position_error=pos_errors[-1],
    )
    return step_metrics, summary
