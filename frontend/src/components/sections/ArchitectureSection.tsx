import { ArrowRight, ChevronDown, ChevronUp, Layers, Server, ShieldCheck } from 'lucide-react';

import { useSimulationStore } from '../../store/useSimulationStore';
import './ArchitectureSection.css';

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Target Simulation',
    module: 'target_generator.py',
    detail: 'Constant velocity & piecewise CV ground-truth state trajectories [px, py, vx, vy].',
  },
  {
    step: '02',
    title: 'Measurement Generation',
    module: 'measurement_generator.py',
    detail: 'Deterministic Gaussian sensor noise via numpy.random.default_rng(seed) & dropouts.',
  },
  {
    step: '03',
    title: 'State Estimation',
    module: 'kalman_filter.py',
    detail: 'SciPy Cholesky linear solve for K_k and Joseph-stabilized covariance updates.',
  },
  {
    step: '04',
    title: 'Error Evaluation',
    module: 'metrics.py',
    detail: 'Position/velocity RMSE, innovation magnitudes, and 95% χ² confidence ellipses.',
  },
  {
    step: '05',
    title: 'API & Streaming',
    module: 'FastAPI + WebSocket',
    detail: 'Pydantic-validated REST endpoints, CSV/JSON export, and live playback streaming.',
  },
  {
    step: '06',
    title: '3D & 2D Visualization',
    module: 'React · Three.js · ECharts',
    detail: 'Synchronized 3D radar environment, tactical scope, and 7 interactive scientific plots.',
  },
];

export function ArchitectureSection() {
  const isUnlocked = useSimulationStore((s) => s.unlockedSections.architecture);
  const unlockSection = useSimulationStore((s) => s.unlockSection);

  return (
    <section
      id="architecture"
      className="section-band"
      aria-labelledby="architecture-heading"
    >
      <div className="container">
        <div className="section-header">
          <span className="section-kicker">Section 05 · Engineering Architecture &amp; Scope</span>
          <h2 id="architecture-heading" className="section-title">
            How the Platform Is Built
          </h2>
          <p className="section-subtitle">
            Python handles all physics, filtering, and RMSE calculations. The browser streams and
            visualizes real backend frames without fabricating or recalculating results locally.
          </p>
        </div>

        <div className="guide-note">
          <p className="guide-note__text">
            <span className="guide-note__badge">NOTE:</span>
            Inspect the six-stage pipeline from target physics to 3D visualization whenever needed:{' '}
            <button
              type="button"
              className="inline-unlock-link"
              onClick={() =>
                isUnlocked
                  ? useSimulationStore.setState((s) => ({
                      unlockedSections: { ...s.unlockedSections, architecture: false },
                    }))
                  : unlockSection('architecture')
              }
            >
              {isUnlocked ? (
                <>
                  <ChevronUp size={14} aria-hidden="true" />
                  Hide System Architecture
                </>
              ) : (
                <>
                  <Server size={14} aria-hidden="true" />
                  Unlock System Architecture &amp; Tech Stack
                </>
              )}
            </button>
          </p>
        </div>

        {isUnlocked ? (
          <>
            <div className="arch-pipeline">
              {PIPELINE_STEPS.map((node, index) => (
                <div key={node.step} className="arch-pipeline__item">
                  <article className="panel arch-node">
                    <span className="arch-node__num mono">STAGE {node.step}</span>
                    <h3 className="arch-node__title">{node.title}</h3>
                    <code className="arch-node__mod mono">{node.module}</code>
                    <p className="arch-node__desc">{node.detail}</p>
                  </article>
                  {index < PIPELINE_STEPS.length - 1 && (
                    <ArrowRight size={16} className="arch-arrow" aria-hidden="true" />
                  )}
                </div>
              ))}
            </div>

            <div className="arch-cards">
              <div className="panel arch-info">
                <div className="arch-info__head">
                  <Server size={17} aria-hidden="true" />
                  <h3>Backend &amp; Scientific Core</h3>
                </div>
                <p>
                  Python 3.13, NumPy, SciPy (<code>scipy.linalg.solve</code>,{' '}
                  <code>scipy.stats.chi2</code>), Matplotlib diagnostic verification, FastAPI,
                  Pydantic v2, WebSockets, and Pytest.
                </p>
              </div>

              <div className="panel arch-info">
                <div className="arch-info__head">
                  <Layers size={17} aria-hidden="true" />
                  <h3>Frontend &amp; Visualization</h3>
                </div>
                <p>
                  React 19, TypeScript, Vite, Three.js with React Three Fiber &amp; Drei, Motion for
                  React (<code>reducedMotion=&quot;user&quot;</code>), Apache ECharts, Web Audio API,
                  and Zustand.
                </p>
              </div>

              <div className="panel arch-info">
                <div className="arch-info__head">
                  <ShieldCheck size={17} aria-hidden="true" />
                  <h3>Scientific Scope &amp; Limitations</h3>
                </div>
                <p>
                  Models a simulated 2D Cartesian linear constant-velocity radar problem for academic
                  demonstration. It does not claim physical radar hardware integration, polar
                  range-bearing EKF dynamics, or multi-target data association.
                </p>
              </div>
            </div>
          </>
        ) : (
          <div className="panel perf-locked-box">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => unlockSection('architecture')}
            >
              <ChevronDown size={17} aria-hidden="true" />
              Unlock System Architecture &amp; Data Flow
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
