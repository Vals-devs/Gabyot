import * as THREE from 'three';
import { LANGUAGE_COUNT } from '../data/languages';
import { createRng, lerp } from '../geometry/mathUtils';
import type { TextAtlasResult } from './createTextAtlas';

export interface AmbientTypographyBundle {
  mesh: THREE.Mesh;
  uniforms: {
    [uniform: string]: THREE.IUniform<unknown>;
    uAtlas: THREE.IUniform<THREE.Texture>;
    uAtlasGrid: THREE.IUniform<THREE.Vector2>;
    uTime: THREE.IUniform<number>;
    uOpacity: THREE.IUniform<number>;
    uMotion: THREE.IUniform<number>;
  };
  dispose: () => void;
}

const AMBIENT_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aOrbitOrigin; // x: radius, y: baseY, z: baseAzimuth
  attribute vec4 aFloatMeta;   // x: glyphIndex, y: size, z: opacity, w: seed
  attribute vec3 aFloatColor;

  uniform float uTime;
  uniform float uOpacity;
  uniform float uMotion;

  varying vec2 vUv;
  varying float vGlyphIndex;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vCamDist;

  void main() {
    vUv = uv;
    vGlyphIndex = aFloatMeta.x;
    vColor = aFloatColor;

    float baseRadius = aOrbitOrigin.x;
    float baseY = aOrbitOrigin.y;
    float baseAz = aOrbitOrigin.z;
    float quadH = aFloatMeta.y;
    float baseOpacity = aFloatMeta.z;
    float seed = aFloatMeta.w;

    float phase = seed * 62.8318;
    // Graceful, slow orbital & vertical drift around the rose (never distracting)
    float orbitSpeed = mix(0.025, 0.065, fract(seed * 3.7)) * (seed > 0.5 ? 1.0 : -1.0);
    float az = baseAz + uTime * orbitSpeed * (0.35 + 0.65 * uMotion);
    float r = baseRadius + sin(uTime * 0.28 + phase) * 0.24 * uMotion;
    float y = baseY + sin(uTime * 0.34 + phase * 0.7) * 0.28 * uMotion;

    vec3 centerPos = vec3(cos(az) * r, y, sin(az) * r);

    // Camera-facing billboard vectors so floating multilingual phrases stay readable from every 360-deg angle
    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);

    // Subtle poetic tilt
    float tilt = sin(uTime * 0.22 + phase) * 0.06;
    float ct = cos(tilt);
    float st = sin(tilt);
    vec3 rVec = camRight * ct + camUp * st;
    vec3 uVec = -camRight * st + camUp * ct;

    float quadW = quadH * 2.0;
    vec3 worldPos = centerPos + rVec * (position.x * quadW) + uVec * (position.y * quadH);

    // Distance fade prevents any floating phrase from intruding on close-up macro shots
    float camDist = length(cameraPosition - centerPos);
    float nearFade = smoothstep(3.2, 5.8, camDist);
    float farFade = 1.0 - smoothstep(18.0, 27.0, camDist);

    // Exclude center screen corridor right in front of the rose so the flower remains completely unobstructed
    vec4 clipCenter = projectionMatrix * viewMatrix * vec4(centerPos, 1.0);
    vec2 ndc = clipCenter.xy / max(0.001, clipCenter.w);
    // Keep foreground floating phrases cleanly cleared from the rose silhouette so they surround
    // the bloom gracefully without crossing over the petals
    float isForeground = step(camDist, length(cameraPosition - vec3(0.0, 0.4, 0.0)) + 0.8);
    float centerClear = mix(1.0, smoothstep(0.55, 0.92, length(ndc * vec2(1.0, 1.15))), isForeground);

    // Gentle poetic breathing luminescence
    float breath = 0.62 + 0.38 * sin(uTime * 0.52 + phase * 0.4);

    vCamDist = camDist;
    vAlpha = baseOpacity * uOpacity * nearFade * farFade * centerClear * breath;

    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

const AMBIENT_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform vec2 uAtlasGrid;

  varying vec2 vUv;
  varying float vGlyphIndex;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vCamDist;

  void main() {
    if (vAlpha < 0.008) discard;

    float localU = clamp(vUv.x, 0.02, 0.98);
    float localV = clamp(1.0 - vUv.y, 0.03, 0.97);

    float idx = floor(vGlyphIndex + 0.5);
    float col = mod(idx, uAtlasGrid.x);
    float row = floor(idx / uAtlasGrid.x);
    vec2 cellUv = (vec2(col, row) + vec2(localU, localV)) / uAtlasGrid;

    float sdf = texture2D(uAtlas, cellUv).a;
    // Soft dreamy optical depth-of-field edge for surrounding ambient typography
    float dofSoftness = mix(0.025, 0.085, smoothstep(7.0, 19.0, vCamDist));
    float fw = fwidth(sdf);
    float aa = clamp(max(fw * 0.9, dofSoftness), 0.02, 0.18);
    float mask = smoothstep(0.495 - aa, 0.495 + aa, sdf);

    if (mask < 0.02) discard;

    gl_FragColor = vec4(vColor, mask * vAlpha);
  }
`;

/**
 * Builds a single-draw-call GPU instanced halo of 88 large, soft, floating multilingual
 * phrases surrounding the 3D rose in cinematic parallax depth using the shared SDF atlas.
 */
export function createAmbientTypography(atlas: TextAtlasResult): AmbientTypographyBundle {
  const count = 117;
  const rng = createRng(1172026);

  const baseQuad = new THREE.PlaneGeometry(1, 1, 1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = baseQuad.index;
  geometry.attributes.position = baseQuad.attributes.position;
  geometry.attributes.uv = baseQuad.attributes.uv;
  geometry.instanceCount = count;

  const aOrbitOrigin = new Float32Array(count * 3);
  const aFloatMeta = new Float32Array(count * 4);
  const aFloatColor = new Float32Array(count * 3);

  const palette = [
    new THREE.Color('#FFD0E3'),
    new THREE.Color('#FFB0D0'),
    new THREE.Color('#F58AB9'),
    new THREE.Color('#E968A2'),
    new THREE.Color('#FFE2EE'),
  ];

  const goldenAngle = 2.399963229728653;

  for (let i = 0; i < count; i++) {
    // Stratify evenly around 360 degrees & vertical space well outside the rose radius (~2.1)
    const t = i / count;
    const isOuterLayer = i % 2 === 0;
    const radius = isOuterLayer
      ? lerp(6.0, 11.2, rng())
      : lerp(3.8, 6.2, rng());

    // Span gracefully from upper bloom aura down past the veined leaves
    const baseY = lerp(-4.3, 3.8, (t + (rng() - 0.5) * 0.14 + 1) % 1);
    const baseAz = i * goldenAngle + (rng() - 0.5) * 0.35;

    // Showcase diverse scripts across the 117 languages (prioritizing iconic recognizable phrases first)
    const glyphIndex = Math.floor((i * 117) / count) % LANGUAGE_COUNT;
    const scaleBoost = atlas.scaleBoosts[glyphIndex] ?? 1.0;

    // Large, readable cinematic ambient phrases surrounding the rose
    const size = lerp(0.32, 0.58, rng()) * (isOuterLayer ? 1.15 : 0.92) * scaleBoost;
    const opacity = isOuterLayer ? lerp(0.11, 0.21, rng()) : lerp(0.18, 0.32, rng());

    const col = palette[i % palette.length];

    const i3 = i * 3;
    const i4 = i * 4;

    aOrbitOrigin[i3] = radius;
    aOrbitOrigin[i3 + 1] = baseY;
    aOrbitOrigin[i3 + 2] = baseAz;

    aFloatMeta[i4] = glyphIndex;
    aFloatMeta[i4 + 1] = size;
    aFloatMeta[i4 + 2] = opacity;
    aFloatMeta[i4 + 3] = rng();

    aFloatColor[i3] = col.r;
    aFloatColor[i3 + 1] = col.g;
    aFloatColor[i3 + 2] = col.b;
  }

  geometry.setAttribute('aOrbitOrigin', new THREE.InstancedBufferAttribute(aOrbitOrigin, 3));
  geometry.setAttribute('aFloatMeta', new THREE.InstancedBufferAttribute(aFloatMeta, 4));
  geometry.setAttribute('aFloatColor', new THREE.InstancedBufferAttribute(aFloatColor, 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.4, 0), 16.0);

  baseQuad.dispose();

  const uniforms: AmbientTypographyBundle['uniforms'] = {
    uAtlas: { value: atlas.texture },
    uAtlasGrid: { value: new THREE.Vector2(atlas.cols, atlas.rows) },
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uMotion: { value: 1 },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: AMBIENT_VERTEX_SHADER,
    fragmentShader: AMBIENT_FRAGMENT_SHADER,
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;

  return {
    mesh,
    uniforms,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
