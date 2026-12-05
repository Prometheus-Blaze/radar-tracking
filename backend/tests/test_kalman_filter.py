"""Unit tests for ConstantVelocityKalmanFilter equations and numerical robustness."""

from __future__ import annotations

import numpy as np
import pytest

from app.core.kalman_filter import ConstantVelocityKalmanFilter
from app.core.state_space import is_symmetric_positive_semidefinite


def test_initialization_does_not_double_count_first_measurement() -> None:
    kf = ConstantVelocityKalmanFilter(
        dt=1.0,
        process_noise_intensity=0.1,
        measurement_noise_x=10.0,
        measurement_noise_y=15.0,
        initial_velocity_std=30.0,
    )
    res0 = kf.step([100.0, -50.0])
    assert res0 is not None
    assert res0.is_initial_step is True
    assert res0.predicted_state is None
    assert res0.innovation is None
    assert res0.kalman_gain is None
    np.testing.assert_allclose(res0.estimated_state, np.array([100.0, -50.0, 0.0, 0.0]))
    np.testing.assert_allclose(
        res0.estimated_covariance,
        np.diag([100.0, 225.0, 900.0, 900.0]),
    )


def test_prediction_innovation_kalman_gain_and_joseph_update() -> None:
    dt = 0.5
    q = 0.2
    sigma_x = 12.0
    sigma_y = 8.0
    kf = ConstantVelocityKalmanFilter(
        dt=dt,
        process_noise_intensity=q,
        measurement_noise_x=sigma_x,
        measurement_noise_y=sigma_y,
        initial_velocity_std=20.0,
        initial_velocity_estimate=(10.0, -4.0),
    )

    z0 = np.array([50.0, 30.0])
    step0 = kf.step(z0)
    assert step0 is not None

    x_pred, p_pred = kf.predict()
    expected_x_pred = kf.F @ step0.estimated_state
    expected_p_pred = kf.F @ step0.estimated_covariance @ kf.F.T + kf.Q
    np.testing.assert_allclose(x_pred, expected_x_pred)
    np.testing.assert_allclose(p_pred, expected_p_pred)

    z1 = np.array([58.0, 26.5])
    step1 = kf.step(z1)
    assert step1 is not None
    assert step1.is_initial_step is False
    assert step1.has_measurement is True
    assert step1.predicted_state is not None
    assert step1.predicted_covariance is not None
    assert step1.innovation is not None
    assert step1.innovation_covariance is not None
    assert step1.kalman_gain is not None

    expected_y = z1 - kf.H @ expected_x_pred
    expected_s = kf.H @ expected_p_pred @ kf.H.T + kf.R
    expected_k = expected_p_pred @ kf.H.T @ np.linalg.inv(expected_s)
    expected_x_upd = expected_x_pred + expected_k @ expected_y
    i_kh = np.eye(4) - expected_k @ kf.H
    expected_p_joseph = i_kh @ expected_p_pred @ i_kh.T + expected_k @ kf.R @ expected_k.T

    np.testing.assert_allclose(step1.innovation, expected_y)
    np.testing.assert_allclose(step1.innovation_covariance, expected_s)
    np.testing.assert_allclose(step1.kalman_gain, expected_k, rtol=1e-12, atol=1e-12)
    np.testing.assert_allclose(step1.estimated_state, expected_x_upd, rtol=1e-12, atol=1e-12)
    np.testing.assert_allclose(
        step1.estimated_covariance, expected_p_joseph, rtol=1e-12, atol=1e-12
    )
    # Joseph form agrees with (I - K H) P_pred in exact arithmetic
    np.testing.assert_allclose(
        step1.estimated_covariance,
        i_kh @ expected_p_pred,
        rtol=1e-11,
        atol=1e-11,
    )


def test_covariance_symmetry_and_psd_over_long_run() -> None:
    # Extreme low measurement noise relative to initial velocity uncertainty tests Joseph stability
    kf = ConstantVelocityKalmanFilter(
        dt=0.1,
        process_noise_intensity=1e-4,
        measurement_noise_x=1e-3,
        measurement_noise_y=1e-3,
        initial_velocity_std=100.0,
    )
    measurements = [[i * 2.0, -i * 1.5] for i in range(150)]
    results = kf.run_sequence(measurements)
    assert len(results) == 150

    for res in results:
        assert res.estimated_state.shape == (4,)
        assert res.estimated_covariance.shape == (4, 4)
        is_sym, is_psd, min_eig = is_symmetric_positive_semidefinite(
            res.estimated_covariance, atol=1e-10
        )
        assert is_sym
        assert is_psd
        assert min_eig >= -1e-10


def test_missing_measurements_propagate_prediction_only() -> None:
    kf = ConstantVelocityKalmanFilter(
        dt=1.0,
        process_noise_intensity=0.25,
        measurement_noise_x=10.0,
        initial_velocity_std=5.0,
        initial_velocity_estimate=(10.0, 0.0),
    )

    measurements = [
        [0.0, 0.0],
        None,
        None,
        [30.0, 0.0],
    ]
    results = kf.run_sequence(measurements)
    assert len(results) == 4

    # Step 1 and 2 have no measurement: estimate equals prediction, uncertainty grows
    assert results[1].has_measurement is False
    assert results[1].innovation is None
    assert results[1].kalman_gain is None
    assert results[1].predicted_state is not None
    np.testing.assert_allclose(results[1].estimated_state, results[1].predicted_state)
    assert np.trace(results[1].estimated_covariance) > np.trace(results[0].estimated_covariance)
    assert np.trace(results[2].estimated_covariance) > np.trace(results[1].estimated_covariance)

    # Step 3 incorporates measurement and shrinks position uncertainty
    assert results[3].has_measurement is True
    assert results[3].innovation is not None
    assert results[3].estimated_covariance[0, 0] < results[2].estimated_covariance[0, 0]


def test_leading_missing_measurements_and_invalid_inputs() -> None:
    kf = ConstantVelocityKalmanFilter(
        dt=0.5,
        process_noise_intensity=0.1,
        measurement_noise_x=5.0,
    )
    with pytest.raises(RuntimeError, match="initialized"):
        kf.predict()

    results = kf.run_sequence([None, None, [10.0, 20.0], [15.0, 22.0]])
    assert len(results) == 2
    assert results[0].step_index == 2
    assert results[0].is_initial_step is True
    assert results[1].step_index == 3
    assert results[1].is_initial_step is False

    with pytest.raises(ValueError):
        kf.run_sequence([])
    with pytest.raises(ValueError):
        kf.run_sequence([None, None])
    with pytest.raises(ValueError):
        kf.step([1.0, float("nan")])
