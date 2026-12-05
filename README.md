# RADAR LAB — Radar Target Tracking and Trajectory Estimation Using Kalman Filtering

An end-to-end scientific computing and interactive visualization platform demonstrating **2D Cartesian target tracking** and recursive state estimation via a discrete **Constant Velocity Kalman Filter**.

> **Scope Notice:** This is a simulated Cartesian radar tracking platform built for scientific and academic demonstration. It does not integrate with physical radar hardware or represent an operational surveillance system.

---

## Key Capabilities

1. **Independent Scientific Core (`backend/app/core/`)**
   - 4D constant-velocity state vector $\mathbf{x}_k = [p_x, p_y, v_x, v_y]^T$ with transition matrix $F(\Delta t)$, Cartesian position observation matrix $H$, continuous white acceleration process covariance $Q(q, \Delta t)$, and diagonal measurement covariance $R$.
   - Single-pass initialization on the first valid position observation without double-counting $\mathbf{z}_0$.
   - Cholesky-backed linear system solve (`scipy.linalg.solve(..., assume_a="pos")`) for Kalman gain $K_k$ without explicit matrix inversion.
   - Joseph-stabilized covariance update $P_{k|k} = (I - K_k H) P_{k|k-1} (I - K_k H)^T + K_k R K_k^T$ with explicit symmetry and positive-semidefiniteness validation.
   - Missing radar scan handling (`None` measurements propagate predictions cleanly) and deterministic reproducibility via `numpy.random.default_rng(seed)`.
   - Metrics engine computing X/Y/2D position RMSE, raw measurement RMSE, velocity RMSE, percentage improvement, innovation norms, and 95% chi-squared confidence ellipses ($\chi^2_{2,0.95}$).

2. **FastAPI REST & WebSocket Service (`backend/app/`)**
   - Validated Pydantic v2 schemas for simulation configuration, metadata, results, noise comparisons, and live WebSocket frame payloads.
   - Live playback control (`start`, `pause`, `reset`, `step`, playback speed multiplier) streaming frames over `WS /api/v1/simulations/{run_id}/stream`.
   - Controlled comparison endpoint (`POST /api/v1/simulations/compare-noise`) running Low (`5 m`), Medium (`18 m`), and High (`40 m`) measurement noise over the identical ground-truth path.
   - Downloadable CSV and JSON result exports.

3. **Interactive Visualization Platform (`frontend/`)**
   - **3D Radar Hero** built with Three.js / React Three Fiber & Drei: procedural rotating radar dish, volumetric sweep shader, concentric range rings, simulation-linked trajectories, instanced noisy observations, 95% confidence ellipse, reduced-motion handling, and 2D SVG WebGL fallback.
   - **Simulation Workspace**: parameter controls, interactive 2D Cartesian tactical canvas (actual path, noisy measurements, one-step predictions, Kalman estimate, velocity vector, 95% confidence ellipse), playback toolbar, and live state-vector telemetry.
   - **7 Apache ECharts Diagnostic Plots**: 2D Trajectory, X(t), Y(t), Velocity Estimation, Position Error vs. Time, RMSE Comparison, and Uncertainty Evolution.
   - **Interactive Methodology & Experiment Lab**: visual 8-stage predict–correct loop and side-by-side noise regime analysis.

---

## Repository Structure

```text
radar tracking/
├── backend/
│   ├── app/
│   │   ├── api/            # REST routes & WebSocket endpoint
│   │   ├── core/           # Independent Kalman filter, generators, metrics, simulation
│   │   ├── schemas/        # Pydantic v2 contracts
│   │   └── services/       # Session lifecycle & playback streaming
│   ├── scripts/            # Matplotlib diagnostic generator
│   ├── tests/              # Pytest unit, scientific, API & WebSocket suites
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/     # Hero, 3D radar, simulator, controls, ECharts, sections
│   │   ├── hooks/          # WebSocket reconnection & prefers-reduced-motion hooks
│   │   ├── services/       # Typed REST/WS client
│   │   ├── store/          # Zustand store
│   │   └── styles/         # Aerospace instrumentation design tokens & CSS
│   └── tests/              # Vitest component/WS tests & Playwright E2E tests
└── docs/
    ├── architecture.md
    ├── mathematical_model.md
    ├── api_contract.md
    ├── experiments.md
    ├── decisions.md
    └── figures/            # Matplotlib diagnostic plots
```

---

## Local Setup & Execution

### 1. Backend (FastAPI + Scientific Core)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Health check: `http://127.0.0.1:8000/api/v1/health`

### 2. Frontend (React + Vite)

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` (Vite automatically proxies `/api` HTTP and WebSocket traffic to `http://127.0.0.1:8000`).

---

## Testing & Verification Commands

### Backend

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
.\.venv\Scripts\ruff.exe check app tests scripts
.\.venv\Scripts\mypy.exe app
.\.venv\Scripts\python.exe scripts\generate_diagnostics.py
```

### Frontend

```powershell
cd frontend
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

---

## Documentation Index

- [Architecture Overview](docs/architecture.md)
- [Mathematical Derivation](docs/mathematical_model.md)
- [REST & WebSocket API Contract](docs/api_contract.md)
- [Experimental Findings & Diagnostics](docs/experiments.md)
- [Architectural Decision Records](docs/decisions.md)

---

## Future Extensions

- Polar range-bearing $(r, \theta)$ radar observation model with Extended / Unscented Kalman Filter comparison.
- Interacting Multiple Model (IMM) tracking for sustained maneuvering targets.
- Multi-target data association (GNN / JPDA) with track initiation and termination.
