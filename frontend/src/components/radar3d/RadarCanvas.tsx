import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { RotateCcw } from 'lucide-react';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';

import type { CameraPreset3D, Radar3DLayers } from '../../store/useSimulationStore';
import type { SimulationFrame } from '../../types/simulation';
import { playRadarDetectionPing } from '../../utils/radarAudio';
import { RadarFallbackPreview } from './RadarFallbackPreview';
import { RadarInstallation } from './RadarInstallation';
import { TargetLayer } from './TargetLayer';

export interface RadarCanvasProps {
  steps: SimulationFrame[];
  activeIndex: number;
  isPlaying: boolean;
  reducedMotion: boolean;
  cameraPreset?: CameraPreset3D;
  layers?: Radar3DLayers;
  audioEnabled?: boolean;
  onSelectCameraPreset?: (preset: CameraPreset3D) => void;
}

function checkWebGLSupport(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}

interface CameraRigProps {
  controlsRef: React.RefObject<ComponentRef<typeof OrbitControls> | null>;
  preset: CameraPreset3D;
  targetWorldPos: [number, number, number] | null;
}

function CameraPresetRig({ controlsRef, preset, targetWorldPos }: CameraRigProps) {
  const goalTarget = useMemo(() => new THREE.Vector3(), []);
  const goalPos = useMemo(() => new THREE.Vector3(), []);
  const shouldSnapRef = useRef(false);

  useEffect(() => {
    shouldSnapRef.current = true;
  }, [preset]);

  useFrame((_, delta) => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;

    if (preset === 'follow' && targetWorldPos) {
      goalTarget.set(targetWorldPos[0], 0.5, targetWorldPos[2]);
      goalPos.set(targetWorldPos[0] + 4.8, 4.4, targetWorldPos[2] + 5.2);
      ctrl.target.lerp(goalTarget, Math.min(delta * 4.5, 1));
      ctrl.object.position.lerp(goalPos, Math.min(delta * 3.5, 1));
      ctrl.update();
      return;
    }

    if (!shouldSnapRef.current) return;

    if (preset === 'top') {
      goalTarget.set(0, 0, 0);
      goalPos.set(0, 20.5, 0.01);
    } else {
      goalTarget.set(0, 0.25, 0);
      goalPos.set(11.5, 9.8, 12.2);
    }

    ctrl.target.lerp(goalTarget, Math.min(delta * 7, 1));
    ctrl.object.position.lerp(goalPos, Math.min(delta * 7, 1));
    ctrl.update();

    if (ctrl.object.position.distanceTo(goalPos) < 0.08) {
      shouldSnapRef.current = false;
    }
  });

  return null;
}

export function RadarCanvas({
  steps,
  activeIndex,
  isPlaying,
  reducedMotion,
  cameraPreset = 'perspective',
  layers = { sweep: true, rings: true, truth: true, measurements: true, ellipse: true },
  audioEnabled = false,
  onSelectCameraPreset,
}: RadarCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const [isVisible, setIsVisible] = useState(true);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );
  const [webglReady] = useState(() => checkWebGLSupport());

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.08 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const targetWorldPos = useMemo<[number, number, number] | null>(() => {
    if (steps.length === 0) return null;
    let maxCoord = 120;
    for (const step of steps) {
      maxCoord = Math.max(
        maxCoord,
        Math.abs(step.truth_state[0]),
        Math.abs(step.truth_state[1]),
        Math.abs(step.estimated_state[0]),
        Math.abs(step.estimated_state[1]),
      );
    }
    const scaleFactor = 9.0 / (maxCoord * 1.12);
    const clamped = Math.min(Math.max(activeIndex, 0), steps.length - 1);
    const frame = steps[clamped];
    if (!frame) return null;
    return [
      frame.estimated_state[0] * scaleFactor,
      0.65,
      -frame.estimated_state[1] * scaleFactor,
    ];
  }, [steps, activeIndex]);

  const handleResetView = () => {
    onSelectCameraPreset?.('perspective');
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    ctrl.object.position.set(11.5, 9.8, 12.2);
    ctrl.target.set(0, 0.25, 0);
    ctrl.update();
  };

  if (!webglReady) {
    return (
      <RadarFallbackPreview
        steps={steps}
        activeIndex={activeIndex}
        frame={steps[activeIndex] ?? null}
      />
    );
  }

  const animateSweep = isVisible && !reducedMotion;
  const frameloopMode = animateSweep || cameraPreset === 'follow' ? 'always' : 'demand';

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', height: '100%' }}>
      <Canvas
        frameloop={frameloopMode}
        dpr={isMobileViewport ? [1, 1.25] : [1, 1.75]}
        camera={{ position: [11.5, 9.8, 12.2], fov: 42, near: 0.1, far: 120 }}
        gl={{
          antialias: !isMobileViewport,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
        }}
      >
        <color attach="background" args={['#06101c']} />
        <fog attach="fog" args={['#06101c', 22, 48]} />

        <ambientLight intensity={0.72} color="#b8d4ec" />
        <directionalLight position={[10, 16, 10]} intensity={1.4} color="#f2f7fd" />
        <pointLight position={[0, 3.5, 0]} intensity={1.5} distance={16} color="#38f2c7" />

        <RadarInstallation
          animateSweep={animateSweep}
          isLightMode={isMobileViewport}
          showSweep={layers.sweep}
          showRings={layers.rings}
        />
        <TargetLayer
          steps={steps}
          activeIndex={activeIndex}
          animateMarkers={animateSweep && isPlaying}
          showTruth={layers.truth}
          showMeasurements={layers.measurements}
          showEllipse={layers.ellipse}
          onBeaconClick={() => {
            if (audioEnabled) playRadarDetectionPing();
          }}
        />

        <CameraPresetRig
          controlsRef={controlsRef}
          preset={cameraPreset}
          targetWorldPos={targetWorldPos}
        />

        <OrbitControls
          ref={controlsRef}
          makeDefault
          enablePan={false}
          enableDamping
          dampingFactor={0.07}
          minDistance={5}
          maxDistance={28}
          minPolarAngle={0.05}
          maxPolarAngle={Math.PI / 2.22}
          target={[0, 0.25, 0]}
        />
      </Canvas>

      <button
        type="button"
        className="btn btn-ghost mono"
        onClick={handleResetView}
        aria-label="Reset 3D camera orientation"
        style={{
          position: 'absolute',
          bottom: '0.65rem',
          right: '0.65rem',
          minHeight: '34px',
          padding: '0.3rem 0.7rem',
          fontSize: '0.78rem',
          backgroundColor: 'rgba(6, 16, 28, 0.85)',
        }}
      >
        <RotateCcw size={13} aria-hidden="true" />
        Reset View
      </button>
    </div>
  );
}
