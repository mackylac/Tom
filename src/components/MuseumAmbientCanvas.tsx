import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { LightingMode } from '../types/portfolio';

interface MuseumAmbientCanvasProps {
  lightingMode: LightingMode;
}

class WebGLBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

const LIGHT_WASH_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LIGHT_WASH_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uDarkMix;
  uniform vec3 uWarmGlow;
  uniform vec3 uSecondaryGlow;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec2 uv = vUv;

    // Overhead gallery track-lamp beams gently swaying
    vec2 beamCenterA = vec2(0.28 + sin(uTime * 0.14) * 0.05 + uPointer.x * 0.06, 1.06);
    vec2 beamCenterB = vec2(0.76 + cos(uTime * 0.11) * 0.06 + uPointer.x * 0.08, 1.04);

    float distA = length((uv - beamCenterA) * vec2(1.15, 0.72));
    float distB = length((uv - beamCenterB) * vec2(1.05, 0.68));

    float coneA = smoothstep(0.95, 0.0, distA);
    float coneB = smoothstep(0.92, 0.0, distB);

    // Subtle pointer-following museum flashlight wash
    vec2 pointerUv = vec2(uPointer.x * 0.5 + 0.5, uPointer.y * 0.5 + 0.5);
    float pointerWash = smoothstep(0.62, 0.0, length((uv - pointerUv) * vec2(1.25, 1.0)));

    // Fine architectural plaster/paper grain caustic shimmer
    float n = noise(uv * 4.5 + vec2(uTime * 0.03, -uTime * 0.02));
    float caustic = smoothstep(0.35, 0.85, n) * 0.25;

    float intensity = coneA * 0.55 + coneB * 0.5 + pointerWash * 0.32 + caustic * (coneA + coneB);

    vec3 glowColor = mix(uWarmGlow, uSecondaryGlow, clamp(uv.x * 0.65 + (1.0 - uv.y) * 0.35, 0.0, 1.0));
    float alpha = clamp(intensity * mix(0.16, 0.24, uDarkMix), 0.0, 0.36);

    gl_FragColor = vec4(glowColor, alpha);
  }
`;

const LightWashPlane: React.FC<{
  lightingMode: LightingMode;
  pointerRef: React.RefObject<{ x: number; y: number }>;
}> = ({ lightingMode, pointerRef }) => {
  const { viewport } = useThree();
  const materialRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uDarkMix: { value: lightingMode === 'spotlight' ? 1 : 0 },
      uWarmGlow: {
        value: new THREE.Color(
          lightingMode === 'spotlight' ? '#C8A97E' : '#B99260'
        ),
      },
      uSecondaryGlow: {
        value: new THREE.Color(
          lightingMode === 'spotlight' ? '#6D5434' : '#E5D5B8'
        ),
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const targetWarm = useMemo(() => new THREE.Color(), []);
  const targetSecondary = useMemo(() => new THREE.Color(), []);

  useFrame((state, delta) => {
    const mat = materialRef.current;
    if (!mat) return;

    const dt = Math.min(delta, 0.05);
    mat.uniforms.uTime.value = state.clock.elapsedTime;

    const targetX = pointerRef.current?.x ?? 0;
    const targetY = pointerRef.current?.y ?? 0;
    mat.uniforms.uPointer.value.x = THREE.MathUtils.lerp(
      mat.uniforms.uPointer.value.x,
      targetX,
      dt * 2.2
    );
    mat.uniforms.uPointer.value.y = THREE.MathUtils.lerp(
      mat.uniforms.uPointer.value.y,
      targetY,
      dt * 2.2
    );

    const targetDark = lightingMode === 'spotlight' ? 1 : 0;
    mat.uniforms.uDarkMix.value = THREE.MathUtils.lerp(
      mat.uniforms.uDarkMix.value,
      targetDark,
      dt * 3.5
    );

    targetWarm.set(lightingMode === 'spotlight' ? '#C8A97E' : '#B99260');
    targetSecondary.set(lightingMode === 'spotlight' ? '#5E472A' : '#E6D6BC');
    mat.uniforms.uWarmGlow.value.lerp(targetWarm, dt * 3.5);
    mat.uniforms.uSecondaryGlow.value.lerp(targetSecondary, dt * 3.5);
  });

  return (
    <mesh position={[0, 0, -2]}>
      <planeGeometry args={[viewport.width * 2.2, viewport.height * 2.2, 1, 1]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={LIGHT_WASH_VERTEX}
        fragmentShader={LIGHT_WASH_FRAGMENT}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
};

const GalleryDustField: React.FC<{
  lightingMode: LightingMode;
  pointerRef: React.RefObject<{ x: number; y: number }>;
}> = ({ lightingMode, pointerRef }) => {
  const pointsRef = useRef<THREE.Points>(null);

  const { positions, phases } = useMemo(() => {
    const count = 68;
    const pos = new Float32Array(count * 3);
    const ph = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      // Deterministic golden-ratio pseudo-random distribution
      const t1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
      const t2 = Math.sin(i * 78.233 + 4.56) * 43758.5453;
      const t3 = Math.sin(i * 39.425 + 7.89) * 43758.5453;
      const rx = t1 - Math.floor(t1);
      const ry = t2 - Math.floor(t2);
      const rz = t3 - Math.floor(t3);

      pos[i * 3] = (rx - 0.5) * 14;
      pos[i * 3 + 1] = (ry - 0.5) * 9;
      pos[i * 3 + 2] = (rz - 0.5) * 4 - 0.5;
      ph[i] = rx * Math.PI * 2;
    }
    return { positions: pos, phases: ph };
  }, []);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [positions]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useFrame((state, delta) => {
    const pts = pointsRef.current;
    if (!pts) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    const attr = pts.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < phases.length; i++) {
      const idx = i * 3;
      arr[idx + 1] += Math.sin(t * 0.25 + phases[i]) * 0.0012;
      arr[idx] += Math.cos(t * 0.18 + phases[i]) * 0.0008;
    }
    attr.needsUpdate = true;

    const targetX = (pointerRef.current?.x ?? 0) * 0.35;
    const targetY = (pointerRef.current?.y ?? 0) * 0.22;
    pts.position.x = THREE.MathUtils.lerp(pts.position.x, targetX, dt * 1.5);
    pts.position.y = THREE.MathUtils.lerp(pts.position.y, targetY, dt * 1.5);
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        size={lightingMode === 'spotlight' ? 0.048 : 0.042}
        color={lightingMode === 'spotlight' ? '#E4CAA2' : '#8B6B43'}
        transparent
        opacity={lightingMode === 'spotlight' ? 0.42 : 0.24}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  );
};

const ArchitecturalSculptureRing: React.FC<{
  lightingMode: LightingMode;
  pointerRef: React.RefObject<{ x: number; y: number }>;
}> = ({ lightingMode, pointerRef }) => {
  const groupRef = useRef<THREE.Group>(null);
  const { viewport } = useThree();

  useFrame((state, delta) => {
    const grp = groupRef.current;
    if (!grp) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    const scrollRatio =
      typeof window !== 'undefined'
        ? Math.min(window.scrollY / Math.max(window.innerHeight, 600), 2)
        : 0;

    const px = pointerRef.current?.x ?? 0;
    const py = pointerRef.current?.y ?? 0;

    grp.rotation.x = THREE.MathUtils.lerp(
      grp.rotation.x,
      0.32 + py * 0.22 + scrollRatio * 0.35,
      dt * 2
    );
    grp.rotation.y = THREE.MathUtils.lerp(
      grp.rotation.y,
      t * 0.08 + px * 0.28,
      dt * 2
    );
    grp.position.y = THREE.MathUtils.lerp(
      grp.position.y,
      viewport.height * 0.18 + Math.sin(t * 0.4) * 0.12 - scrollRatio * 1.1,
      dt * 2.5
    );
  });

  const ringColor = lightingMode === 'spotlight' ? '#C8A97E' : '#8B6B43';

  return (
    <group
      ref={groupRef}
      position={[viewport.width * 0.28, viewport.height * 0.18, -1.2]}
    >
      {/* Outer Architectural Brass Arch Ring */}
      <mesh>
        <torusGeometry args={[1.42, 0.011, 20, 96]} />
        <meshStandardMaterial
          color={ringColor}
          metalness={0.85}
          roughness={0.28}
          transparent
          opacity={lightingMode === 'spotlight' ? 0.34 : 0.22}
        />
      </mesh>

      {/* Inner Eccentric Architectural Halo */}
      <mesh rotation={[Math.PI / 3.4, Math.PI / 5, 0]}>
        <torusGeometry args={[1.05, 0.007, 16, 80]} />
        <meshStandardMaterial
          color={ringColor}
          metalness={0.75}
          roughness={0.35}
          transparent
          opacity={lightingMode === 'spotlight' ? 0.24 : 0.16}
        />
      </mesh>
    </group>
  );
};

export const MuseumAmbientCanvas: React.FC<MuseumAmbientCanvasProps> = ({
  lightingMode,
}) => {
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);

    const handlePointerMove = (e: PointerEvent) => {
      if (window.innerWidth === 0 || window.innerHeight === 0) return;
      pointerRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerRef.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };

    window.addEventListener('pointermove', handlePointerMove, {
      passive: true,
    });
    return () => {
      mq.removeEventListener('change', onChange);
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, []);

  if (reducedMotion) {
    return null;
  }

  return (
    <WebGLBoundary>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0, 5.2], fov: 44 }}
          gl={{
            alpha: true,
            antialias: true,
            powerPreference: 'high-performance',
          }}
        >
          <ambientLight intensity={lightingMode === 'spotlight' ? 0.7 : 1.1} />
          <directionalLight
            position={[4, 6, 5]}
            intensity={lightingMode === 'spotlight' ? 1.8 : 1.3}
            color="#FFF5E1"
          />
          <pointLight
            position={[-4, -2, 3]}
            intensity={lightingMode === 'spotlight' ? 0.9 : 0.5}
            color="#C8A97E"
          />
          <LightWashPlane lightingMode={lightingMode} pointerRef={pointerRef} />
          <GalleryDustField
            lightingMode={lightingMode}
            pointerRef={pointerRef}
          />
          <ArchitecturalSculptureRing
            lightingMode={lightingMode}
            pointerRef={pointerRef}
          />
        </Canvas>
      </div>
    </WebGLBoundary>
  );
};
