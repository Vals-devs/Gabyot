import * as THREE from 'three';
import { createRng, lerp } from '../geometry/mathUtils';

export interface StardustBundle {
  points: THREE.Points;
  uniforms: {
    [uniform: string]: THREE.IUniform<unknown>;
    uTime: THREE.IUniform<number>;
    uOpacity: THREE.IUniform<number>;
  };
  dispose: () => void;
}

const STARDUST_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aTint;

  uniform float uTime;
  uniform float uOpacity;

  varying vec3 vTint;
  varying float vAlpha;

  void main() {
    vTint = aTint;
    vec3 pos = position;
    pos.y += sin(uTime * 0.35 + aPhase) * 0.22;
    pos.x += cos(uTime * 0.24 + aPhase * 1.3) * 0.16;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(1.5, -mvPos.z);
    float twinkle = 0.45 + 0.55 * sin(uTime * 1.6 + aPhase * 4.2);

    vAlpha = uOpacity * twinkle * smoothstep(2.4, 5.2, dist);
    gl_PointSize = clamp(aSize * (180.0 / dist), 1.5, 7.5);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STARDUST_FRAGMENT = /* glsl */ `
  varying vec3 vTint;
  varying float vAlpha;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float r = length(c);
    if (r > 0.5) discard;
    float soft = pow(1.0 - r * 2.0, 2.2);
    gl_FragColor = vec4(vTint, soft * vAlpha);
  }
`;

/**
 * Delicate field of ~240 softly twinkling pale-pink & ivory stardust motes floating
 * in the pure black space surrounding the rose (matching reference video 00:18-00:24).
 */
export function createStardustField(): StardustBundle {
  const count = 360;
  const rng = createRng(77117);

  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const tints = new Float32Array(count * 3);

  const colors = [
    new THREE.Color('#FFD6EB'),
    new THREE.Color('#FFB2D8'),
    new THREE.Color('#FFFFFF'),
    new THREE.Color('#FF8CC2'),
  ];

  for (let i = 0; i < count; i++) {
    const r = lerp(3.0, 14.0, Math.pow(rng(), 0.72));
    const theta = rng() * Math.PI * 2;
    const y = lerp(-5.6, 5.2, rng());

    positions[i * 3] = Math.cos(theta) * r;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(theta) * r;

    sizes[i] = lerp(0.10, 0.28, rng());
    phases[i] = rng() * Math.PI * 2;

    const c = colors[i % colors.length];
    tints[i * 3] = c.r;
    tints[i * 3 + 1] = c.g;
    tints[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aTint', new THREE.BufferAttribute(tints, 3));

  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    vertexShader: STARDUST_VERTEX,
    fragmentShader: STARDUST_FRAGMENT,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, mat);
  points.renderOrder = 0;
  points.frustumCulled = false;

  return {
    points,
    uniforms,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
