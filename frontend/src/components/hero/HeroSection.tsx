import { ArrowRight, BookOpen, Compass, Cpu, Eye, Volume2, VolumeX } from 'lucide-react';
import { motion } from 'motion/react';
import { lazy, Suspense, useEffect, useState } from 'react';

import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { type CameraPreset3D, useSimulationStore } from '../../store/useSimulationStore';
import { RadarErrorBoundary } from '../radar3d/RadarErrorBoundary';
import { RadarFallbackPreview } from '../radar3d/RadarFallbackPreview';
import './HeroSection.css';

const RadarCanvas = lazy(() =>
  import('../radar3d/RadarCanvas').then((mod) => ({ default: mod.RadarCanvas })),
);

export function HeroSection() {
  const steps = useSimulationStore((s) => s.steps);
  const currentStep = useSimulationStore((s) => s.currentStep);
  const status = useSimulationStore((s) => s.status);
  const runId = useSimulationStore((s) => s.runId);
  const metrics = useSimulationStore((s) => s.metrics);
  const cameraPreset3D = useSimulationStore((s) => s.cameraPreset3D);
  const radar3DLayers = useSimulationStore((s) => s.radar3DLayers);
  const audioEnabled = useSimulationStore((s) => s.audioEnabled);
  const setCameraPreset3D = useSimulationStore((s) => s.setCameraPreset3D);
  const toggleRadar3DLayer = useSimulationStore((s) => s.toggleRadar3DLayer);
  const toggleAudio = useSimulationStore((s) => s.toggleAudio);
  const unlockSection = useSimulationStore((s) => s.unlockSection);
  const reducedMotion = usePrefersReducedMotion();

  // Synchronized preview step when simulation is idle at step 0, linked directly to backend steps
  const [previewIdx, setPreviewIdx] = useState(0);

  useEffect(() => {
    if (status !== 'idle' || currentStep > 0 || steps.length <= 1 || reducedMotion) {
      return;
    }
    const timer = window.setInterval(() => {
      setPreviewIdx((prev) => (prev + 1) % steps.length);
    }, 320);
    return () => window.clearInterval(timer);
  }, [status, currentStep, steps.length, reducedMotion]);

  const isLiveLocked = status !== 'idle' || currentStep > 0;
  const activeIndex = isLiveLocked
    ? Math.min(currentStep, Math.max(steps.length - 1, 0))
    : Math.min(previewIdx, Math.max(steps.length - 1, 0));

  const activeFrame = steps[activeIndex] ?? null;
  const est = activeFrame?.estimated_state ?? [0, 0, 0, 0];
  const speed = Math.hypot(est[2], est[3]);

  return (
    <section id="overview" className="hero" aria-labelledby="hero-heading">
      <div className="container hero__grid">
        <motion.div
          className="hero__content"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
        >
          <div className="hero__eyebrow mono">
            <Cpu size={15} aria-hidden="true" />
            <span>INTERACTIVE 2D RADAR &amp; KALMAN TRACKING STUDIO</span>
          </div>

          <h1 id="hero-heading" className="hero__title">
            Track the Signal.
            <br />
            <span className="hero__title-accent">Estimate the Motion.</span>
          </h1>

          <p className="hero__subtitle">
            Radar sensors never measure a moving object perfectly—every ping jitters with noise.
            Watch how a <strong>Kalman Filter</strong> combines physics predictions with noisy radar
            returns to recover a smooth, accurate path and speed in real time.
          </p>

          <div className="guide-note hero__note">
            <p className="guide-note__text">
              <span className="guide-note__badge">NOTE:</span>
              Start with the live radar below, or click any topic right inside this page to unlock its
              detailed workspace:{' '}
              <button
                type="button"
                className="inline-unlock-link"
                onClick={() =>
                  unlockSection('graphs', { scrollToId: 'performance', graphCategory: 'all' })
                }
              >
                Unlock all 7 diagnostic graphs
              </button>
              ,{' '}
              <button
                type="button"
                className="inline-unlock-link"
                onClick={() => unlockSection('methodology', { scrollToId: 'methodology' })}
              >
                Learn how Kalman filtering works
              </button>
              , or{' '}
              <button
                type="button"
                className="inline-unlock-link"
                onClick={() => unlockSection('experiments', { scrollToId: 'experiments' })}
              >
                Compare Low vs High noise
              </button>
              .
            </p>
          </div>

          <div className="hero__ctas">
            <a href="#simulator" className="btn btn-primary hero__cta-primary">
              Launch Simulation
              <ArrowRight size={17} className="btn-arrow" aria-hidden="true" />
            </a>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => unlockSection('methodology', { scrollToId: 'methodology' })}
            >
              <BookOpen size={16} aria-hidden="true" />
              Explore the Method
            </button>
          </div>

          <dl className="hero__stats" aria-label="Active simulation verification metrics">
            <div className="hero__stat">
              <dt>Noisy Radar Error (Raw RMSE)</dt>
              <dd className="mono">
                {metrics?.raw_rmse_2d !== null && metrics?.raw_rmse_2d !== undefined
                  ? `${metrics.raw_rmse_2d.toFixed(2)} m`
                  : '--'}
              </dd>
            </div>
            <div className="hero__stat">
              <dt>Kalman Filtered Error (RMSE)</dt>
              <dd className="mono hero__stat--teal">
                {metrics ? `${metrics.filtered_rmse_2d.toFixed(2)} m` : '--'}
              </dd>
            </div>
            <div className="hero__stat">
              <dt>Accuracy Improvement</dt>
              <dd className="mono hero__stat--cyan">
                {metrics?.rmse_improvement_pct !== null &&
                metrics?.rmse_improvement_pct !== undefined
                  ? `${metrics.rmse_improvement_pct.toFixed(1)}%`
                  : '--'}
              </dd>
            </div>
          </dl>
        </motion.div>

        <div className="hero__stage panel" aria-label="Interactive 3D radar tracking visualization">
          <div className="hero__stage-header">
            <span className="mono hero__stage-badge">
              <Compass size={14} aria-hidden="true" />
              {isLiveLocked
                ? `LIVE STREAM · FRAME ${activeIndex + 1}/${steps.length}`
                : `BACKEND RUN ${runId ? `#${runId.slice(0, 6)}` : 'INIT'} · INTRO PREVIEW`}
            </span>

            <div className="hero__stage-controls">
              <div className="hero__cam-group" role="group" aria-label="3D camera mode">
                {(
                  [
                    { key: 'perspective', label: '3D Orbit' },
                    { key: 'top', label: 'Top Scope' },
                    { key: 'follow', label: 'Follow Target' },
                  ] as Array<{ key: CameraPreset3D; label: string }>
                ).map((cam) => (
                  <button
                    key={cam.key}
                    type="button"
                    className={`btn mono hero__mini-btn ${
                      cameraPreset3D === cam.key ? 'hero__mini-btn--active' : 'btn-ghost'
                    }`}
                    onClick={() => setCameraPreset3D(cam.key)}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className={`btn mono hero__mini-btn ${
                  audioEnabled ? 'hero__mini-btn--active' : 'btn-ghost'
                }`}
                onClick={toggleAudio}
                aria-pressed={audioEnabled}
                title="Toggle sonar detection sound effects"
              >
                {audioEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                <span>{audioEnabled ? 'Audio On' : 'Audio Off'}</span>
              </button>

              <span className={`status-pill status-pill--${status}`}>{status}</span>
            </div>
          </div>

          <div className="hero__canvas-wrap">
            <RadarErrorBoundary
              fallback={
                <RadarFallbackPreview
                  frame={activeFrame}
                  steps={steps}
                  activeIndex={activeIndex}
                />
              }
            >
              <Suspense
                fallback={
                  <RadarFallbackPreview
                    frame={activeFrame}
                    steps={steps}
                    activeIndex={activeIndex}
                    loading
                  />
                }
              >
                <RadarCanvas
                  steps={steps}
                  activeIndex={activeIndex}
                  isPlaying={status === 'running' || !isLiveLocked}
                  reducedMotion={reducedMotion}
                  cameraPreset={cameraPreset3D}
                  layers={radar3DLayers}
                  audioEnabled={audioEnabled}
                  onSelectCameraPreset={setCameraPreset3D}
                />
              </Suspense>
            </RadarErrorBoundary>

            <aside className="hero__hud" aria-label="Live radar target telemetry overlay">
              <div className="hero__hud-row">
                <span className="hero__hud-label">TARGET ID</span>
                <span className="hero__hud-val mono">TRK-CV-01</span>
              </div>
              <div className="hero__hud-row">
                <span className="hero__hud-label">EST X / Y</span>
                <span className="hero__hud-val mono">
                  {activeFrame ? `${est[0].toFixed(1)}, ${est[1].toFixed(1)} m` : '--'}
                </span>
              </div>
              <div className="hero__hud-row">
                <span className="hero__hud-label">EST SPEED</span>
                <span className="hero__hud-val mono">
                  {activeFrame ? `${speed.toFixed(2)} m/s` : '--'}
                </span>
              </div>
              <div className="hero__hud-row">
                <span className="hero__hud-label">UNCERTAINTY</span>
                <span className="hero__hud-val mono hero__hud-val--teal">
                  {activeFrame
                    ? `±${activeFrame.position_uncertainty.toFixed(2)} m`
                    : '--'}
                </span>
              </div>
            </aside>
          </div>

          <div className="hero__stage-footer mono">
            <div className="hero__layer-toggles" role="group" aria-label="3D radar map layers">
              <Eye size={13} aria-hidden="true" />
              {(
                [
                  { key: 'sweep', label: 'Sweep' },
                  { key: 'rings', label: 'Rings' },
                  { key: 'truth', label: 'Actual' },
                  { key: 'measurements', label: 'Pings' },
                  { key: 'ellipse', label: '95% Zone' },
                ] as const
              ).map((layer) => (
                <button
                  key={layer.key}
                  type="button"
                  className={`hero__layer-chip ${
                    radar3DLayers[layer.key] ? 'hero__layer-chip--on' : ''
                  }`}
                  onClick={() => toggleRadar3DLayer(layer.key)}
                  aria-pressed={radar3DLayers[layer.key]}
                >
                  {layer.label}
                </button>
              ))}
            </div>
            <span>
              <span className="legend-dot legend-dot--truth" /> Actual
              <span className="legend-dot legend-dot--meas" /> Radar Ping
              <span className="legend-dot legend-dot--est" /> Kalman Est
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
