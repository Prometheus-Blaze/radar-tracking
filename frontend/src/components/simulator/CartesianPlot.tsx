import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useSimulationStore } from '../../store/useSimulationStore';
import type { SimulationFrame } from '../../types/simulation';
import './CartesianPlot.css';

interface HoverReadout {
  step: SimulationFrame;
  screenX: number;
  screenY: number;
}

export function CartesianPlot() {
  const steps = useSimulationStore((s) => s.steps);
  const currentStep = useSimulationStore((s) => s.currentStep);
  const showTruth = useSimulationStore((s) => s.showTruth);
  const showPredictions = useSimulationStore((s) => s.showPredictions);
  const showEllipse = useSimulationStore((s) => s.showEllipse);
  const showInnovationVectors = useSimulationStore((s) => s.showInnovationVectors);
  const showRadarRings2D = useSimulationStore((s) => s.showRadarRings2D);
  const audioEnabled = useSimulationStore((s) => s.audioEnabled);
  const setDisplayFlag = useSimulationStore((s) => s.setDisplayFlag);
  const toggleAudio = useSimulationStore((s) => s.toggleAudio);
  const inspectStep = useSimulationStore((s) => s.inspectStep);

  const [showFullHorizon, setShowFullHorizon] = useState(false);
  const [followTargetZoom, setFollowTargetZoom] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<HoverReadout | null>(null);

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 640, height: 460 });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const visibleSteps = useMemo(() => {
    if (steps.length === 0) return [];
    if (showFullHorizon) return steps;
    return steps.slice(0, Math.min(currentStep + 1, steps.length));
  }, [steps, currentStep, showFullHorizon]);

  const bounds = useMemo(() => {
    if (steps.length === 0) {
      return { minX: -400, maxX: 400, minY: -250, maxY: 250 };
    }

    const active = steps[Math.min(currentStep, steps.length - 1)];
    if (followTargetZoom && active) {
      const [cx, cy] = active.estimated_state;
      const halfSpan = Math.max(95, active.confidence_ellipse.semi_major * 3.5);
      return {
        minX: cx - halfSpan,
        maxX: cx + halfSpan,
        minY: cy - halfSpan,
        maxY: cy + halfSpan,
      };
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const s of steps) {
      const pts: [number, number][] = [
        [s.truth_state[0], s.truth_state[1]],
        [s.estimated_state[0], s.estimated_state[1]],
      ];
      if (s.measurement) pts.push(s.measurement);
      if (s.predicted_state) pts.push([s.predicted_state[0], s.predicted_state[1]]);
      for (const [x, y] of pts) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }

    const spanX = Math.max(maxX - minX, 80);
    const spanY = Math.max(maxY - minY, 80);
    const padX = spanX * 0.14;
    const padY = spanY * 0.14;
    return {
      minX: minX - padX,
      maxX: maxX + padX,
      minY: minY - padY,
      maxY: maxY + padY,
    };
  }, [steps, currentStep, followTargetZoom]);

  const margin = useMemo(() => ({ left: 60, right: 20, top: 20, bottom: 44 }), []);

  const mapper = useMemo(() => {
    const plotW = Math.max(size.width - margin.left - margin.right, 100);
    const plotH = Math.max(size.height - margin.top - margin.bottom, 100);
    const dataW = bounds.maxX - bounds.minX;
    const dataH = bounds.maxY - bounds.minY;
    const scale = Math.min(plotW / dataW, plotH / dataH);
    const offsetX = margin.left + (plotW - dataW * scale) / 2;
    const offsetY = margin.top + (plotH - dataH * scale) / 2;

    const toPx = (x: number, y: number): [number, number] => [
      offsetX + (x - bounds.minX) * scale,
      offsetY + (bounds.maxY - y) * scale,
    ];
    return { toPx, scale, plotW, plotH };
  }, [bounds, margin, size]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#06101c';
    ctx.fillRect(0, 0, size.width, size.height);

    // Coordinate Grid
    const gridCount = 6;
    ctx.lineWidth = 1;
    ctx.font = '12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#8aa4be';

    for (let i = 0; i <= gridCount; i++) {
      const tx = bounds.minX + ((bounds.maxX - bounds.minX) * i) / gridCount;
      const [px] = mapper.toPx(tx, bounds.minY);
      ctx.strokeStyle = 'rgba(40, 69, 97, 0.48)';
      ctx.beginPath();
      ctx.moveTo(px, margin.top);
      ctx.lineTo(px, size.height - margin.bottom);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(tx)}`, px, size.height - margin.bottom + 17);

      const ty = bounds.minY + ((bounds.maxY - bounds.minY) * i) / gridCount;
      const [, py] = mapper.toPx(bounds.minX, ty);
      ctx.beginPath();
      ctx.moveTo(margin.left, py);
      ctx.lineTo(size.width - margin.right, py);
      ctx.stroke();

      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(ty)}`, margin.left - 8, py + 4);
    }

    // Optional polar radar range rings centered on radar origin (0, 0)
    if (showRadarRings2D) {
      const [ox, oy] = mapper.toPx(0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(
        margin.left,
        margin.top,
        size.width - margin.left - margin.right,
        size.height - margin.top - margin.bottom,
      );
      ctx.clip();

      [120, 240, 360, 480].forEach((rMeters) => {
        const rPx = rMeters * mapper.scale;
        ctx.strokeStyle = 'rgba(56, 242, 199, 0.14)';
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.arc(ox, oy, rPx, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(56, 242, 199, 0.55)';
      ctx.beginPath();
      ctx.arc(ox, oy, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Axis labels
    ctx.fillStyle = '#adc2d6';
    ctx.font = '12px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      'X Position (meters)',
      margin.left + (size.width - margin.left - margin.right) / 2,
      size.height - 8,
    );
    ctx.save();
    ctx.translate(15, margin.top + (size.height - margin.top - margin.bottom) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('Y Position (meters)', 0, 0);
    ctx.restore();

    if (visibleSteps.length === 0) return;

    // 1. Ground Truth Trajectory
    if (showTruth) {
      ctx.strokeStyle = '#5cc8ff';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([]);
      ctx.beginPath();
      visibleSteps.forEach((s, idx) => {
        const [x, y] = mapper.toPx(s.truth_state[0], s.truth_state[1]);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    // 2. One-step Predictions (Violet dashed + triangles)
    if (showPredictions) {
      const predSteps = visibleSteps.filter((s) => s.predicted_state !== null);
      if (predSteps.length >= 2) {
        ctx.strokeStyle = '#b69cff';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        predSteps.forEach((s, idx) => {
          if (!s.predicted_state) return;
          const [x, y] = mapper.toPx(s.predicted_state[0], s.predicted_state[1]);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = '#b69cff';
      predSteps.forEach((s) => {
        if (!s.predicted_state) return;
        const [x, y] = mapper.toPx(s.predicted_state[0], s.predicted_state[1]);
        ctx.beginPath();
        ctx.moveTo(x, y - 3.8);
        ctx.lineTo(x + 3.4, y + 3);
        ctx.lineTo(x - 3.4, y + 3);
        ctx.closePath();
        ctx.fill();
      });
    }

    // 3. Noisy Radar Observations (Amber X markers)
    ctx.strokeStyle = '#ffc554';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([]);
    visibleSteps.forEach((s) => {
      if (!s.measurement) return;
      const [x, y] = mapper.toPx(s.measurement[0], s.measurement[1]);
      ctx.beginPath();
      ctx.moveTo(x - 3.8, y - 3.8);
      ctx.lineTo(x + 3.8, y + 3.8);
      ctx.moveTo(x + 3.8, y - 3.8);
      ctx.lineTo(x - 3.8, y + 3.8);
      ctx.stroke();
    });

    // 4. Filtered Kalman Estimate Trajectory
    ctx.strokeStyle = '#38f2c7';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    visibleSteps.forEach((s, idx) => {
      const [x, y] = mapper.toPx(s.estimated_state[0], s.estimated_state[1]);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    const active = visibleSteps[visibleSteps.length - 1];

    // 4b. Active Innovation Vector (predicted -> raw observation)
    if (showInnovationVectors && active && active.predicted_state && active.measurement) {
      const [px, py] = mapper.toPx(active.predicted_state[0], active.predicted_state[1]);
      const [zx, zy] = mapper.toPx(active.measurement[0], active.measurement[1]);
      ctx.strokeStyle = 'rgba(255, 197, 84, 0.78)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(zx, zy);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 5. 95% Confidence Ellipse around active Kalman estimate
    if (showEllipse && active) {
      const { cx, cy, semi_major, semi_minor, angle_rad } = active.confidence_ellipse;
      const [ex, ey] = mapper.toPx(cx, cy);
      const rx = Math.max(semi_major * mapper.scale, 2);
      const ry = Math.max(semi_minor * mapper.scale, 2);

      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(-angle_rad);
      ctx.fillStyle = 'rgba(56, 242, 199, 0.14)';
      ctx.strokeStyle = '#38f2c7';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 6. Active Target Markers + Velocity Vector
    if (active) {
      if (showTruth) {
        const [tx, ty] = mapper.toPx(active.truth_state[0], active.truth_state[1]);
        ctx.strokeStyle = '#5cc8ff';
        ctx.fillStyle = '#06101c';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(tx, ty, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      const [ex, ey] = mapper.toPx(active.estimated_state[0], active.estimated_state[1]);
      const [vxEnd, vyEnd] = mapper.toPx(
        active.estimated_state[0] + active.estimated_state[2] * 2.2,
        active.estimated_state[1] + active.estimated_state[3] * 2.2,
      );
      ctx.strokeStyle = '#38f2c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(vxEnd, vyEnd);
      ctx.stroke();

      ctx.fillStyle = '#38f2c7';
      ctx.beginPath();
      ctx.arc(ex, ey, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [
    bounds,
    mapper,
    margin,
    showEllipse,
    showInnovationVectors,
    showPredictions,
    showRadarRings2D,
    showTruth,
    size,
    visibleSteps,
  ]);

  const findNearestStep = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || visibleSteps.length === 0) return null;
    const rect = canvas.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;

    let closest: SimulationFrame | null = null;
    let bestDist = 28;
    for (const s of visibleSteps) {
      const [sx, sy] = mapper.toPx(s.estimated_state[0], s.estimated_state[1]);
      const d = Math.hypot(mx - sx, my - sy);
      if (d < bestDist) {
        bestDist = d;
        closest = s;
      }
    }
    return closest ? { step: closest, screenX: mx, screenY: my } : null;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setHoverInfo(findNearestStep(e.clientX, e.clientY));
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const hit = findNearestStep(e.clientX, e.clientY);
    if (hit) {
      inspectStep(hit.step.sequence);
    }
  };

  return (
    <div className="cartesian-box">
      <div className="panel-header cartesian-box__header">
        <div className="cartesian-box__title-group">
          <span className="panel-title">Interactive 2D Radar Map</span>
          <span className="cartesian-box__hint">Click any point to inspect · Hover for values</span>
        </div>

        <div className="cartesian-box__toggles">
          <label className="check-chip">
            <input
              type="checkbox"
              checked={showTruth}
              onChange={(e) => setDisplayFlag('showTruth', e.target.checked)}
            />
            Actual Path
          </label>
          <label className="check-chip">
            <input
              type="checkbox"
              checked={showPredictions}
              onChange={(e) => setDisplayFlag('showPredictions', e.target.checked)}
            />
            Predictions
          </label>
          <label className="check-chip">
            <input
              type="checkbox"
              checked={showEllipse}
              onChange={(e) => setDisplayFlag('showEllipse', e.target.checked)}
            />
            95% Zone
          </label>
          <label className="check-chip">
            <input
              type="checkbox"
              checked={showInnovationVectors}
              onChange={(e) => setDisplayFlag('showInnovationVectors', e.target.checked)}
            />
            Innovation
          </label>
          <label className="check-chip">
            <input
              type="checkbox"
              checked={showRadarRings2D}
              onChange={(e) => setDisplayFlag('showRadarRings2D', e.target.checked)}
            />
            Radar Rings
          </label>
          <label className="check-chip">
            <input
              type="checkbox"
              checked={followTargetZoom}
              onChange={(e) => setFollowTargetZoom(e.target.checked)}
            />
            Zoom Follow
          </label>
          <label className="check-chip">
            <input
              type="checkbox"
              checked={showFullHorizon}
              onChange={(e) => setShowFullHorizon(e.target.checked)}
            />
            Full Path
          </label>
          <button
            type="button"
            className={`btn cartesian-box__audio-btn ${audioEnabled ? 'btn-primary' : 'btn-ghost'}`}
            onClick={toggleAudio}
            aria-pressed={audioEnabled}
            title="Play radar detection sonar sound effects on each target ping"
          >
            {audioEnabled ? <Volume2 size={14} aria-hidden="true" /> : <VolumeX size={14} aria-hidden="true" />}
            <span>{audioEnabled ? 'Sound On' : 'Sound Off'}</span>
          </button>
        </div>
      </div>

      <div ref={wrapRef} className="cartesian-box__canvas-wrap">
        <canvas
          ref={canvasRef}
          className="cartesian-box__canvas"
          aria-label="Interactive 2D radar trajectory map comparing actual path, noisy radar pings, predictions, and Kalman estimates"
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverInfo(null)}
          onClick={handleCanvasClick}
        />

        {hoverInfo && (
          <div
            className="cartesian-box__tooltip mono"
            style={{
              left: Math.min(hoverInfo.screenX + 14, size.width - 230),
              top: Math.max(hoverInfo.screenY - 90, 10),
            }}
          >
            <div>
              Step {hoverInfo.step.sequence + 1} · t = {hoverInfo.step.time.toFixed(2)} s
            </div>
            <div style={{ color: 'var(--signal-truth)' }}>
              Actual: ({hoverInfo.step.truth_state[0].toFixed(1)},{' '}
              {hoverInfo.step.truth_state[1].toFixed(1)}) m
            </div>
            <div style={{ color: 'var(--signal-estimate)' }}>
              Kalman: ({hoverInfo.step.estimated_state[0].toFixed(1)},{' '}
              {hoverInfo.step.estimated_state[1].toFixed(1)}) m
            </div>
            <div>Error: {hoverInfo.step.position_error.toFixed(2)} m (click to jump)</div>
          </div>
        )}
      </div>

      <div className="cartesian-box__legend mono">
        <span className="legend-item">
          <span className="legend-swatch legend-swatch--truth" /> Actual Path (Solid Blue)
        </span>
        <span className="legend-item">
          <span className="legend-swatch legend-swatch--meas" /> Radar Ping (Amber ×)
        </span>
        <span className="legend-item">
          <span className="legend-swatch legend-swatch--pred" /> Forecast (Violet ▲)
        </span>
        <span className="legend-item">
          <span className="legend-swatch legend-swatch--est" /> Kalman Estimate (Teal ● + 95% Zone)
        </span>
      </div>
    </div>
  );
}
