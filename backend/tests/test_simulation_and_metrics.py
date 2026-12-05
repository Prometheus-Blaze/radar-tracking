"""Tests for synthetic trajectory generation, deterministic noise, metrics, and scenarios."""

from __future__ import annotations

import math

import numpy as np
import pytest

from app.core.metrics import (
    CHI2_95_DF2,
    compute_confidence_ellipse_95,
    compute_rmse_arrays,
)
from app.core.simulation import (
    SimulationConfig,
    run_noise_comparison,
    run_simulation,
)
from app.core.target_generator import generate_target_trajectory


def test_reproducibility_with_fixed_seed() -> None:
    cfg = SimulationConfig(seed=1337, measurement_noise_x=15.0, num_steps=60)
    run_a = run_simulation(cfg)
    run_b = run_simulation(cfg)

    assert run_a.metrics == run_b.metrics
    for step_a, step_b in zip(run_a.steps, run_b.steps):
        np.testing.assert_array_equal(step_a.truth_state, step_b.truth_state)
        assert step_a.measurement is not None and step_b.measurement is not None
        np.testing.assert_array_equal(step_a.measurement, step_b.measurement)
        np.testing.assert_array_equal(step_a.estimated_state, step_b.estimated_state)
        np.testing.assert_array_equal(step_a.covariance_diagonal, step_b.covariance_diagonal)

    run_other_seed = run_simulation(
        SimulationConfig(seed=99, measurement_noise_x=15.0, num_steps=60)
    )
    # Same truth, different noisy measurements
    np.testing.assert_array_equal(run_a.steps[10].truth_state, run_other_seed.steps[10].truth_state)
    assert not np.allclose(run_a.steps[10].measurement, run_other_seed.steps[10].measurement)


def test_rmse_calculation_and_zero_error_handling() -> None:
    truth = np.array([[0.0, 0.0], [3.0, 4.0]])
    est = np.array([[0.0, 0.0], [0.0, 0.0]])
    rx, ry, r2d = compute_rmse_arrays(truth, est)
    assert math.isclose(rx, math.sqrt(9.0 / 2.0))
    assert math.isclose(ry, math.sqrt(16.0 / 2.0))
    assert math.isclose(r2d, math.sqrt(25.0 / 2.0))

    rx0, ry0, r2d0 = compute_rmse_arrays(truth, truth)
    assert rx0 == 0.0
    assert ry0 == 0.0
    assert r2d0 == 0.0

    with pytest.raises(ValueError):
        compute_rmse_arrays(np.empty((0, 2)), np.empty((0, 2)))


def test_confidence_ellipse_95_geometry() -> None:
    # Rotated 2x2 covariance: eigenvalues 16 and 4 at 30 degrees
    theta = math.radians(30.0)
    rot = np.array(
        [
            [math.cos(theta), -math.sin(theta)],
            [math.sin(theta), math.cos(theta)],
        ]
    )
    cov = rot @ np.diag([16.0, 4.0]) @ rot.T
    ellipse = compute_confidence_ellipse_95(cov, center_x=10.0, center_y=-5.0)

    assert ellipse.cx == 10.0
    assert ellipse.cy == -5.0
    assert math.isclose(ellipse.semi_major, math.sqrt(CHI2_95_DF2 * 16.0), rel_tol=1e-9)
    assert math.isclose(ellipse.semi_minor, math.sqrt(CHI2_95_DF2 * 4.0), rel_tol=1e-9)
    assert math.isclose(ellipse.angle_rad, theta, rel_tol=1e-9)


def test_baseline_filter_improves_over_raw_measurements() -> None:
    cfg = SimulationConfig()  # Baseline defaults
    result = run_simulation(cfg)

    assert result.metrics.raw_rmse_2d is not None
    assert result.metrics.rmse_improvement_pct is not None
    assert result.metrics.filtered_rmse_2d < result.metrics.raw_rmse_2d
    assert result.metrics.rmse_improvement_pct > 25.0
    assert result.metrics.velocity_rmse_2d < 5.0
    # Final estimated velocity should be close to truth (18.0, 9.5)
    final_est = result.steps[-1].estimated_state
    assert abs(final_est[2] - cfg.initial_vx) < 2.5
    assert abs(final_est[3] - cfg.initial_vy) < 2.5


def test_noise_comparison_preserves_truth_and_scales_errors() -> None:
    base = SimulationConfig(seed=42, num_steps=80)
    comparison = run_noise_comparison(base)
    assert set(comparison.keys()) == {"low", "medium", "high"}

    low = comparison["low"]
    med = comparison["medium"]
    high = comparison["high"]

    for s_low, s_med, s_high in zip(low.steps, med.steps, high.steps):
        np.testing.assert_array_equal(s_low.truth_state, s_med.truth_state)
        np.testing.assert_array_equal(s_med.truth_state, s_high.truth_state)

    assert low.metrics.raw_rmse_2d is not None
    assert med.metrics.raw_rmse_2d is not None
    assert high.metrics.raw_rmse_2d is not None
    assert low.metrics.raw_rmse_2d < med.metrics.raw_rmse_2d < high.metrics.raw_rmse_2d
    assert (
        low.metrics.filtered_rmse_2d < med.metrics.filtered_rmse_2d < high.metrics.filtered_rmse_2d
    )


def test_piecewise_constant_velocity_model_mismatch() -> None:
    times, states = generate_target_trajectory(
        initial_x=-200.0,
        initial_y=-100.0,
        initial_vx=16.0,
        initial_vy=4.0,
        dt=0.5,
        num_steps=80,
        scenario_mode="piecewise_constant_velocity",
    )
    assert times.shape == (80,)
    assert states.shape == (80, 4)
    # Position stays continuous across maneuver step 40
    mid = 40
    expected_pos_mid = states[mid - 1, :2] + states[mid - 1, 2:] * 0.5
    np.testing.assert_allclose(states[mid, :2], expected_pos_mid)
    # Velocity shifts at maneuver step
    assert not np.allclose(states[mid - 1, 2:], states[mid, 2:])

    # Higher process noise adapts faster post-maneuver than overly rigid low q
    rigid_res = run_simulation(
        SimulationConfig(
            scenario_mode="piecewise_constant_velocity",
            process_noise_intensity=0.001,
            measurement_noise_x=12.0,
            seed=42,
        )
    )
    adaptive_res = run_simulation(
        SimulationConfig(
            scenario_mode="piecewise_constant_velocity",
            process_noise_intensity=2.5,
            measurement_noise_x=12.0,
            seed=42,
        )
    )
    assert adaptive_res.metrics.filtered_rmse_2d < rigid_res.metrics.filtered_rmse_2d


def test_missing_measurements_in_simulation_metrics() -> None:
    cfg = SimulationConfig(seed=7, missing_measurement_rate=0.25, num_steps=60)
    result = run_simulation(cfg)
    assert result.metrics.sample_count == 60
    assert result.metrics.valid_measurement_count < 60
    assert result.metrics.raw_rmse_2d is not None
    assert math.isfinite(result.metrics.filtered_rmse_2d)
