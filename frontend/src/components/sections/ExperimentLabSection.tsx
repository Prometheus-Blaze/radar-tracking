import { ChevronDown, ChevronUp, FlaskConical, PlayCircle } from 'lucide-react';
import { useMemo, useState } from 'react';

import { useSimulationStore } from '../../store/useSimulationStore';
import { EChartBox, type EChartOption } from '../charts/EChartBox';
import './ExperimentLabSection.css';

const REGIME_ORDER = ['low', 'medium', 'high'] as const;

export function ExperimentLabSection() {
  const comparison = useSimulationStore((s) => s.comparison);
  const isComparing = useSimulationStore((s) => s.isComparing);
  const selectNoisePreset = useSimulationStore((s) => s.selectNoisePreset);
  const isUnlocked = useSimulationStore((s) => s.unlockedSections.experiments);
  const unlockSection = useSimulationStore((s) => s.unlockSection);
  const [selectedRegime, setSelectedRegime] = useState<'low' | 'medium' | 'high'>('medium');

  const chartOption = useMemo<EChartOption>(() => {
    if (!comparison) return {};
    const times = comparison.scenarios.medium.steps.map((s) => s.time.toFixed(2));
    const colors = { low: '#38f2c7', medium: '#5cc8ff', high: '#ff7382' };

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(6, 16, 28, 0.94)',
        borderColor: '#3d668c',
        textStyle: { color: '#f2f7fd', fontSize: 12, fontFamily: 'JetBrains Mono, monospace' },
      },
      legend: { top: 6, textStyle: { color: '#adc2d6', fontSize: 12 } },
      grid: { left: 58, right: 20, top: 46, bottom: 44 },
      xAxis: {
        type: 'category',
        data: times,
        name: 'Time (s)',
        nameLocation: 'middle',
        nameGap: 28,
        axisLine: { lineStyle: { color: '#284561' } },
        axisLabel: { color: '#adc2d6', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
      },
      yAxis: {
        type: 'value',
        name: 'Cumulative Filtered RMSE (m)',
        nameLocation: 'middle',
        nameGap: 42,
        axisLine: { lineStyle: { color: '#284561' } },
        axisLabel: { color: '#adc2d6', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
        splitLine: { lineStyle: { color: 'rgba(40, 69, 97, 0.45)', type: 'dashed' } },
      },
      series: REGIME_ORDER.map((key) => {
        const entry = comparison.scenarios[key];
        return {
          name: `${entry.preset.label} (σ=${entry.preset.sigma}m)`,
          type: 'line',
          showSymbol: false,
          data: entry.steps.map((s) => Number(s.position_rmse.toFixed(3))),
          lineStyle: { color: colors[key], width: key === selectedRegime ? 3.2 : 1.8 },
          itemStyle: { color: colors[key] },
        };
      }),
    };
  }, [comparison, selectedRegime]);

  const activeEntry = comparison?.scenarios[selectedRegime] ?? null;

  return (
    <section
      id="experiments"
      className="section-band section-band--alt"
      aria-labelledby="experiments-heading"
    >
      <div className="container">
        <div className="section-header">
          <span className="section-kicker">Section 04 · Side-by-Side Noise Lab</span>
          <h2 id="experiments-heading" className="section-title">
            Measurement Noise Experiment Laboratory
          </h2>
          <p className="section-subtitle">
            Tests Low (5 m), Medium (18 m), and High (40 m) radar noise over the{' '}
            <strong>exact same target path</strong> so you can fairly compare how noise affects raw
            scatter vs. Kalman accuracy.
          </p>
        </div>

        <div className="guide-note">
          <p className="guide-note__text">
            <span className="guide-note__badge">NOTE:</span>
            Higher sensor noise spreads out raw radar pings, yet the Kalman filter automatically lowers
            its gain to trust motion physics more.{' '}
            <button
              type="button"
              className="inline-unlock-link"
              onClick={() =>
                isUnlocked
                  ? useSimulationStore.setState((s) => ({
                      unlockedSections: { ...s.unlockedSections, experiments: false },
                    }))
                  : unlockSection('experiments')
              }
            >
              {isUnlocked ? (
                <>
                  <ChevronUp size={14} aria-hidden="true" />
                  Hide Noise Experiment Cards
                </>
              ) : (
                <>
                  <FlaskConical size={14} aria-hidden="true" />
                  Unlock Noise Comparison Lab
                </>
              )}
            </button>
          </p>
        </div>

        {isUnlocked ? (
          comparison ? (
            <div className="exp-layout">
              <div className="exp-cards">
                {REGIME_ORDER.map((key) => {
                  const entry = comparison.scenarios[key];
                  const isSelected = key === selectedRegime;
                  return (
                    <div
                      key={key}
                      className={`panel exp-card ${isSelected ? 'exp-card--active' : ''}`}
                    >
                      <div className="exp-card__top">
                        <div>
                          <span className="mono exp-card__sigma">
                            σ_z = {entry.preset.sigma.toFixed(1)} m
                          </span>
                          <h3 className="exp-card__title">{entry.preset.label}</h3>
                        </div>
                        <button
                          type="button"
                          className={`btn mono exp-card__inspect ${
                            isSelected ? 'btn-primary' : 'btn-ghost'
                          }`}
                          onClick={() => setSelectedRegime(key)}
                        >
                          {isSelected ? 'Inspecting' : 'Inspect'}
                        </button>
                      </div>

                      <p className="exp-card__desc">{entry.preset.description}</p>

                      <dl className="exp-card__metrics mono">
                        <div>
                          <dt>Raw Radar Error</dt>
                          <dd>{entry.metrics.raw_rmse_2d?.toFixed(2) ?? '--'} m</dd>
                        </div>
                        <div>
                          <dt>Filtered Error</dt>
                          <dd className="exp-val--teal">
                            {entry.metrics.filtered_rmse_2d.toFixed(2)} m
                          </dd>
                        </div>
                        <div>
                          <dt>Improvement</dt>
                          <dd>{entry.metrics.rmse_improvement_pct?.toFixed(1) ?? '--'}%</dd>
                        </div>
                        <div>
                          <dt>Speed Error</dt>
                          <dd>{entry.metrics.velocity_rmse_2d.toFixed(2)} m/s</dd>
                        </div>
                      </dl>

                      <button
                        type="button"
                        className="btn btn-secondary exp-card__load"
                        onClick={() => {
                          void selectNoisePreset(key);
                          document
                            .getElementById('simulator')
                            ?.scrollIntoView({ behavior: 'smooth' });
                        }}
                      >
                        <PlayCircle size={15} aria-hidden="true" />
                        Load {key.toUpperCase()} Into Live Radar
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="panel exp-chart-panel">
                <div className="panel-header">
                  <span className="panel-title">
                    <FlaskConical size={14} aria-hidden="true" /> Cumulative Error Across Noise
                    Regimes
                  </span>
                  <span className="mono exp-chart-note">
                    {activeEntry
                      ? `Focus: σ=${activeEntry.preset.sigma}m · Avg Innovation ${
                          activeEntry.metrics.mean_innovation_magnitude?.toFixed(2) ?? '--'
                        } m · Final Uncertainty ±${activeEntry.metrics.final_position_uncertainty.toFixed(
                          2,
                        )} m`
                      : ''}
                  </span>
                </div>
                <div className="exp-chart-body">
                  <EChartBox
                    option={chartOption}
                    height={320}
                    ariaLabel="Comparison of cumulative filtered RMSE over time for low, medium, and high measurement noise scenarios"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="panel exp-loading" role="status">
              {isComparing
                ? 'Running controlled low / medium / high measurement noise comparison on backend…'
                : 'Comparison results will appear once a simulation run is created.'}
            </div>
          )
        ) : (
          <div className="panel perf-locked-box">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => unlockSection('experiments')}
            >
              <ChevronDown size={17} aria-hidden="true" />
              Unlock Low / Medium / High Noise Lab
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
