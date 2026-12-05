import { BarChart, LineChart, ScatterChart } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useRef } from 'react';

echarts.use([
  LineChart,
  ScatterChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
  CanvasRenderer,
]);

export type EChartOption = echarts.EChartsCoreOption;

interface EChartBoxProps {
  option: EChartOption;
  height?: number;
  ariaLabel: string;
}

export function EChartBox({ option, height = 300, ariaLabel }: EChartBoxProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    // Avoid ECharts initialization errors inside headless zero-width test DOMs
    const initChart = () => {
      if (!el.clientWidth || !el.clientHeight) return;
      if (!chartRef.current) {
        chartRef.current = echarts.init(el);
      }
      chartRef.current.setOption(option, { notMerge: true });
    };

    initChart();

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (!chartRef.current && el.clientWidth > 0 && el.clientHeight > 0) {
              chartRef.current = echarts.init(el);
              chartRef.current.setOption(option, { notMerge: true });
            } else {
              chartRef.current?.resize();
            }
          })
        : null;

    ro?.observe(el);

    return () => {
      ro?.disconnect();
    };
  }, [option]);

  useEffect(() => {
    return () => {
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      style={{ width: '100%', height: `${height}px` }}
    />
  );
}
