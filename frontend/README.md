# RADAR LAB — Frontend Visualization & Instrumentation Console

React 19, TypeScript, Vite, Three.js (React Three Fiber & Drei), Motion for React, Apache ECharts, and Zustand frontend for **RADAR LAB**.

## Architecture

- `src/types/simulation.ts` — Typed mirrors of FastAPI REST & WebSocket frame contracts.
- `src/services/simulationApi.ts` — REST client and WebSocket URL builder (proxied via Vite `/api` to `127.0.0.1:8000`).
- `src/store/useSimulationStore.ts` — Zustand state container synchronizing parameter updates, playback commands, and WebSocket frame updates.
- `src/components/radar3d/` — Lazy-loaded Three.js radar pedestal, rotating parabolic dish, volumetric sweep shader, simulation-linked trajectories, instanced noisy observations, 95% confidence ellipse, and 2D SVG WebGL fallback.
- `src/components/simulator/` — Interactive Cartesian trajectory canvas, playback toolbar, and live telemetry readout.
- `src/components/charts/` — Tree-shaken Apache ECharts plots for trajectory, X(t), Y(t), velocity, error vs. time, RMSE comparison, and uncertainty evolution.
- `src/components/sections/` — Interactive 8-stage Kalman methodology diagram, KPI & chart dashboard, controlled noise experiment lab, and architecture overview.

## Setup & Execution

```powershell
cd frontend
npm install
npm run dev
```

## Verification Commands

```powershell
cd frontend
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```
