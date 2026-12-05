# RADAR LAB — Backend & Scientific Core

Python scientific computing engine and FastAPI REST + WebSocket server for **Radar Target Tracking and Trajectory Estimation Using Kalman Filtering**.

## Module Layout

- `app/core/state_space.py` — 4D constant-velocity transition matrix $F(\Delta t)$, observation matrix $H$, continuous white acceleration process covariance $Q(q, \Delta t)$, diagonal measurement covariance $R$, and symmetry/PSD validators.
- `app/core/kalman_filter.py` — `ConstantVelocityKalmanFilter` implementing single-pass initialization, Cholesky linear solve (`scipy.linalg.solve(..., assume_a="pos")`) for Kalman gain $K_k$, Joseph stabilized covariance updates, and missing-measurement prediction carry-forward.
- `app/core/target_generator.py` — `constant_velocity` and `piecewise_constant_velocity` ground-truth trajectory generators.
- `app/core/measurement_generator.py` — Reproducible Gaussian Cartesian position noise via `numpy.random.default_rng(seed)` and optional scan dropouts.
- `app/core/metrics.py` — X/Y/2D position RMSE, raw observation RMSE, velocity RMSE, percentage improvement, innovation norms, and 95% confidence ellipse geometry ($\chi^2_{2, 0.95}$).
- `app/core/simulation.py` — End-to-end deterministic simulation runner and controlled 3-level noise comparison.
- `app/api/` & `app/services/` — FastAPI endpoints, Pydantic v2 validation, in-memory `SessionManager`, CSV/JSON exports, and live WebSocket frame streaming.

## Setup & Execution

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

## Standalone Engine Usage (No Web Server Required)

```python
from app.core.simulation import SimulationConfig, run_simulation

result = run_simulation(SimulationConfig(measurement_noise_x=18.0, seed=42))
print(result.metrics.raw_rmse_2d, result.metrics.filtered_rmse_2d)
```

## Verification Commands

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
.\.venv\Scripts\ruff.exe check app tests scripts
.\.venv\Scripts\mypy.exe app
.\.venv\Scripts\python.exe scripts\generate_diagnostics.py
```
