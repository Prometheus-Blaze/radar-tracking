import { useMemo } from 'react';

import type { SimulationFrame, SimulationMetrics } from '../../types/simulation';
import { EChartBox, type EChartOption } from './EChartBox';

const CHART_BASE_STYLE = {
  backgroundColor: 'transparent',
  textStyle: {
    color: '#9bafc1',
    fontFamily: 'Manrope, sans-serif',
  },
};

const TOOLTIP_STYLE = {
  backgroundColor: 'rgba(7, 17, 31, 0.94)',
  borderColor: '#3b5a75',
  textStyle: { color: '#eff6fc', fontSize: 12, fontFamily: 'JetBrains Mono, monospace' },
};

const GRID_STYLE = {
  left: 56,
  right: 20,
  top: 44,
  bottom: 42,
};

function axisDefaults(name: string) {
  return {
    name,
    nameLocation: 'middle' as const,
    nameGap: 26,
    nameTextStyle: { color: '#9bafc1', fontSize: 11 },
    axisLine: { lineStyle: { color: '#294054' } },
    axisLabel: { color: '#9bafc1', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
    splitLine: { lineStyle: { color: 'rgba(41, 64, 84, 0.45)', type: 'dashed' as const } },
  };
}

interface ChartsProps {
  steps: SimulationFrame[];
  metrics: SimulationMetrics;
}

export function Trajectory2DChart({ steps }: { steps: SimulationFrame[] }) {
  const option = useMemo<EChartOption>(() => {
    const truth = steps.map((s) => [s.truth_state[0], s.truth_state[1], s.time]);
    const est = steps.map((s) => [s.estimated_state[0], s.estimated_state[1], s.time]);
    const meas = steps
      .filter((s) => s.measurement !== null)
      .map((s) => [s.measurement![0], s.measurement![1], s.time]);
    const pred = steps
      .filter((s) => s.predicted_state !== null)
      .map((s) => [s.predicted_state![0], s.predicted_state![1], s.time]);

    return {
      ...CHART_BASE_STYLE,
      tooltip: {
        ...TOOLTIP_STYLE,
        trigger: 'item',
        formatter: (p: { seriesName: string; value: [number, number, number] }) =>
          `${p.seriesName}<br/>t=${p.value[2].toFixed(2)}s<br/>X=${p.value[0].toFixed(2)} m, Y=${p.value[1].toFixed(2)} m`,
      },
      legend: {
        top: 6,
        textStyle: { color: '#9bafc1', fontSize: 11 },
      },
      grid: { ...GRID_STYLE, top: 46 },
      xAxis: { type: 'value', ...axisDefaults('X Position (m)') },
      yAxis: { type: 'value', ...axisDefaults('Y Position (m)'), nameGap: 40 },
      series: [
        {
          name: 'Actual Path',
          type: 'line',
          data: truth,
          showSymbol: false,
          lineStyle: { color: '#57c7ff', width: 2.2 },
          itemStyle: { color: '#57c7ff' },
        },
        {
          name: 'Noisy Obs',
          type: 'scatter',
          data: meas,
          symbol: 'diamond',
          symbolSize: 7,
          itemStyle: { color: '#ffbe5c', opacity: 0.82 },
        },
        {
          name: 'Predicted',
          type: 'line',
          data: pred,
          showSymbol: false,
          lineStyle: { color: '#a78bfa', width: 1.4, type: 'dashed' },
          itemStyle: { color: '#a78bfa' },
        },
        {
          name: 'Kalman Est',
          type: 'line',
          data: est,
          showSymbol: false,
          lineStyle: { color: '#45e6c5', width: 2.5 },
          itemStyle: { color: '#45e6c5' },
        },
      ],
    };
  }, [steps]);

  return (
    <EChartBox
      option={option}
      height={310}
      ariaLabel="2D target trajectory comparing actual path, noisy radar observations, predictions, and Kalman estimates"
    />
  );
}

export function CoordinateTimeChart({
  steps,
  axis,
}: {
  steps: SimulationFrame[];
  axis: 'x' | 'y';
}) {
  const idx = axis === 'x' ? 0 : 1;
  const label = axis === 'x' ? 'X' : 'Y';

  const option = useMemo<EChartOption>(() => {
    const times = steps.map((s) => s.time.toFixed(2));
    const truth = steps.map((s) => Number(s.truth_state[idx].toFixed(3)));
    const est = steps.map((s) => Number(s.estimated_state[idx].toFixed(3)));
    const meas = steps.map((s) =>
      s.measurement === null ? null : Number(s.measurement[idx].toFixed(3)),
    );

    return {
      ...CHART_BASE_STYLE,
      tooltip: { ...TOOLTIP_STYLE, trigger: 'axis' },
      legend: { top: 6, textStyle: { color: '#9bafc1', fontSize: 11 } },
      grid: GRID_STYLE,
      xAxis: { type: 'category', data: times, ...axisDefaults('Time (s)') },
      yAxis: { type: 'value', ...axisDefaults(`${label} Position (m)`), nameGap: 40 },
      series: [
        {
          name: `Actual ${label}`,
          type: 'line',
          data: truth,
          showSymbol: false,
          lineStyle: { color: '#57c7ff', width: 2 },
          itemStyle: { color: '#57c7ff' },
        },
        {
          name: `Measured ${label}`,
          type: 'scatter',
          data: meas,
          symbolSize: 5,
          itemStyle: { color: '#ffbe5c', opacity: 0.78 },
        },
        {
          name: `Estimated ${label}`,
          type: 'line',
          data: est,
          showSymbol: false,
          lineStyle: { color: '#45e6c5', width: 2.3 },
          itemStyle: { color: '#45e6c5' },
        },
      ],
    };
  }, [idx, label, steps]);

  return (
    <EChartBox
      option={option}
      height={285}
      ariaLabel={`${label} position versus time comparing actual, measured, and estimated coordinates`}
    />
  );
}

export function VelocityEstimationChart({ steps }: { steps: SimulationFrame[] }) {
  const option = useMemo<EChartOption>(() => {
    const times = steps.map((s) => s.time.toFixed(2));
    return {
      ...CHART_BASE_STYLE,
      tooltip: { ...TOOLTIP_STYLE, trigger: 'axis' },
      legend: { top: 6, textStyle: { color: '#9bafc1', fontSize: 10.5 } },
      grid: GRID_STYLE,
      xAxis: { type: 'category', data: times, ...axisDefaults('Time (s)') },
      yAxis: { type: 'value', ...axisDefaults('Velocity (m/s)'), nameGap: 40 },
      series: [
        {
          name: 'True Vx',
          type: 'line',
          data: steps.map((s) => Number(s.truth_state[2].toFixed(3))),
          showSymbol: false,
          lineStyle: { color: '#57c7ff', width: 1.8, type: 'dashed' },
          itemStyle: { color: '#57c7ff' },
        },
        {
          name: 'Est Vx',
          type: 'line',
          data: steps.map((s) => Number(s.estimated_state[2].toFixed(3))),
          showSymbol: false,
          lineStyle: { color: '#45e6c5', width: 2.2 },
          itemStyle: { color: '#45e6c5' },
        },
        {
          name: 'True Vy',
          type: 'line',
          data: steps.map((s) => Number(s.truth_state[3].toFixed(3))),
          showSymbol: false,
          lineStyle: { color: '#a78bfa', width: 1.8, type: 'dashed' },
          itemStyle: { color: '#a78bfa' },
        },
        {
          name: 'Est Vy',
          type: 'line',
          data: steps.map((s) => Number(s.estimated_state[3].toFixed(3))),
          showSymbol: false,
          lineStyle: { color: '#ffbe5c', width: 2.2 },
          itemStyle: { color: '#ffbe5c' },
        },
      ],
    };
  }, [steps]);

  return (
    <EChartBox
      option={option}
      height={285}
      ariaLabel="Velocity estimation versus time for Vx and Vy components"
    />
  );
}

export function PositionErrorChart({ steps }: { steps: SimulationFrame[] }) {
  const option = useMemo<EChartOption>(() => {
    const times = steps.map((s) => s.time.toFixed(2));
    return {
      ...CHART_BASE_STYLE,
      tooltip: { ...TOOLTIP_STYLE, trigger: 'axis' },
      legend: { top: 6, textStyle: { color: '#9bafc1', fontSize: 11 } },
      grid: GRID_STYLE,
      xAxis: { type: 'category', data: times, ...axisDefaults('Time (s)') },
      yAxis: { type: 'value', ...axisDefaults('Position Error (m)'), nameGap: 40 },
      series: [
        {
          name: 'Raw Obs Error',
          type: 'line',
          data: steps.map((s) =>
            s.raw_position_error === null ? null : Number(s.raw_position_error.toFixed(3)),
          ),
          showSymbol: false,
          lineStyle: { color: '#ffbe5c', width: 1.5, opacity: 0.8 },
          itemStyle: { color: '#ffbe5c' },
        },
        {
          name: 'Filtered Error',
          type: 'line',
          data: steps.map((s) => Number(s.position_error.toFixed(3))),
          showSymbol: false,
          lineStyle: { color: '#45e6c5', width: 2.3 },
          itemStyle: { color: '#45e6c5' },
        },
      ],
    };
  }, [steps]);

  return (
    <EChartBox
      option={option}
      height={285}
      ariaLabel="Instantaneous 2D position error versus time comparing raw measurements and Kalman estimates"
    />
  );
}

export function RmseComparisonChart({ metrics }: Pick<ChartsProps, 'metrics'>) {
  const option = useMemo<EChartOption>(() => {
    const rawValues = [
      metrics.raw_rmse_x ?? 0,
      metrics.raw_rmse_y ?? 0,
      metrics.raw_rmse_2d ?? 0,
    ].map((v) => Number(v.toFixed(3)));
    const filtValues = [
      metrics.filtered_rmse_x,
      metrics.filtered_rmse_y,
      metrics.filtered_rmse_2d,
    ].map((v) => Number(v.toFixed(3)));

    return {
      ...CHART_BASE_STYLE,
      tooltip: { ...TOOLTIP_STYLE, trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { top: 6, textStyle: { color: '#9bafc1', fontSize: 11 } },
      grid: GRID_STYLE,
      xAxis: {
        type: 'category',
        data: ['X-Axis RMSE', 'Y-Axis RMSE', '2D Combined RMSE'],
        ...axisDefaults('Metric'),
      },
      yAxis: { type: 'value', ...axisDefaults('RMSE (m)'), nameGap: 40 },
      series: [
        {
          name: 'Raw Measurement RMSE',
          type: 'bar',
          data: rawValues,
          barMaxWidth: 34,
          itemStyle: { color: '#ffbe5c', borderRadius: [3, 3, 0, 0] },
        },
        {
          name: 'Kalman Filtered RMSE',
          type: 'bar',
          data: filtValues,
          barMaxWidth: 34,
          itemStyle: { color: '#45e6c5', borderRadius: [3, 3, 0, 0] },
        },
      ],
    };
  }, [metrics]);

  return (
    <EChartBox
      option={option}
      height={285}
      ariaLabel="Bar chart comparing raw measurement RMSE against Kalman filtered RMSE across X, Y, and 2D position"
    />
  );
}

export function UncertaintyEvolutionChart({ steps }: { steps: SimulationFrame[] }) {
  const option = useMemo<EChartOption>(() => {
    const times = steps.map((s) => s.time.toFixed(2));
    return {
      ...CHART_BASE_STYLE,
      tooltip: { ...TOOLTIP_STYLE, trigger: 'axis' },
      legend: { top: 6, textStyle: { color: '#9bafc1', fontSize: 10.5 } },
      grid: GRID_STYLE,
      xAxis: { type: 'category', data: times, ...axisDefaults('Time (s)') },
      yAxis: { type: 'value', ...axisDefaults('Std Dev (m or m/s)'), nameGap: 40 },
      series: [
        {
          name: 'Pos Uncertainty √(Pxx+Pyy) (m)',
          type: 'line',
          data: steps.map((s) => Number(s.position_uncertainty.toFixed(3))),
          showSymbol: false,
          lineStyle: { color: '#45e6c5', width: 2.3 },
          itemStyle: { color: '#45e6c5' },
        },
        {
          name: 'X Std √Pxx (m)',
          type: 'line',
          data: steps.map((s) => Number(Math.sqrt(s.covariance_diagonal[0]).toFixed(3))),
          showSymbol: false,
          lineStyle: { color: '#57c7ff', width: 1.6, type: 'dashed' },
          itemStyle: { color: '#57c7ff' },
        },
        {
          name: 'Vel Uncertainty √(Pvx+Pvy) (m/s)',
          type: 'line',
          data: steps.map((s) =>
            Number(
              Math.sqrt(s.covariance_diagonal[2] + s.covariance_diagonal[3]).toFixed(3),
            ),
          ),
          showSymbol: false,
          lineStyle: { color: '#a78bfa', width: 1.9 },
          itemStyle: { color: '#a78bfa' },
        },
      ],
    };
  }, [steps]);

  return (
    <EChartBox
      option={option}
      height={285}
      ariaLabel="Covariance uncertainty evolution over time for position and velocity standard deviations"
    />
  );
}
