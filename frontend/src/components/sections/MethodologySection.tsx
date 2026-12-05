import { ArrowRight, BookOpen, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import { useState } from 'react';

import { useSimulationStore } from '../../store/useSimulationStore';
import './MethodologySection.css';

interface MethodStage {
  id: string;
  phase: 'model' | 'predict' | 'update';
  stepNum: string;
  title: string;
  equation: string;
  dims: string;
  explanation: string;
}

const STAGES: MethodStage[] = [
  {
    id: 'motion',
    phase: 'model',
    stepNum: '01',
    title: 'Target Motion Model',
    equation: 'x_k = [p_x, p_y, v_x, v_y]^T',
    dims: 'x_k ∈ ℝ⁴',
    explanation:
      'Tracks both position (meters) and hidden velocity (m/s) in 2D space. Starts from the very first radar ping z₀ with zero initial velocity and configurable uncertainty σ_v0—never counting z₀ twice.',
  },
  {
    id: 'transition',
    phase: 'model',
    stepNum: '02',
    title: 'State Transition & Process Noise',
    equation: 'F(Δt) = [[I₂, Δt·I₂], [0, I₂]],   Q = q · G(Δt)',
    dims: 'F ∈ ℝ⁴ˣ⁴, Q ∈ ℝ⁴ˣ⁴',
    explanation:
      'Advances position forward by speed × time step (v·Δt). Process flexibility q (m²/s³) represents unmodeled turns or gusts independently from radar sensor jitter.',
  },
  {
    id: 'measurement',
    phase: 'model',
    stepNum: '03',
    title: 'Radar Measurement Model',
    equation: 'z_k = H x_k + v_k,   v_k ~ N(0, R)',
    dims: 'H ∈ ℝ²ˣ⁴, R = diag(σ_x², σ_y²)',
    explanation:
      'The radar only observes noisy [p_x, p_y] position coordinates directly—velocity must be inferred across consecutive scans. R captures sensor jitter independently of motion noise Q.',
  },
  {
    id: 'prediction',
    phase: 'predict',
    stepNum: '04',
    title: 'Prior Prediction',
    equation: 'x̂_{k|k-1} = F x̂_{k-1|k-1},   P_{k|k-1} = F P_{k-1|k-1} F^T + Q',
    dims: 'x̂ ∈ ℝ⁴, P ∈ ℝ⁴ˣ⁴',
    explanation:
      'Forecasts where the target should be next and widens the uncertainty zone before looking at the new radar ping. If a scan is missed, this forecast smoothly coasts the track forward.',
  },
  {
    id: 'innovation',
    phase: 'update',
    stepNum: '05',
    title: 'Innovation & Covariance',
    equation: 'y_k = z_k − H x̂_{k|k-1},   S_k = H P_{k|k-1} H^T + R',
    dims: 'y_k ∈ ℝ², S_k ∈ ℝ²ˣ²',
    explanation:
      'Calculates the difference between where the radar ping landed and where the filter predicted it would be, alongside combined prediction + sensor uncertainty S_k.',
  },
  {
    id: 'gain',
    phase: 'update',
    stepNum: '06',
    title: 'Kalman Gain (Cholesky Solve)',
    equation: 'S_k K_k^T = H P_{k|k-1}  ⇒  K_k = P_{k|k-1} H^T S_k⁻¹',
    dims: 'K_k ∈ ℝ⁴ˣ²',
    explanation:
      'Solved via SciPy Cholesky-backed linear system solve (`scipy.linalg.solve(..., assume_a="pos")`) without explicit matrix inversion. Decides how much to trust the new ping vs. physics prediction.',
  },
  {
    id: 'correction',
    phase: 'update',
    stepNum: '07',
    title: 'Measurement Correction',
    equation: 'x̂_{k|k} = x̂_{k|k-1} + K_k y_k',
    dims: 'x̂_{k|k} ∈ ℝ⁴',
    explanation:
      'Updates both position and velocity estimates simultaneously by blending the innovation y_k weighted through Kalman gain K_k.',
  },
  {
    id: 'joseph',
    phase: 'update',
    stepNum: '08',
    title: 'Joseph Covariance Update',
    equation: 'P_{k|k} = (I − K_k H) P_{k|k-1} (I − K_k H)^T + K_k R K_k^T',
    dims: 'P_{k|k} ∈ ℝ⁴ˣ⁴ (SPD)',
    explanation:
      'Joseph-stabilized update guarantees numerical symmetry and positive semidefiniteness. The 2×2 position block defines the 95% confidence zone via χ²₂,₀.₉₅ ≈ 5.9915.',
  },
];

export function MethodologySection() {
  const [selectedId, setSelectedId] = useState<string>('prediction');
  const isUnlocked = useSimulationStore((s) => s.unlockedSections.methodology);
  const unlockSection = useSimulationStore((s) => s.unlockSection);
  const selected = STAGES.find((s) => s.id === selectedId) ?? STAGES[0];

  return (
    <section
      id="methodology"
      className="section-band"
      aria-labelledby="methodology-heading"
    >
      <div className="container">
        <div className="section-header">
          <span className="section-kicker">Section 03 · Step-by-Step Math &amp; Logic</span>
          <h2 id="methodology-heading" className="section-title">
            How the Kalman Filter Works
          </h2>
          <p className="section-subtitle">
            At every radar scan, the filter runs a two-beat loop: <strong>Predict</strong> where the
            target should go using physics, then <strong>Correct</strong> that guess using the noisy
            radar ping.
          </p>
        </div>

        <div className="guide-note">
          <p className="guide-note__text">
            <span className="guide-note__badge">NOTE:</span>
            You don&apos;t need to memorize linear algebra to explore the radar! Use the button below
            to unlock the interactive 8-stage walkthrough whenever you want to inspect the exact
            equations running inside Python.{' '}
            <button
              type="button"
              className="inline-unlock-link"
              onClick={() =>
                isUnlocked
                  ? useSimulationStore.setState((s) => ({
                      unlockedSections: { ...s.unlockedSections, methodology: false },
                    }))
                  : unlockSection('methodology')
              }
            >
              {isUnlocked ? (
                <>
                  <ChevronUp size={14} aria-hidden="true" />
                  Hide 8-Stage Walkthrough
                </>
              ) : (
                <>
                  <BookOpen size={14} aria-hidden="true" />
                  Unlock 8-Stage Mathematical Walkthrough
                </>
              )}
            </button>
          </p>
        </div>

        {isUnlocked ? (
          <div className="method-cycle">
            <div className="method-stages" role="tablist" aria-label="Kalman filter stages">
              {STAGES.map((stage) => (
                <button
                  key={stage.id}
                  type="button"
                  role="tab"
                  aria-selected={stage.id === selected.id}
                  className={`panel method-stage-btn ${
                    stage.id === selected.id ? 'method-stage-btn--active' : ''
                  }`}
                  onClick={() => setSelectedId(stage.id)}
                >
                  <span className="method-stage-btn__top mono">
                    <span>{stage.stepNum}</span>
                    <span className={`method-badge method-badge--${stage.phase}`}>
                      {stage.phase}
                    </span>
                  </span>
                  <span className="method-stage-btn__title">{stage.title}</span>
                </button>
              ))}
            </div>

            <div className="panel method-detail" role="tabpanel" aria-label={selected.title}>
              <div className="panel-header">
                <span className="panel-title">
                  Stage {selected.stepNum} · {selected.title}
                </span>
                <span className="mono method-detail__dims">{selected.dims}</span>
              </div>

              <div className="method-detail__body">
                <div className="method-equation mono">{selected.equation}</div>
                <p className="method-detail__desc">{selected.explanation}</p>

                <div className="method-loop-visual" aria-label="Predict-correct cycle summary">
                  <div className="method-loop-node">
                    <span className="mono">INIT (k = 0)</span>
                    <strong>z₀ → x̂₀|₀</strong>
                  </div>
                  <ArrowRight size={16} aria-hidden="true" className="method-loop-arrow" />
                  <div className="method-loop-node method-loop-node--predict">
                    <span className="mono">PREDICT</span>
                    <strong>F x̂, F P Fᵀ + Q</strong>
                  </div>
                  <ArrowRight size={16} aria-hidden="true" className="method-loop-arrow" />
                  <div className="method-loop-node method-loop-node--update">
                    <span className="mono">CORRECT</span>
                    <strong>K_k y_k &amp; Joseph P</strong>
                  </div>
                  <RefreshCw size={15} aria-hidden="true" className="method-loop-arrow" />
                </div>

                <div className="method-notes">
                  <div className="method-note">
                    <h3 className="mono">Process Flexibility (q) vs. Sensor Noise (σ_z)</h3>
                    <p>
                      Process noise <code>q</code> (m²/s³) governs how tightly the target obeys a
                      straight line. Sensor noise <code>σ_z</code> (m) reflects radar jitter. Higher{' '}
                      <code>R</code> smooths aggressively; higher <code>q</code> tracks sharp turns
                      faster.
                    </p>
                  </div>
                  <div className="method-note">
                    <h3 className="mono">95% Confidence Zone Meaning</h3>
                    <p>
                      Semi-axes equal <code>√(χ²₂,₀.₉₅ · λᵢ)</code> from eigenvalues of{' '}
                      <code>P[0:2, 0:2]</code>. This visualizes the filter&apos;s estimated
                      Gaussian uncertainty—not a hard guarantee bounding the true target.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="panel perf-locked-box">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => unlockSection('methodology')}
            >
              <ChevronDown size={17} aria-hidden="true" />
              Unlock 8-Stage Kalman Filter Guide
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
