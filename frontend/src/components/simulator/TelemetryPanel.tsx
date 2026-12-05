import { Activity, Download } from 'lucide-react';

import { getExportCsvUrl, getExportJsonUrl } from '../../services/simulationApi';
import { useSimulationStore } from '../../store/useSimulationStore';
import './TelemetryPanel.css';

export function TelemetryPanel() {
  const steps = useSimulationStore((s) => s.steps);
  const currentStep = useSimulationStore((s) => s.currentStep);
  const status = useSimulationStore((s) => s.status);
  const metrics = useSimulationStore((s) => s.metrics);
  const runId = useSimulationStore((s) => s.runId);

  const frame = steps[currentStep] ?? null;
  const est = frame?.estimated_state ?? [0, 0, 0, 0];
  const truth = frame?.truth_state ?? [0, 0, 0, 0];
  const covDiag = frame?.covariance_diagonal ?? [0, 0, 0, 0];
  const innov = frame?.innovation ?? null;

  return (
    <aside className="panel telemetry-panel" aria-label="Live filter telemetry">
      <div className="panel-header">
        <span className="panel-title">
          <Activity size={13} aria-hidden="true" /> Telemetry
        </span>
        <span className={`status-pill status-pill--${status}`}>{status}</span>
      </div>

      <div className="telemetry-panel__body">
        <div className="telemetry-grid">
          <div className="telemetry-cell">
            <span className="telemetry-cell__label">Sim Time</span>
            <span className="telemetry-cell__val mono">
              {frame ? `${frame.time.toFixed(2)} s` : '--'}
            </span>
          </div>
          <div className="telemetry-cell">
            <span className="telemetry-cell__label">Position Uncertainty</span>
            <span className="telemetry-cell__val mono telemetry-val--teal">
              {frame ? `±${frame.position_uncertainty.toFixed(2)} m` : '--'}
            </span>
          </div>
          <div className="telemetry-cell">
            <span className="telemetry-cell__label">Estimated X</span>
            <span className="telemetry-cell__val mono telemetry-val--teal">
              {frame ? `${est[0].toFixed(2)} m` : '--'}
            </span>
          </div>
          <div className="telemetry-cell">
            <span className="telemetry-cell__label">Estimated Y</span>
            <span className="telemetry-cell__val mono telemetry-val--teal">
              {frame ? `${est[1].toFixed(2)} m` : '--'}
            </span>
          </div>
          <div className="telemetry-cell">
            <span className="telemetry-cell__label">Estimated Vx</span>
            <span className="telemetry-cell__val mono">
              {frame ? `${est[2].toFixed(2)} m/s` : '--'}
            </span>
          </div>
          <div className="telemetry-cell">
            <span className="telemetry-cell__label">Estimated Vy</span>
            <span className="telemetry-cell__val mono">
              {frame ? `${est[3].toFixed(2)} m/s` : '--'}
            </span>
          </div>
        </div>

        <div className="telemetry-section">
          <span className="telemetry-section__title mono">Ground Truth vs. Filter Error</span>
          <div className="telemetry-kv mono">
            <span>Truth Position</span>
            <span>{frame ? `(${truth[0].toFixed(1)}, ${truth[1].toFixed(1)}) m` : '--'}</span>
          </div>
          <div className="telemetry-kv mono">
            <span>Instant Pos Error</span>
            <span className="telemetry-val--cyan">
              {frame ? `${frame.position_error.toFixed(2)} m` : '--'}
            </span>
          </div>
          <div className="telemetry-kv mono">
            <span>Running Filt RMSE</span>
            <span className="telemetry-val--teal">
              {frame ? `${frame.position_rmse.toFixed(2)} m` : '--'}
            </span>
          </div>
          <div className="telemetry-kv mono">
            <span>Final Raw → Filt</span>
            <span>
              {metrics?.raw_rmse_2d !== null && metrics?.raw_rmse_2d !== undefined
                ? `${metrics.raw_rmse_2d.toFixed(2)} → ${metrics.filtered_rmse_2d.toFixed(2)} m`
                : '--'}
            </span>
          </div>
        </div>

        <div className="telemetry-section">
          <span className="telemetry-section__title mono">Innovation &amp; Covariance Diag</span>
          <div className="telemetry-kv mono">
            <span>Innovation y_k</span>
            <span className="telemetry-val--amber">
              {frame?.is_initial_step
                ? 'Init Step'
                : !frame?.has_measurement
                  ? 'Scan Missed'
                  : innov
                    ? `[${innov[0].toFixed(1)}, ${innov[1].toFixed(1)}] m`
                    : '--'}
            </span>
          </div>
          <div className="telemetry-kv mono">
            <span>σ_px / σ_py</span>
            <span>
              {frame
                ? `${Math.sqrt(covDiag[0]).toFixed(2)} / ${Math.sqrt(covDiag[1]).toFixed(2)} m`
                : '--'}
            </span>
          </div>
          <div className="telemetry-kv mono">
            <span>σ_vx / σ_vy</span>
            <span>
              {frame
                ? `${Math.sqrt(covDiag[2]).toFixed(2)} / ${Math.sqrt(covDiag[3]).toFixed(2)} m/s`
                : '--'}
            </span>
          </div>
        </div>

        <div className="telemetry-exports">
          <span className="telemetry-section__title mono">Export Verified Results</span>
          <div className="telemetry-export-btns">
            <a
              href={runId ? getExportCsvUrl(runId) : '#'}
              download={runId ? `radar_simulation_${runId}.csv` : undefined}
              className={`btn btn-secondary telemetry-export-btn ${!runId ? 'is-disabled' : ''}`}
              aria-disabled={!runId}
              onClick={(e) => {
                if (!runId) e.preventDefault();
              }}
            >
              <Download size={13} aria-hidden="true" />
              CSV
            </a>
            <a
              href={runId ? getExportJsonUrl(runId) : '#'}
              download={runId ? `radar_simulation_${runId}.json` : undefined}
              className={`btn btn-secondary telemetry-export-btn ${!runId ? 'is-disabled' : ''}`}
              aria-disabled={!runId}
              onClick={(e) => {
                if (!runId) e.preventDefault();
              }}
            >
              <Download size={13} aria-hidden="true" />
              JSON
            </a>
          </div>
        </div>
      </div>
    </aside>
  );
}
