import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';

import { useSimulationStore } from '../../store/useSimulationStore';
import './PlaybackToolbar.css';

const SPEED_OPTIONS = [0.5, 1, 2, 4];

export function PlaybackToolbar() {
  const status = useSimulationStore((s) => s.status);
  const currentStep = useSimulationStore((s) => s.currentStep);
  const totalSteps = useSimulationStore((s) => s.totalSteps);
  const steps = useSimulationStore((s) => s.steps);
  const config = useSimulationStore((s) => s.config);
  const isLoading = useSimulationStore((s) => s.isLoading);
  const start = useSimulationStore((s) => s.start);
  const pause = useSimulationStore((s) => s.pause);
  const reset = useSimulationStore((s) => s.reset);
  const step = useSimulationStore((s) => s.step);
  const changePlaybackSpeed = useSimulationStore((s) => s.changePlaybackSpeed);

  const activeFrame = steps[currentStep];
  const progressPct =
    totalSteps > 1 ? Math.round((currentStep / (totalSteps - 1)) * 100) : 0;

  const isRunning = status === 'running';
  const startLabel =
    status === 'paused' ? 'Resume' : status === 'completed' ? 'Replay' : 'Start';

  return (
    <div className="playback-bar" role="region" aria-label="Simulation playback controls">
      <div className="playback-bar__buttons">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void start()}
          disabled={isLoading || totalSteps === 0 || isRunning}
        >
          <Play size={14} aria-hidden="true" />
          {startLabel}
        </button>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void pause()}
          disabled={!isRunning}
        >
          <Pause size={14} aria-hidden="true" />
          Pause
        </button>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void step()}
          disabled={isLoading || totalSteps === 0 || currentStep >= totalSteps - 1}
          title="Advance by one discrete sampling interval Δt"
        >
          <SkipForward size={14} aria-hidden="true" />
          Step
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => void reset()}
          disabled={isLoading || totalSteps === 0 || (currentStep === 0 && status === 'idle')}
        >
          <RotateCcw size={14} aria-hidden="true" />
          Reset
        </button>
      </div>

      <div className="playback-bar__progress">
        <div className="playback-bar__meta mono">
          <span>
            STEP {totalSteps > 0 ? currentStep + 1 : 0} / {totalSteps}
          </span>
          <span>t = {activeFrame ? activeFrame.time.toFixed(2) : '0.00'} s</span>
          <span>{progressPct}%</span>
        </div>
        <div
          className="playback-bar__track"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Simulation progress"
        >
          <div className="playback-bar__fill" style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      <div className="playback-bar__speed" role="group" aria-label="Playback speed">
        <span className="mono playback-bar__speed-label">Speed</span>
        {SPEED_OPTIONS.map((spd) => (
          <button
            key={spd}
            type="button"
            className={`btn mono playback-bar__speed-btn ${
              Math.abs(config.playback_speed - spd) < 0.05
                ? 'playback-bar__speed-btn--active'
                : 'btn-ghost'
            }`}
            onClick={() => void changePlaybackSpeed(spd)}
          >
            {spd}x
          </button>
        ))}
      </div>
    </div>
  );
}
