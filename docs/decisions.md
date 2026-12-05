# Architectural & Engineering Decisions

This record captures non-trivial scientific and architectural choices, assumptions, and tradeoffs made during development.

## ADR-001: 2D Cartesian Constant Velocity State-Space Model

- **Decision**: Model the target using a 4D Cartesian state vector $\mathbf{x}_k = [p_x, p_y, v_x, v_y]^T$ with linear position observations $\mathbf{z}_k = [p_x, p_y]^T + \mathbf{v}_k$.
- **Rationale**: Directly satisfies project scope ("Do not silently replace the stated 2D Cartesian model with a polar coordinate radar model or an Extended Kalman Filter"). Enables exact linear Kalman optimality analysis.
- **Tradeoff**: Does not model polar range/bearing coupling $(r, \theta)$ or coordinated turn dynamics; a separate optional `piecewise_constant_velocity` scenario is included specifically to demonstrate linear CV model mismatch during target maneuvers.

## ADR-002: Numerical Stability via `scipy.linalg.solve` & Joseph Form Covariance Update

- **Decision**: Compute Kalman gain via Cholesky-backed linear solve (`scipy.linalg.solve(S, H @ P_pred.T, assume_a="pos")`) and update posterior covariance with Joseph's stabilized form:
  $$P_{k|k} = (I - K_k H) P_{k|k-1} (I - K_k H)^T + K_k R K_k^T$$
  followed by explicit symmetrization $P \leftarrow \frac{1}{2}(P + P^T)$.
- **Rationale**: Avoids explicit matrix inversion $S_k^{-1}$ and preserves symmetry and positive semidefiniteness under finite floating-point precision, especially when measurement noise $R$ is small relative to $P_{k|k-1}$.

## ADR-003: Single-Pass Initialization Without Double-Counting $\mathbf{z}_0$

- **Decision**: Initialize the filter state on the first valid measurement $\mathbf{z}_{k_0}$ as $\hat{\mathbf{x}}_{k_0|k_0} = [z_{x,k_0}, z_{y,k_0}, v_{x,\text{init}}, v_{y,\text{init}}]^T$ with $P_{k_0|k_0} = \operatorname{diag}(\sigma_x^2, \sigma_y^2, \sigma_{v,0}^2, \sigma_{v,0}^2)$, and begin predict-update cycles at step $k_0 + 1$.
- **Rationale**: Prevents counting $\mathbf{z}_{k_0}$ twice (which would falsely halve initial position variance). Default initial velocity estimate is $(0, 0)$ with configurable initial velocity standard deviation $\sigma_{v,0}$ (default $25.0\text{ m/s}$) so the filter smoothly learns target velocity over the first few updates.

## ADR-004: Missing Measurement Handling

- **Decision**: Allow `None` entries in measurement sequences. Before initialization, missing measurements leave the filter uninitialized; after initialization, missing measurements advance only the prediction step ($\hat{\mathbf{x}}_{k|k} = \hat{\mathbf{x}}_{k|k-1}$, $P_{k|k} = P_{k|k-1}$), allowing covariance to grow naturally until the next valid radar return arrives.
- **Rationale**: Realistic simulation of radar scan dropouts and clean satisfaction of missing-measurement validation tests.

## ADR-005: Precompute Complete Simulation on Creation, Stream Playback via WebSocket

- **Decision**: `POST /api/v1/simulations` computes the full deterministic trajectory, filter history, confidence ellipses, and summary metrics in `core/`, storing the session in memory (`SessionManager`). Playback (`start`, `pause`, `reset`, `step`) streams precomputed frames over WebSocket at `dt / playback_speed`.
- **Rationale**: Separates numerical simulation determinism from real-time network jitter, permits immediate full-run analysis/export as well as interactive step-by-step live playback, and avoids unnecessary database infrastructure for ephemeral simulation sessions.

## ADR-006: Backend-Computed 95% Confidence Ellipses

- **Decision**: Compute the 2D position covariance eigenvalues, eigenvectors, semi-axes ($\sqrt{\chi^2_{2, 0.95} \lambda_i}$), and orientation angle on the Python backend per frame.
- **Rationale**: Keeps all linear algebra inside the Python scientific engine rather than duplicating eigensolvers in TypeScript.

## ADR-007: Frontend Stack Compatibility (React 19 + R3F v9 + Motion + ECharts)

- **Decision**: Pair React 19 with `@react-three/fiber` v9, `@react-three/drei` v10+, `motion` (`motion/react`), and tree-shaken `echarts/core`.
- **Rationale**: Verified React 19 reconciler compatibility for R3F v9; keeps 3D rendering decoupled via refs and `useFrame` deltas, and respects `prefers-reduced-motion` globally via `<MotionConfig reducedMotion="user">` and CSS media queries.
