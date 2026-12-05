# API Contract — RADAR LAB FastAPI Service

Base prefix: `/api/v1`

All request and response payloads are validated via Pydantic v2 schemas in [`backend/app/schemas/simulation.py`](../backend/app/schemas/simulation.py).

## REST Endpoints

### 1. Health Check
- `GET /api/v1/health`
- **Response (`200 OK`)**:
  ```json
  {
    "status": "ok",
    "service": "RADAR LAB — Kalman Trajectory Estimation API",
    "version": "1.0.0",
    "active_sessions": 1,
    "model": "2D Cartesian Constant Velocity Kalman Filter"
  }
  ```

### 2. List Noise Presets
- `GET /api/v1/simulations/presets`
- **Response (`200 OK`)**: Returns `low` ($\sigma = 5.0\text{ m}$), `medium` ($\sigma = 18.0\text{ m}$), and `high` ($\sigma = 40.0\text{ m}$) preset metadata.

### 3. Create Simulation
- `POST /api/v1/simulations`
- **Request Body (`SimulationCreateRequest`)**:
  - `initial_x` (float, `[-10000, 10000]`, default `-350.0`)
  - `initial_y` (float, `[-10000, 10000]`, default `-180.0`)
  - `initial_vx` (float, `[-500, 500]`, default `18.0`)
  - `initial_vy` (float, `[-500, 500]`, default `9.5`)
  - `dt` (float, `[0.05, 10.0]`, default `0.5`)
  - `num_steps` (int, `[5, 1000]`, default `80`)
  - `measurement_noise_x` (float, `[0.1, 250.0]`, default `18.0`)
  - `measurement_noise_y` (float | null, `[0.1, 250.0]`, default `null`)
  - `process_noise_intensity` (float, `[0.0, 50.0]`, default `0.25`)
  - `initial_velocity_std` (float, `[0.5, 200.0]`, default `25.0`)
  - `seed` (int, `[0, 2147483647]`, default `42`)
  - `playback_speed` (float, `[0.25, 10.0]`, default `1.0`)
  - `scenario_mode` (`"constant_velocity"` | `"piecewise_constant_velocity"`)
  - `missing_measurement_rate` (float, `[0.0, 0.75]`, default `0.0`)
- **Response (`201 Created`)**: `SimulationMetadataResponse` containing `run_id`, `status`, `current_step`, `total_steps`, `playback_speed`, `config`, and `metrics`.

### 4. Get Simulation Metadata
- `GET /api/v1/simulations/{run_id}`
- Returns `SimulationMetadataResponse` (`404` if not found).

### 5. Get Full Simulation Results
- `GET /api/v1/simulations/{run_id}/results`
- Returns `SimulationResultsResponse` including `steps` (every frame payload) and `noise_presets`.

### 6. Playback Control
- `POST /api/v1/simulations/{run_id}/start` (optional `{ "playback_speed": float }`)
- `POST /api/v1/simulations/{run_id}/pause`
- `POST /api/v1/simulations/{run_id}/reset`
- `POST /api/v1/simulations/{run_id}/step` (returns the advanced `SimulationFrameSchema`)
- `PATCH /api/v1/simulations/{run_id}/playback` (`{ "playback_speed": float }`)

### 7. Controlled Noise Comparison
- `POST /api/v1/simulations/compare-noise`
- Accepts `SimulationCreateRequest` and returns `NoiseComparisonResponse` comparing `low`, `medium`, and `high` measurement noise over the identical ground-truth path and seed.

### 8. Data Export
- `GET /api/v1/simulations/{run_id}/export/csv` — Downloads step-by-step CSV (`text/csv`).
- `GET /api/v1/simulations/{run_id}/export/json` — Downloads complete JSON (`application/json`).

## WebSocket Streaming

- Endpoint: `WS /api/v1/simulations/{run_id}/stream`
- Sends the current `frame` payload immediately upon connect.
- Streams sequential frames during active `start` playback at interval `max(0.025, dt / playback_speed)` seconds.
- Supports client keepalive `{ "action": "ping" }` → `{ "type": "pong" }`.
- Missing `run_id` sends `{ "type": "error", "detail": "..." }` and closes with WebSocket code `4404`.
