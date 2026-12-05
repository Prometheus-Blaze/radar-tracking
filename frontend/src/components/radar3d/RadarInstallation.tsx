import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';

interface RadarInstallationProps {
  animateSweep: boolean;
  isLightMode: boolean;
  showSweep?: boolean;
  showRings?: boolean;
}

const PLATFORM_RADIUS = 10.2;
const RING_RADII = [2.5, 5.0, 7.5, 10.0];

function buildCirclePoints(radius: number, segments = 96, y = 0.02): [number, number, number][] {
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    pts.push([Math.cos(theta) * radius, y, Math.sin(theta) * radius]);
  }
  return pts;
}

/**
 * Procedural 3D radar pedestal, rotating phased/parabolic antenna assembly,
 * concentric range rings, and translucent scanning sweep sector.
 */
export function RadarInstallation({
  animateSweep,
  isLightMode,
  showSweep = true,
  showRings = true,
}: RadarInstallationProps) {
  const antennaGroupRef = useRef<THREE.Group>(null);
  const sweepGroupRef = useRef<THREE.Group>(null);
  const particlesRef = useRef<THREE.Points>(null);

  const ringGeometries = useMemo(
    () => RING_RADII.map((r) => buildCirclePoints(r, 96, 0.025)),
    [],
  );

  const sweepMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color('#45e6c5') },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vPos;
        void main() {
          vUv = uv;
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec3 vPos;
        void main() {
          float angle = atan(vPos.y, vPos.x);
          float normAngle = clamp(angle / 0.85, 0.0, 1.0);
          float dist = length(vPos.xy) / 10.0;
          float radialFade = (1.0 - smoothstep(0.75, 1.0, dist)) * smoothstep(0.03, 0.14, dist);
          float sweepAlpha = pow(normAngle, 2.6) * 0.34 * radialFade;
          gl_FragColor = vec4(uColor, sweepAlpha);
        }
      `,
    });
  }, []);

  const sweepGeometry = useMemo(() => {
    // 0.85 rad (~48 deg) planar sweep sector rotated into XZ floor
    return new THREE.CircleGeometry(10.0, 48, 0, 0.85);
  }, []);

  const particlePositions = useMemo(() => {
    const count = isLightMode ? 48 : 110;
    const arr = new Float32Array(count * 3);
    // Deterministic pseudo-random layout without Math.random impurity during render
    for (let i = 0; i < count; i++) {
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233) * 19341.123;
      const s3 = Math.sin(i * 45.164) * 28411.771;
      const r = 1.8 + (s1 - Math.floor(s1)) * 9.5;
      const theta = (s2 - Math.floor(s2)) * Math.PI * 2;
      const height = 0.4 + (s3 - Math.floor(s3)) * 3.8;
      arr[i * 3] = Math.cos(theta) * r;
      arr[i * 3 + 1] = height;
      arr[i * 3 + 2] = Math.sin(theta) * r;
    }
    return arr;
  }, [isLightMode]);

  const tickLines = useMemo(() => {
    const segs: [number, number, number][][] = [];
    for (let deg = 0; deg < 360; deg += 30) {
      const rad = (deg * Math.PI) / 180;
      const inner = deg % 90 === 0 ? 1.2 : 9.35;
      const outer = 10.05;
      segs.push([
        [Math.cos(rad) * inner, 0.024, Math.sin(rad) * inner],
        [Math.cos(rad) * outer, 0.024, Math.sin(rad) * outer],
      ]);
    }
    return segs;
  }, []);

  useFrame((_, delta) => {
    if (!animateSweep) return;
    const clampedDelta = Math.min(delta, 0.05);
    const speed = 0.82;
    if (antennaGroupRef.current) {
      antennaGroupRef.current.rotation.y += clampedDelta * speed;
    }
    if (sweepGroupRef.current) {
      sweepGroupRef.current.rotation.y += clampedDelta * speed;
    }
    if (particlesRef.current) {
      particlesRef.current.rotation.y -= clampedDelta * 0.04;
    }
  });

  return (
    <group>
      {/* Circular Radar Base Platform */}
      <mesh position={[0, -0.22, 0]} receiveShadow>
        <cylinderGeometry args={[PLATFORM_RADIUS, PLATFORM_RADIUS + 0.35, 0.36, 72]} />
        <meshStandardMaterial color="#0b1727" metalness={0.55} roughness={0.65} />
      </mesh>

      {/* Outer Metallic Bevel Rim */}
      <mesh position={[0, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[PLATFORM_RADIUS, 0.08, 14, 96]} />
        <meshStandardMaterial color="#294054" metalness={0.7} roughness={0.35} />
      </mesh>

      {/* Subtle Ground Grid & Range Rings */}
      <gridHelper args={[20, 20, '#1e354a', '#132538']} position={[0, 0.005, 0]} />

      {showRings &&
        ringGeometries.map((pts, idx) => (
          <Line
            key={RING_RADII[idx]}
            points={pts}
            color={idx === ringGeometries.length - 1 ? '#3b5a75' : '#233b50'}
            lineWidth={idx === ringGeometries.length - 1 ? 1.6 : 1}
            transparent
            opacity={0.78}
          />
        ))}

      {showRings &&
        tickLines.map((seg, idx) => (
          <Line
            key={idx}
            points={seg}
            color="#2b455d"
            lineWidth={1}
            transparent
            opacity={0.65}
          />
        ))}

      {/* Central Radar Pedestal */}
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[0.72, 0.96, 0.5, 32]} />
        <meshStandardMaterial color="#172a3e" metalness={0.7} roughness={0.35} />
      </mesh>

      {/* Rotating Antenna Assembly */}
      <group ref={antennaGroupRef} position={[0, 0.65, 0]}>
        {/* Azimuth turret hub */}
        <mesh position={[0, 0.16, 0]}>
          <cylinderGeometry args={[0.42, 0.52, 0.34, 24]} />
          <meshStandardMaterial color="#233b52" metalness={0.75} roughness={0.3} />
        </mesh>

        {/* Mast yoke */}
        <mesh position={[0, 0.58, 0]}>
          <boxGeometry args={[0.24, 0.58, 0.28]} />
          <meshStandardMaterial color="#2c4863" metalness={0.75} roughness={0.32} />
        </mesh>

        {/* Parabolic Dish / Phased Array Reflector */}
        <group position={[0, 0.88, 0]} rotation={[0.22, 0, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.92, 0.72, 0.18, 28, 1, false, 0, Math.PI]} />
            <meshStandardMaterial
              color="#b4cde3"
              metalness={0.72}
              roughness={0.26}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Reflector spine bar */}
          <mesh position={[0, 0, -0.1]}>
            <boxGeometry args={[1.55, 0.12, 0.12]} />
            <meshStandardMaterial color="#3b5a75" metalness={0.8} roughness={0.3} />
          </mesh>

          {/* Feed horn strut & emitter */}
          <mesh position={[0, 0.04, 0.45]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.045, 0.075, 0.72, 12]} />
            <meshStandardMaterial color="#9bafc1" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.04, 0.82]}>
            <sphereGeometry args={[0.1, 16, 16]} />
            <meshBasicMaterial color="#45e6c5" />
          </mesh>
        </group>

        {/* Top navigation beacon */}
        <mesh position={[0, 1.38, 0]}>
          <sphereGeometry args={[0.06, 12, 12]} />
          <meshBasicMaterial color="#57c7ff" />
        </mesh>
      </group>

      {/* Translucent Volumetric Sweep Plane & Leading Edge */}
      {showSweep && (
        <group ref={sweepGroupRef} position={[0, 0.04, 0]}>
          <mesh
            geometry={sweepGeometry}
            material={sweepMaterial}
            rotation={[-Math.PI / 2, 0, 0]}
          />
          <Line
            points={[
              [0, 0.03, 0],
              [10.0, 0.03, 0],
            ]}
            color="#38f2c7"
            lineWidth={2}
            transparent
            opacity={0.9}
          />
        </group>
      )}

      {/* Ambient Atmospheric Telemetry Particles */}
      <points ref={particlesRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[particlePositions, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          color="#57c7ff"
          size={0.055}
          transparent
          opacity={0.36}
          sizeAttenuation
        />
      </points>
    </group>
  );
}
