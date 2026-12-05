# System Architecture — Radar Target Tracking & Trajectory Estimation

## 1. Architectural Overview

**RADAR LAB** is a decoupled scientific computing and interactive visualization platform for 2D Cartesian radar target tracking using a discrete-time **Constant Velocity Kalman Filter**.

The system strictly separates scientific computation from transport and presentation:

```text
Target Generator ─▶ Measurement Generator ─▶ Kalman Filter ─▶ Metrics Engine
                                                                     │
                                                                     ▼
React / Three.js / ECharts Frontend ◀── REST & WebSocket ── FastAPI Service
```

### Core Invariants

1. **Python is the single scientific source of truth.** All state estimation, covariance updates, confidence ellipse eigendecomposition, and RMSE metrics are executed in NumPy/SciPy on the backend. The frontend never recomputes filter outputs locally.
2. **Engine independence.** `backend/app/core/` has zero dependencies on FastAPI, Pydantic HTTP schemas, WebSockets, or frontend tooling. It can be imported and executed standalone in scripts, notebooks, and unit tests.
3. **Deterministic reproducibility.** Every synthetic simulation run uses `numpy.random.default_rng(seed)` so identical configurations produce identical trajectories, noisy measurements, filter estimates, and metrics.
4. **Scientific vs. visual time decoupling.** Simulation steps are sampled at fixed physical interval $\Delta t$ (seconds), while browser playback advances at configurable speed multipliers over WebSocket frames and interpolates visual sweep motion using frame deltas.

## 2. Repository Structure

```text
radar tracking/
├── backend/
│   ├── app/
│   │   ├── main.py                     # FastAPI app factory, CORS, lifespan
│   │   ├── config.py                   # Bounds, defaults, preset scenarios
│   │   ├── api/
│   │   │   ├── routes/
│   │   │   │   ├── health.py           # GET /api/v1/health
│   │   │   │   └── simulations.py      # Simulation CRUD, playback, export, experiments
│   │   │   └── websocket.py            # WS /api/v1/simulations/{run_id}/stream
│   │   ├── core/
│   │   │   ├── state_space.py          # F, H, Q, R matrix constructors & validation
│   │   │   ├── kalman_filter.py        # ConstantVelocityKalmanFilter (predict, update, Joseph)
│   │   │   ├── target_generator.py     # Constant velocity & piecewise CV truth trajectories
│   │   │   ├── measurement_generator.py# Reproducible Gaussian position noise & dropouts
│   │   │   ├── metrics.py              # RMSE, velocity error, innovation norms, 95% ellipse
│   │   │   └── simulation.py           # End-to-end SimulationRunner & preset comparison
│   │   ├── schemas/
│   │   │   └── simulation.py           # Pydantic v2 request/response/frame contracts
│   │   └── services/
│   │       └── session_manager.py      # In-memory simulation session store & playback loops
│   ├── scripts/
│   │   └── generate_diagnostics.py     # Matplotlib scientific verification figures
│   ├── tests/                          # Pytest unit, scientific, API & WebSocket suites
│   ├── requirements.txt
│   └── README.md
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/                 # Navbar, Footer, SectionShell
│   │   │   ├── hero/                   # HeroSection, HeroTelemetryOverlay
│   │   │   ├── radar3d/                # Lazy-loaded R3F RadarCanvas, RadarRig, TargetLayer
│   │   │   ├── simulator/              # SimulationWorkspace, CartesianPlot, TelemetryPanel, PlaybackBar
│   │   │   ├── controls/               # ParameterPanel, SliderField, ScenarioSelector
│   │   │   ├── charts/                 # ECharts wrapper & 7 scientific diagnostic charts
│   │   │   └── sections/               # Methodology, Performance, Experiments, Architecture
│   │   ├── hooks/                      # WebSocket playback hook, reduced motion hook
│   │   ├── services/                   # Typed REST client & WebSocket transport
│   │   ├── store/                      # Zustand simulation store
│   │   ├── types/                      # TypeScript API/simulation contracts
│   │   └── styles/                     # Design tokens & global instrumentation CSS
│   ├── tests/                          # Vitest component tests + Playwright E2E tests
│   └── package.json
├── docs/
│   ├── architecture.md
│   ├── mathematical_model.md
│   ├── api_contract.md
│   ├── experiments.md
│   └── decisions.md
└── README.md
```

## 3. Data Flow & Lifecycle

1. **Configuration & Creation (`POST /api/v1/simulations`)**:
   - Validates simulation parameters via Pydantic (`dt`, `num_steps`, initial state, $\sigma_x, \sigma_y$, $q$, `seed`, `scenario_mode`).
   - Runs `SimulationRunner` synchronously in `core/` (fast for $N \le 1000$ steps, sub-millisecond).
   - Stores immutable simulation frames and summary metrics inside `SessionManager` keyed by `run_id`.
2. **Playback Control & Live Streaming (`WS /api/v1/simulations/{run_id}/stream`)**:
   - Session maintains playback state (`idle | running | paused | completed`), current `cursor` index, and `playback_speed`.
   - `start`, `pause`, `reset`, and `step` REST endpoints mutate playback state and broadcast the resulting frame(s) to connected WebSocket clients cleanly.
   - When `running`, an asyncio task streams frames at intervals governed by `dt / playback_speed` (clamped safely for responsive UI rendering).
3. **Inspection & Export**:
   - Full results (`GET /api/v1/simulations/{run_id}/results`) remain accessible after creation or completion for ECharts rendering, CSV export, and JSON export.
   - Noise comparison (`POST /api/v1/simulations/compare-noise`) executes low, medium, and high measurement noise scenarios over the **exact same ground truth trajectory** for controlled scientific comparison.

## 4. Phase Implementation Checklist

- [x] **Phase 0**: Workspace inspection, toolchain verification, architecture & decision records
- [x] **Phase 1**: Constant Velocity state-space & Kalman Filter core + unit tests
- [x] **Phase 2**: Target/measurement generators, deterministic seeds, metrics, Matplotlib diagnostic plots
- [x] **Phase 3**: FastAPI REST + WebSocket API + session manager + API/WS tests
- [x] **Phase 4**: Frontend React + TypeScript + Vite foundation & design token system
- [x] **Phase 5**: Interactive Three.js / React Three Fiber 3D radar hero + WebGL fallback
- [x] **Phase 6**: Live Simulation Workspace (controls, Cartesian display, telemetry, playback)
- [x] **Phase 7**: Scientific Analysis (7 ECharts plots, noise experiment lab, methodology, export)
- [x] **Phase 8**: Visual, responsive, reduced-motion, and accessibility refinement
- [x] **Phase 9**: Full backend + frontend + Playwright E2E + production build verification
- [x] **Phase 10**: Complete documentation & diagnostic evidence handover
