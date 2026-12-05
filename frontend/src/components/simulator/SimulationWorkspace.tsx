import { useSimulationStore } from '../../store/useSimulationStore';
import { ParameterPanel } from '../controls/ParameterPanel';
import { CartesianPlot } from './CartesianPlot';
import { PlaybackToolbar } from './PlaybackToolbar';
import './SimulationWorkspace.css';
import { TelemetryPanel } from './TelemetryPanel';

export function SimulationWorkspace() {
  const unlockSection = useSimulationStore((s) => s.unlockSection);

  return (
    <section
      id="simulator"
      className="section-band section-band--alt"
      aria-labelledby="workspace-heading"
    >
      <div className="container">
        <div className="section-header">
          <span className="section-kicker">Section 01 · Interactive Control Console</span>
          <h2 id="workspace-heading" className="section-title">
            Live Radar Simulation Workspace
          </h2>
          <p className="section-subtitle">
            Adjust sensor noise, turn on radar sound effects, and step through or play back the live
            target path. Every calculation runs on the Python Kalman Filter backend.
          </p>
        </div>

        <div className="guide-note">
          <p className="guide-note__text">
            <span className="guide-note__badge">NOTE:</span>
            Press <strong>Start</strong> or <strong>Step</strong> below the map to watch the target
            move, or click any point on the radar map to jump directly to that moment. Want deeper
            analytics?{' '}
            <button
              type="button"
              className="inline-unlock-link"
              onClick={() =>
                unlockSection('graphs', { scrollToId: 'performance', graphCategory: 'all' })
              }
            >
              Unlock detailed trajectory &amp; error graphs (7 charts)
            </button>{' '}
            or{' '}
            <button
              type="button"
              className="inline-unlock-link"
              onClick={() => unlockSection('experiments', { scrollToId: 'experiments' })}
            >
              Compare Low, Medium &amp; High noise presets
            </button>
            .
          </p>
        </div>

        <div className="workspace-grid">
          <ParameterPanel />

          <div className="panel workspace-center">
            <CartesianPlot />
            <PlaybackToolbar />
          </div>

          <TelemetryPanel />
        </div>
      </div>
    </section>
  );
}
