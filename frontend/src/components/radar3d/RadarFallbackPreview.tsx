import type { SimulationFrame } from '../../types/simulation';
import './RadarFallbackPreview.css';

interface RadarFallbackPreviewProps {
  steps: SimulationFrame[];
  activeIndex: number;
  frame: SimulationFrame | null;
  loading?: boolean;
}

/**
 * Lightweight SVG radar scope used as the 3D Suspense preview and WebGL-unavailable fallback.
 */
export function RadarFallbackPreview({
  steps,
  activeIndex,
  frame,
  loading = false,
}: RadarFallbackPreviewProps) {
  const visible = steps.slice(0, Math.max(activeIndex + 1, 1));
  const coords = steps.flatMap((s) => [s.truth_state[0], s.truth_state[1], s.estimated_state[0], s.estimated_state[1]]);
  const maxAbs = Math.max(420, ...coords.map((v) => Math.abs(v))) * 1.1;

  const toSvg = (x: number, y: number): [number, number] => [
    200 + (x / maxAbs) * 168,
    180 - (y / maxAbs) * 150,
  ];

  const truthPath = visible
    .map((s, idx) => {
      const [sx, sy] = toSvg(s.truth_state[0], s.truth_state[1]);
      return `${idx === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`;
    })
    .join(' ');

  const estPath = visible
    .map((s, idx) => {
      const [sx, sy] = toSvg(s.estimated_state[0], s.estimated_state[1]);
      return `${idx === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`;
    })
    .join(' ');

  const activeEst = frame ? toSvg(frame.estimated_state[0], frame.estimated_state[1]) : null;

  return (
    <div className="radar-fallback" role="img" aria-label="2D radar scope preview">
      <svg viewBox="0 0 400 360" className="radar-fallback__svg">
        <defs>
          <radialGradient id="scopeGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(69,230,197,0.16)" />
            <stop offset="100%" stopColor="rgba(7,17,31,0.0)" />
          </radialGradient>
        </defs>
        <circle cx="200" cy="180" r="160" fill="url(#scopeGlow)" />
        {[40, 80, 120, 160].map((r) => (
          <circle
            key={r}
            cx="200"
            cy="180"
            r={r}
            fill="none"
            stroke="#294054"
            strokeDasharray={r === 160 ? undefined : '3 4'}
          />
        ))}
        <line x1="32" y1="180" x2="368" y2="180" stroke="#294054" strokeWidth="1" />
        <line x1="200" y1="14" x2="200" y2="346" stroke="#294054" strokeWidth="1" />

        {truthPath && (
          <path d={truthPath} fill="none" stroke="#57c7ff" strokeWidth="1.75" opacity="0.85" />
        )}
        {visible.map((s) => {
          if (!s.measurement) return null;
          const [mx, my] = toSvg(s.measurement[0], s.measurement[1]);
          return (
            <circle
              key={s.sequence}
              cx={mx}
              cy={my}
              r="2.4"
              fill="#ffbe5c"
              opacity="0.75"
            />
          );
        })}
        {estPath && <path d={estPath} fill="none" stroke="#45e6c5" strokeWidth="2.2" />}
        {activeEst && (
          <g>
            <circle
              cx={activeEst[0]}
              cy={activeEst[1]}
              r="9"
              fill="none"
              stroke="#45e6c5"
              strokeWidth="1.2"
              opacity="0.7"
            />
            <circle cx={activeEst[0]} cy={activeEst[1]} r="4" fill="#45e6c5" />
          </g>
        )}
      </svg>
      <div className="radar-fallback__caption mono">
        {loading ? 'INITIALIZING 3D WEBGL SCENE…' : '2D TACTICAL SCOPE FALLBACK'}
      </div>
    </div>
  );
}
