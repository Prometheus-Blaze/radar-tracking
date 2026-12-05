import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';

import type { SimulationFrame } from '../../types/simulation';

interface TargetLayerProps {
  steps: SimulationFrame[];
  activeIndex: number;
  animateMarkers: boolean;
  showTruth?: boolean;
  showMeasurements?: boolean;
  showEllipse?: boolean;
  onBeaconClick?: () => void;
}

const WORLD_RADIUS = 9.0;
const TRACK_ELEVATION = 0.65;

/**
 * Renders simulation-driven 3D trajectories (truth, noisy measurements, prediction,
 * Kalman estimate) plus the 95% confidence ellipse mapped cleanly onto the radar deck.
 */
export function TargetLayer({
  steps,
  activeIndex,
  animateMarkers,
  showTruth = true,
  showMeasurements = true,
  showEllipse = true,
  onBeaconClick,
}: TargetLayerProps) {
  const estimatePulseRef = useRef<THREE.Mesh>(null);
  const estimateBeaconRef = useRef<THREE.Mesh>(null);
  const instancedMeasRef = useRef<THREE.InstancedMesh>(null);
  const [hoveredBeacon, setHoveredBeacon] = useState(false);

  const scaleFactor = useMemo(() => {
    if (steps.length === 0) return 0.02;
    let maxCoord = 120;
    for (const step of steps) {
      maxCoord = Math.max(
        maxCoord,
        Math.abs(step.truth_state[0]),
        Math.abs(step.truth_state[1]),
        Math.abs(step.estimated_state[0]),
        Math.abs(step.estimated_state[1]),
      );
      if (step.measurement) {
        maxCoord = Math.max(
          maxCoord,
          Math.abs(step.measurement[0]),
          Math.abs(step.measurement[1]),
        );
      }
    }
    return WORLD_RADIUS / (maxCoord * 1.12);
  }, [steps]);

  const toScene = (x: number, y: number, elev = TRACK_ELEVATION): [number, number, number] => [
    x * scaleFactor,
    elev,
    -y * scaleFactor,
  ];

  const clampedIndex = Math.min(Math.max(activeIndex, 0), Math.max(steps.length - 1, 0));
  const visibleSteps = useMemo(() => steps.slice(0, clampedIndex + 1), [steps, clampedIndex]);
  const activeFrame = steps[clampedIndex] ?? null;

  const truthPoints = useMemo(
    () =>
      visibleSteps.map((s) =>
        [
          s.truth_state[0] * scaleFactor,
          TRACK_ELEVATION,
          -s.truth_state[1] * scaleFactor,
        ] as [number, number, number],
      ),
    [visibleSteps, scaleFactor],
  );

  const estimatePoints = useMemo(
    () =>
      visibleSteps.map((s) =>
        [
          s.estimated_state[0] * scaleFactor,
          TRACK_ELEVATION + 0.05,
          -s.estimated_state[1] * scaleFactor,
        ] as [number, number, number],
      ),
    [visibleSteps, scaleFactor],
  );

  const fullHorizonPoints = useMemo(
    () =>
      steps.map((s) =>
        [
          s.truth_state[0] * scaleFactor,
          0.08,
          -s.truth_state[1] * scaleFactor,
        ] as [number, number, number],
      ),
    [steps, scaleFactor],
  );

  const validMeasurements = useMemo(
    () => visibleSteps.filter((s) => s.measurement !== null),
    [visibleSteps],
  );

  // Reuse single InstancedMesh for all noisy radar measurement markers
  useEffect(() => {
    const mesh = instancedMeasRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    validMeasurements.forEach((step, idx) => {
      if (!step.measurement) return;
      dummy.position.set(
        step.measurement[0] * scaleFactor,
        0.22,
        -step.measurement[1] * scaleFactor,
      );
      const isLatest = idx === validMeasurements.length - 1;
      dummy.scale.setScalar(isLatest ? 1.35 : 1.0);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });
    mesh.count = validMeasurements.length;
    mesh.instanceMatrix.needsUpdate = true;
  }, [validMeasurements, scaleFactor]);

  const ellipsePoints = useMemo(() => {
    if (!activeFrame) return [];
    const { cx, cy, semi_major, semi_minor, angle_rad } = activeFrame.confidence_ellipse;
    const cosA = Math.cos(angle_rad);
    const sinA = Math.sin(angle_rad);
    const pts: [number, number, number][] = [];
    const segs = 48;
    for (let i = 0; i <= segs; i++) {
      const t = (i / segs) * Math.PI * 2;
      const lx = semi_major * Math.cos(t);
      const ly = semi_minor * Math.sin(t);
      const wx = cx + lx * cosA - ly * sinA;
      const wy = cy + lx * sinA + ly * cosA;
      pts.push([wx * scaleFactor, 0.09, -wy * scaleFactor]);
    }
    return pts;
  }, [activeFrame, scaleFactor]);

  useFrame((state) => {
    if (estimatePulseRef.current) {
      if (animateMarkers) {
        const pulse = 1.0 + 0.35 * Math.sin(state.clock.elapsedTime * 3.4);
        estimatePulseRef.current.scale.setScalar(hoveredBeacon ? pulse * 1.25 : pulse);
      } else {
        estimatePulseRef.current.scale.setScalar(hoveredBeacon ? 1.25 : 1.0);
      }
    }
    if (estimateBeaconRef.current) {
      const targetScale = hoveredBeacon ? 1.3 : 1.0;
      estimateBeaconRef.current.scale.setScalar(targetScale);
    }
  });

  if (!activeFrame) return null;

  const truthPos = toScene(activeFrame.truth_state[0], activeFrame.truth_state[1]);
  const estPos = toScene(
    activeFrame.estimated_state[0],
    activeFrame.estimated_state[1],
    TRACK_ELEVATION + 0.05,
  );
  const predPos = activeFrame.predicted_state
    ? toScene(
        activeFrame.predicted_state[0],
        activeFrame.predicted_state[1],
        TRACK_ELEVATION + 0.02,
      )
    : null;

  return (
    <group>
      {/* Subtle ground projection of full target path */}
      {fullHorizonPoints.length >= 2 && (
        <Line
          points={fullHorizonPoints}
          color="#294054"
          lineWidth={1}
          dashed
          dashSize={0.25}
          gapSize={0.18}
          transparent
          opacity={0.55}
        />
      )}

      {/* Ground Truth Trajectory Trail */}
      {showTruth && truthPoints.length >= 2 && (
        <Line points={truthPoints} color="#5cc8ff" lineWidth={2} transparent opacity={0.85} />
      )}

      {/* Kalman Estimate Trajectory Trail */}
      {estimatePoints.length >= 2 && (
        <Line points={estimatePoints} color="#38f2c7" lineWidth={2.8} />
      )}

      {/* 95% Confidence Ellipse on Radar Floor */}
      {showEllipse && ellipsePoints.length >= 3 && (
        <Line points={ellipsePoints} color="#38f2c7" lineWidth={1.6} transparent opacity={0.78} />
      )}

      {/* Instanced Noisy Radar Observations */}
      <instancedMesh
        ref={instancedMeasRef}
        visible={showMeasurements}
        args={[undefined, undefined, Math.max(steps.length, 1)]}
      >
        <octahedronGeometry args={[0.11, 0]} />
        <meshBasicMaterial color="#ffc554" transparent opacity={0.88} />
      </instancedMesh>

      {/* Active Ground Truth Marker */}
      {showTruth && (
        <mesh position={truthPos}>
          <sphereGeometry args={[0.16, 16, 16]} />
          <meshStandardMaterial
            color="#5cc8ff"
            emissive="#5cc8ff"
            emissiveIntensity={0.45}
          />
        </mesh>
      )}

      {/* One-Step Predicted State Marker */}
      {predPos && (
        <mesh position={predPos}>
          <octahedronGeometry args={[0.14, 0]} />
          <meshStandardMaterial
            color="#a78bfa"
            emissive="#a78bfa"
            emissiveIntensity={0.35}
          />
        </mesh>
      )}

      {/* Vertical Drop Line from Kalman Estimate to Radar Deck */}
      <Line
        points={[
          estPos,
          [estPos[0], 0.08, estPos[2]],
        ]}
        color="#45e6c5"
        lineWidth={1}
        transparent
        opacity={0.5}
      />

      {/* Interactive Pulsating Kalman Estimated Beacon */}
      <group position={estPos}>
        <mesh
          ref={estimateBeaconRef}
          onClick={(e) => {
            e.stopPropagation();
            onBeaconClick?.();
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHoveredBeacon(true);
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            setHoveredBeacon(false);
            document.body.style.cursor = 'auto';
          }}
        >
          <sphereGeometry args={[0.21, 20, 20]} />
          <meshStandardMaterial
            color="#45e6c5"
            emissive="#45e6c5"
            emissiveIntensity={0.7}
          />
        </mesh>

        <mesh ref={estimatePulseRef} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.3, 0.39, 32]} />
          <meshBasicMaterial
            color="#45e6c5"
            transparent
            opacity={0.75}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  );
}
