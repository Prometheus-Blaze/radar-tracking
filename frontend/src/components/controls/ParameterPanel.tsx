import { ChevronDown, ChevronUp, RotateCcw, SlidersHorizontal } from 'lucide-react';

import { DEFAULT_SIMULATION_CONFIG, useSimulationStore } from '../../store/useSimulationStore';
import type { ScenarioMode } from '../../types/simulation';
import './ParameterPanel.css';

interface SliderRowProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  hint: string;
  onChange: (value: number) => void;
}

function SliderRow({ id, label, value, min, max, step, unit, hint, onChange }: SliderRowProps) {
  const pct = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
  return (
    <div className="param-field">
      <div className="param-field__top">
        <label htmlFor={id} className="param-field__label" title={hint}>
          {label}
        </label>
        <span className="param-field__val mono">
          {value} {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        className="range-input"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{
          background: `linear-gradient(to right, var(--signal-estimate) 0%, var(--signal-estimate) ${pct}%, var(--bg-elevated) ${pct}%, var(--bg-elevated) 100%)`,
        }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <p className="param-field__hint">{hint}</p>
    </div>
  );
}

export function ParameterPanel() {
  const config = useSimulationStore((s) => s.config);
  const activePreset = useSimulationStore((s) => s.activeNoisePreset);
  const isLoading = useSimulationStore((s) => s.isLoading);
  const advancedParamsOpen = useSimulationStore((s) => s.advancedParamsOpen);
  const updateConfigField = useSimulationStore((s) => s.updateConfigField);
  const selectNoisePreset = useSimulationStore((s) => s.selectNoisePreset);
  const runNewSimulation = useSimulationStore((s) => s.runNewSimulation);
  const setAdvancedParamsOpen = useSimulationStore((s) => s.setAdvancedParamsOpen);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runNewSimulation();
  };

  const handleResetDefaults = () => {
    void runNewSimulation({ ...DEFAULT_SIMULATION_CONFIG });
  };

  return (
    <form className="panel param-panel" onSubmit={handleSubmit} aria-label="Simulation parameters">
      <div className="panel-header">
        <span className="panel-title">
          <SlidersHorizontal size={14} aria-hidden="true" /> Controls
        </span>
        <span className="mono param-panel__tag">SIMULATED UNITS</span>
      </div>

      <div className="param-panel__body">
        <div className="param-group">
          <span className="param-group__title mono">1. Scenario &amp; Sensor Noise</span>

          <div className="param-field">
            <label htmlFor="scenario-mode" className="param-field__label">
              Target Flight Path
            </label>
            <select
              id="scenario-mode"
              className="param-select"
              value={config.scenario_mode}
              onChange={(e) =>
                updateConfigField('scenario_mode', e.target.value as ScenarioMode)
              }
            >
              <option value="constant_velocity">Steady Straight Flight (Primary)</option>
              <option value="piecewise_constant_velocity">
                Sharp Mid-Flight Turn (Model Test)
              </option>
            </select>
            <p className="param-field__hint">
              Steady flight matches the Kalman filter&apos;s baseline assumption; sharp turn tests how
              it adapts to maneuvers.
            </p>
          </div>

          <div className="param-presets" role="group" aria-label="Noise preset scenarios">
            {(
              [
                { key: 'low', label: 'Low', sigma: '5m' },
                { key: 'medium', label: 'Med', sigma: '18m' },
                { key: 'high', label: 'High', sigma: '40m' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                className={`btn param-preset-btn ${
                  activePreset === item.key ? 'param-preset-btn--active' : 'btn-ghost'
                }`}
                onClick={() => void selectNoisePreset(item.key)}
                disabled={isLoading}
              >
                <span>{item.label}</span>
                <span className="mono">{item.sigma}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="param-group">
          <span className="param-group__title mono">2. Filter &amp; Radar Tuning</span>

          <SliderRow
            id="meas-noise"
            label="Sensor Noise (σ_z)"
            value={config.measurement_noise_x}
            min={1}
            max={80}
            step={0.5}
            unit="m"
            hint="How much random scatter each radar ping has around the true target."
            onChange={(val) => {
              updateConfigField('measurement_noise_x', val);
              updateConfigField('measurement_noise_y', null);
            }}
          />

          <SliderRow
            id="proc-noise"
            label="Motion Flexibility (q)"
            value={config.process_noise_intensity}
            min={0}
            max={5}
            step={0.05}
            unit="m²/s³"
            hint="Higher values let the filter react faster to sudden turns; lower values give smoother lines."
            onChange={(val) => updateConfigField('process_noise_intensity', val)}
          />

          <SliderRow
            id="dropout-rate"
            label="Missed Radar Scans"
            value={Math.round(config.missing_measurement_rate * 100)}
            min={0}
            max={40}
            step={5}
            unit="%"
            hint="Simulates dropped pings where the filter must coast using prediction alone."
            onChange={(val) => updateConfigField('missing_measurement_rate', val / 100)}
          />
        </div>

        <div className="param-group">
          <button
            type="button"
            className="inline-unlock-link param-unlock-btn"
            aria-expanded={advancedParamsOpen}
            onClick={() => setAdvancedParamsOpen(!advancedParamsOpen)}
          >
            {advancedParamsOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            <span>
              {advancedParamsOpen
                ? 'Hide advanced position, speed & seed settings'
                : 'Unlock advanced position, speed & seed settings'}
            </span>
          </button>

          {advancedParamsOpen && (
            <div className="param-advanced">
              <div className="param-grid-2">
                <div className="param-num">
                  <label htmlFor="init-x">Initial X (m)</label>
                  <input
                    id="init-x"
                    type="number"
                    step="10"
                    min={-5000}
                    max={5000}
                    value={config.initial_x}
                    onChange={(e) => updateConfigField('initial_x', Number(e.target.value))}
                  />
                </div>
                <div className="param-num">
                  <label htmlFor="init-y">Initial Y (m)</label>
                  <input
                    id="init-y"
                    type="number"
                    step="10"
                    min={-5000}
                    max={5000}
                    value={config.initial_y}
                    onChange={(e) => updateConfigField('initial_y', Number(e.target.value))}
                  />
                </div>
                <div className="param-num">
                  <label htmlFor="init-vx">Velocity Vx (m/s)</label>
                  <input
                    id="init-vx"
                    type="number"
                    step="0.5"
                    min={-250}
                    max={250}
                    value={config.initial_vx}
                    onChange={(e) => updateConfigField('initial_vx', Number(e.target.value))}
                  />
                </div>
                <div className="param-num">
                  <label htmlFor="init-vy">Velocity Vy (m/s)</label>
                  <input
                    id="init-vy"
                    type="number"
                    step="0.5"
                    min={-250}
                    max={250}
                    value={config.initial_vy}
                    onChange={(e) => updateConfigField('initial_vy', Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="param-grid-3">
                <div className="param-num">
                  <label htmlFor="param-dt">Δt (s)</label>
                  <input
                    id="param-dt"
                    type="number"
                    step="0.05"
                    min={0.05}
                    max={5}
                    value={config.dt}
                    onChange={(e) => updateConfigField('dt', Number(e.target.value))}
                  />
                </div>
                <div className="param-num">
                  <label htmlFor="param-steps">Steps N</label>
                  <input
                    id="param-steps"
                    type="number"
                    step="5"
                    min={10}
                    max={500}
                    value={config.num_steps}
                    onChange={(e) =>
                      updateConfigField('num_steps', Math.round(Number(e.target.value)))
                    }
                  />
                </div>
                <div className="param-num">
                  <label htmlFor="param-seed">RNG Seed</label>
                  <input
                    id="param-seed"
                    type="number"
                    step="1"
                    min={0}
                    max={999999}
                    value={config.seed}
                    onChange={(e) => updateConfigField('seed', Math.round(Number(e.target.value)))}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="param-actions">
          <button type="submit" className="btn btn-primary param-submit" disabled={isLoading}>
            {isLoading ? 'Simulating…' : 'Apply & Generate Run'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleResetDefaults}
            disabled={isLoading}
            title="Restore baseline constant-velocity defaults"
          >
            <RotateCcw size={15} aria-hidden="true" />
            Defaults
          </button>
        </div>
      </div>
    </form>
  );
}
