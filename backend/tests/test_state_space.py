"""Unit tests for state-space matrix constructors and covariance validation."""

from __future__ import annotations

import numpy as np
import pytest

from app.core.state_space import (
    MEASUREMENT_DIM,
    STATE_DIM,
    build_measurement_covariance,
    build_observation_matrix,
    build_process_noise_covariance,
    build_transition_matrix,
    is_symmetric_positive_semidefinite,
    validate_covariance_matrix,
)


def test_matrix_dimensions() -> None:
    dt = 0.5
    f_mat = build_transition_matrix(dt)
    h_mat = build_observation_matrix()
    q_mat = build_process_noise_covariance(dt, q=0.4)
    r_mat = build_measurement_covariance(10.0)

    assert STATE_DIM == 4
    assert MEASUREMENT_DIM == 2
    assert f_mat.shape == (4, 4)
    assert h_mat.shape == (2, 4)
    assert q_mat.shape == (4, 4)
    assert r_mat.shape == (2, 2)


def test_transition_matrix_values() -> None:
    dt = 0.25
    f_mat = build_transition_matrix(dt)
    expected = np.array(
        [
            [1.0, 0.0, 0.25, 0.0],
            [0.0, 1.0, 0.0, 0.25],
            [0.0, 0.0, 1.0, 0.0],
            [0.0, 0.0, 0.0, 1.0],
        ]
    )
    np.testing.assert_allclose(f_mat, expected)

    x = np.array([10.0, -5.0, 20.0, -8.0])
    np.testing.assert_allclose(f_mat @ x, np.array([15.0, -7.0, 20.0, -8.0]))


def test_observation_matrix_values() -> None:
    h_mat = build_observation_matrix()
    expected = np.array(
        [
            [1.0, 0.0, 0.0, 0.0],
            [0.0, 1.0, 0.0, 0.0],
        ]
    )
    np.testing.assert_allclose(h_mat, expected)
    state = np.array([123.4, -56.7, 12.0, -4.5])
    np.testing.assert_allclose(h_mat @ state, np.array([123.4, -56.7]))


def test_process_noise_covariance_construction() -> None:
    dt = 2.0
    q = 0.5
    q_mat = build_process_noise_covariance(dt, q)
    expected = 0.5 * np.array(
        [
            [4.0, 0.0, 4.0, 0.0],
            [0.0, 4.0, 0.0, 4.0],
            [4.0, 0.0, 4.0, 0.0],
            [0.0, 4.0, 0.0, 4.0],
        ]
    )
    np.testing.assert_allclose(q_mat, expected)

    is_sym, is_psd, min_eig = is_symmetric_positive_semidefinite(q_mat)
    assert is_sym
    assert is_psd
    assert min_eig >= -1e-12

    q_zero = build_process_noise_covariance(dt, 0.0)
    np.testing.assert_allclose(q_zero, np.zeros((4, 4)))


def test_measurement_covariance_validation() -> None:
    r_iso = build_measurement_covariance(12.0)
    np.testing.assert_allclose(r_iso, np.diag([144.0, 144.0]))

    r_aniso = build_measurement_covariance(8.0, 15.0)
    np.testing.assert_allclose(r_aniso, np.diag([64.0, 225.0]))

    with pytest.raises(ValueError):
        build_measurement_covariance(0.0)
    with pytest.raises(ValueError):
        build_measurement_covariance(-5.0)
    with pytest.raises(ValueError):
        build_measurement_covariance(5.0, 0.0)
    with pytest.raises(ValueError):
        build_measurement_covariance(float("nan"))

    with pytest.raises(ValueError):
        build_transition_matrix(0.0)
    with pytest.raises(ValueError):
        build_process_noise_covariance(1.0, -0.1)


def test_covariance_matrix_validator() -> None:
    asymmetric = np.array([[1.0, 0.2], [0.0, 1.0]])
    with pytest.raises(ValueError, match="symmetric"):
        validate_covariance_matrix(asymmetric, 2)

    indefinite = np.array([[1.0, 2.0], [2.0, 1.0]])
    with pytest.raises(ValueError, match="positive semidefinite"):
        validate_covariance_matrix(indefinite, 2)

    singular_psd = np.array([[1.0, 0.0], [0.0, 0.0]])
    validate_covariance_matrix(singular_psd, 2, require_positive_definite=False)
    with pytest.raises(ValueError, match="strictly positive definite"):
        validate_covariance_matrix(singular_psd, 2, require_positive_definite=True)
