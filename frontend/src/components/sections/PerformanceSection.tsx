import { ChevronDown, ChevronUp, LineChart } from 'lucide-react';

import { type GraphCategory, useSimulationStore } from '../../store/useSimulationStore';
import {
  CoordinateTimeChart,
  PositionErrorChart,
  RmseComparisonChart,
  Trajectory2DChart,
  UncertaintyEvolutionChart,
  VelocityEstimationChart,
} from '../charts/TrackingCharts';
import './PerformanceSection.css';

const GRAPH_TABS: Array<{ key: GraphCategory; label: string }> = [
  { key: 'all', label: 'All 7 Diagnostic Graphs' },
  { key: 'trajectory', label: 'Path & Position (1–3)' },
  { key: 'kinematics', label: 'Velocity & Error (4–5)' },
  { key: 'uncertainty', label: 'RMSE & Uncertainty (6–7)' },
];

export function PerformanceSection() {
  const steps = useSimulationStore((s) => s.steps);
  const metrics = useSimulationStore((s) => s.metrics);
  const currentStep = useSimulationStore((s) => s.currentStep);
  const isUnlocked = useSimulationStore((s) => s.unlockedSections.graphs);
  const activeCat = useSimulationStore((s) => s.activeGraphCategory);
  const unlockSection = useSimulationStore((s) => s.unlockSection);
  const setActiveGraphCategory = useSimulationStore((s) => s.setActiveGraphCategory);

  const activeFrame = steps[currentStep] ?? null;

  const showTrajectory = activeCat === 'all' || activeCat === 'trajectory';
  const showKinematics = activeCat === 'all' || activeCat === 'kinematics';
  const showUncertainty = activeCat === 'all' || activeCat === 'uncertainty';

  return (
    <section
      id="performance"
      className="section-band section-band--alt"
      aria-labelledby="performance-heading"
    >
      <div className="container">
        <div className="section-header">
          <span className="section-kicker">Section 02 · Accuracy &amp; Diagnostic Graphs</span>
          <h2 id="performance-heading" className="section-title">
            Tracking Performance &amp; Visual Graphs
          </h2>
          <p className="section-subtitle">
            Every score and chart below comes straight from your active simulation run—showing how
            much closer the Kalman filter gets to the real path compared to noisy radar pings.
          </p>
        </div>

        <div className="perf-kpis">
          <div className="panel perf-kpi">
            <span className="perf-kpi__label">Noisy Radar Error (Raw)</span>
            <strong className="perf-kpi__val mono perf-val--amber">
              {metrics?.raw_rmse_2d !== null && metrics?.raw_rmse_2d !== undefined
                ? `${metrics.raw_rmse_2d.toFixed(2)} m`
                : '--'}
            </strong>
          </div>
          <div className="panel perf-kpi">
            <span className="perf-kpi__label">Kalman Filtered Error</span>
            <strong className="perf-kpi__val mono perf-val--teal">
              {metrics ? `${metrics.filtered_rmse_2d.toFixed(2)} m` : '--'}
            </strong>
          </div>
          <div className="panel perf-kpi">
            <span className="perf-kpi__label">Accuracy Improvement</span>
            <strong className="perf-kpi__val mono perf-val--cyan">
              {metrics?.rmse_improvement_pct !== null &&
              metrics?.rmse_improvement_pct !== undefined
                ? `${metrics.rmse_improvement_pct.toFixed(1)}%`
                : '--'}
            </strong>
          </div>
          <div className="panel perf-kpi">
            <span className="perf-kpi__label">X / Y Axis Error</span>
            <strong className="perf-kpi__val mono">
              {metrics
                ? `${metrics.filtered_rmse_x.toFixed(2)} / ${metrics.filtered_rmse_y.toFixed(2)} m`
                : '--'}
            </strong>
          </div>
          <div className="panel perf-kpi">
            <span className="perf-kpi__label">Speed Estimate Error</span>
            <strong className="perf-kpi__val mono">
              {metrics ? `${metrics.velocity_rmse_2d.toFixed(2)} m/s` : '--'}
            </strong>
          </div>
          <div className="panel perf-kpi">
            <span className="perf-kpi__label">Avg Ping Jump | Confidence</span>
            <strong className="perf-kpi__val mono">
              {metrics && metrics.mean_innovation_magnitude !== null
                ? `${metrics.mean_innovation_magnitude.toFixed(1)} m | ±${
                    activeFrame
                      ? activeFrame.position_uncertainty.toFixed(1)
                      : metrics.final_position_uncertainty.toFixed(1)
                  } m`
                : '--'}
            </strong>
          </div>
        </div>

        <div className="guide-note">
          <p className="guide-note__text">
            <span className="guide-note__badge">NOTE:</span>
            Lower RMSE (Root Mean Square Error) means closer tracking to the target&apos;s actual path.
            Click a highlighted subcategory below to unlock its interactive graphs inside this page:{' '}
            <button
              type="button"
              className="inline-unlock-link"
              onClick={() => unlockSection('graphs', { graphCategory: 'all' })}
            >
              <LineChart size={14} aria-hidden="true" />
              Unlock All 7 Diagnostic Graphs
            </button>{' '}
            ·{' '}
            <button
              type="button"
              className="inline-unlock-link"
              onClick={() => unlockSection('graphs', { graphCategory: 'trajectory' })}
            >
              Path &amp; Position (1–3)
            </button>{' '}
            ·{' '}
            <button
              type="button"
              className="inline-unlock-link"
              onClick={() => unlockSection('graphs', { graphCategory: 'kinematics' })}
            >
              Velocity &amp; Error (4–5)
            </button>{' '}
            ·{' '}
            <button
              type="button"
              className="inline-unlock-link"
              onClick={() => unlockSection('graphs', { graphCategory: 'uncertainty' })}
            >
              RMSE &amp; Uncertainty (6–7)
            </button>
          </p>
        </div>

        {isUnlocked && (
          <>
            <div className="perf-subbar" role="tablist" aria-label="Diagnostic graph subcategories">
              <div className="perf-subbar__tabs">
                {GRAPH_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={activeCat === tab.key}
                    className={`btn mono perf-subbar__btn ${
                      activeCat === tab.key ? 'btn-primary' : 'btn-secondary'
                    }`}
                    onClick={() => setActiveGraphCategory(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-ghost mono perf-subbar__collapse"
                onClick={() =>
                  useSimulationStore.setState((s) => ({
                    unlockedSections: { ...s.unlockedSections, graphs: false },
                  }))
                }
              >
                <ChevronUp size={15} aria-hidden="true" />
                Collapse Graphs
              </button>
            </div>

            {metrics && steps.length > 0 ? (
              <div className="perf-charts-grid">
                {showTrajectory && (
                  <>
                    <article className="panel perf-chart-card perf-chart-card--wide">
                      <div className="panel-header">
                        <h3 className="panel-title">Chart 1 · 2D Target Trajectory</h3>
                        <span className="mono perf-chart-unit">Units: meters (m)</span>
                      </div>
                      <div className="perf-chart-body">
                        <Trajectory2DChart steps={steps} />
                      </div>
                    </article>

                    <article className="panel perf-chart-card">
                      <div className="panel-header">
                        <h3 className="panel-title">Chart 2 · X Position vs. Time</h3>
                        <span className="mono perf-chart-unit">p_x (m) vs. t (s)</span>
                      </div>
                      <div className="perf-chart-body">
                        <CoordinateTimeChart steps={steps} axis="x" />
                      </div>
                    </article>

                    <article className="panel perf-chart-card">
                      <div className="panel-header">
                        <h3 className="panel-title">Chart 3 · Y Position vs. Time</h3>
                        <span className="mono perf-chart-unit">p_y (m) vs. t (s)</span>
                      </div>
                      <div className="perf-chart-body">
                        <CoordinateTimeChart steps={steps} axis="y" />
                      </div>
                    </article>
                  </>
                )}

                {showKinematics && (
                  <>
                    <article className="panel perf-chart-card">
                      <div className="panel-header">
                        <h3 className="panel-title">Chart 4 · Velocity Estimation</h3>
                        <span className="mono perf-chart-unit">v_x, v_y (m/s)</span>
                      </div>
                      <div className="perf-chart-body">
                        <VelocityEstimationChart steps={steps} />
                      </div>
                    </article>

                    <article className="panel perf-chart-card">
                      <div className="panel-header">
                        <h3 className="panel-title">Chart 5 · Position Error vs. Time</h3>
                        <span className="mono perf-chart-unit">Euclidean Error (m)</span>
                      </div>
                      <div className="perf-chart-body">
                        <PositionErrorChart steps={steps} />
                      </div>
                    </article>
                  </>
                )}

                {showUncertainty && (
                  <>
                    <article className="panel perf-chart-card">
                      <div className="panel-header">
                        <h3 className="panel-title">Chart 6 · RMSE Comparison</h3>
                        <span className="mono perf-chart-unit">Raw vs. Filtered (m)</span>
                      </div>
                      <div className="perf-chart-body">
                        <RmseComparisonChart metrics={metrics} />
                      </div>
                    </article>

                    <article className="panel perf-chart-card">
                      <div className="panel-header">
                        <h3 className="panel-title">Chart 7 · Uncertainty Evolution</h3>
                        <span className="mono perf-chart-unit">√Cov Diagonal</span>
                      </div>
                      <div className="perf-chart-body">
                        <UncertaintyEvolutionChart steps={steps} />
                      </div>
                    </article>
                  </>
                )}
              </div>
            ) : (
              <div className="panel perf-empty" role="status">
                Run a simulation in the workspace above to inspect trajectory and RMSE plots.
              </div>
            )}
          </>
        )}

        {!isUnlocked && (
          <div className="panel perf-locked-box">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => unlockSection('graphs', { graphCategory: 'all' })}
            >
              <ChevronDown size={17} aria-hidden="true" />
              Unlock All 7 Diagnostic Graphs
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
