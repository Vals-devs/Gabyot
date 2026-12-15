import * as THREE from 'three';
import type { BotanicalParticleSample } from './createPetalGeometry';
import {
  clamp,
  createRng,
  evalCubicBezier,
  evalCubicBezierTangent,
  lerp,
  smoothstep,
} from './mathUtils';

// Smooth S-curved botanical rose stem descending gracefully from the receptacle
export const STEM_P0 = new THREE.Vector3(0.0, -0.36, 0.0);
export const STEM_P1 = new THREE.Vector3(-0.26, -1.72, 0.16);
export const STEM_P2 = new THREE.Vector3(0.24, -3.28, -0.14);
export const STEM_P3 = new THREE.Vector3(-0.10, -4.85, -0.06);

const COLOR_DEEP_GREEN = new THREE.Color('#198249');
const COLOR_NATURAL_GREEN = new THREE.Color('#34C46F');
const COLOR_BRIGHT_GREEN = new THREE.Color('#5BF094');
const COLOR_HIGHLIGHT_GREEN = new THREE.Color('#9BFFBE');

const R2_G1 = 0.7548776662466927;
const R2_G2 = 0.5698402909980532;

export function evaluateStemPoint(t: number, out = new THREE.Vector3()): THREE.Vector3 {
  return evalCubicBezier(STEM_P0, STEM_P1, STEM_P2, STEM_P3, clamp(t, 0, 1), out);
}

export function evaluateStemRadius(t: number): number {
  // Swollen receptacle hip cradling the base of the rose bloom
  const hipSwelling = Math.exp(-Math.pow((t - 0.025) / 0.036, 2)) * 0.16;
  // Slender graceful botanical stem matching the reference video (00:04 & 00:24)
  const baseRadius = lerp(0.118, 0.088, clamp(t, 0, 1));
  return baseRadius + hipSwelling;
}

export function evaluateStemFrame(t: number): {
  center: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  forward: THREE.Vector3;
} {
  const center = evaluateStemPoint(t, new THREE.Vector3());
  const tangent = evalCubicBezierTangent(
    STEM_P0,
    STEM_P1,
    STEM_P2,
    STEM_P3,
    clamp(t, 0, 1),
    new THREE.Vector3()
  );
  const ref = new THREE.Vector3(0, 0, 1);
  const right = new THREE.Vector3().crossVectors(ref, tangent).normalize();
  const forward = new THREE.Vector3().crossVectors(tangent, right).normalize();
  return { center, tangent, right, forward };
}

/**
 * Generates surface-aligned green SDF multilingual text particles uniformly wrapping
 * the curved rose stem, swollen receptacle hip, and subtle botanical thorns.
 */
export function sampleStemParticles(stemParticleCount: number): BotanicalParticleSample[] {
  const rng = createRng(55109);
  const samples: BotanicalParticleSample[] = [];
  const tmpColor = new THREE.Color();

  const thornCount = 4;
  const particlesPerThorn = 16;
  const thornTotal = thornCount * particlesPerThorn;
  const mainStemCount = stemParticleCount - thornTotal;

  // R2 quasirandom coverage along (t, phi) eliminates horizontal ring banding on the stem
  for (let i = 0; i < mainStemCount; i++) {
    const t = clamp(((i + 0.5) * R2_G1) % 1, 0.004, 0.996);
    const phi = (((i + 0.5) * R2_G2) % 1) * Math.PI * 2;

    const { center, tangent, right, forward } = evaluateStemFrame(t);
    const rad = evaluateStemRadius(t) * (0.98 + rng() * 0.05);

    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);

    const normal = new THREE.Vector3()
      .addScaledVector(right, cosP)
      .addScaledVector(forward, sinP)
      .normalize();

    const pos = center.clone().addScaledVector(normal, rad);

    const circTangent = new THREE.Vector3()
      .addScaledVector(right, -sinP)
      .addScaledVector(forward, cosP)
      .normalize();
    const stemUp = tangent.clone().negate();

    // Gentle organic spiral orientation along the cylindrical stem surface
    const wrapAngle = 0.42 + (rng() - 0.5) * 0.34;
    const textTan = circTangent
      .clone()
      .multiplyScalar(Math.cos(wrapAngle))
      .addScaledVector(stemUp, Math.sin(wrapAngle))
      .normalize();
    const textBitan = new THREE.Vector3().crossVectors(normal, textTan).normalize();

    const lightSide = clamp(normal.x * 0.48 + normal.z * 0.55 + 0.5, 0, 1);
    tmpColor.copy(COLOR_DEEP_GREEN).lerp(COLOR_NATURAL_GREEN, 0.32 + lightSide * 0.52);
    if (lightSide > 0.62) {
      tmpColor.lerp(COLOR_BRIGHT_GREEN, (lightSide - 0.62) * 1.45);
    }
    if (t < 0.09) {
      tmpColor.lerp(COLOR_HIGHLIGHT_GREEN, 0.22);
    }
    tmpColor.offsetHSL((rng() - 0.5) * 0.015, (rng() - 0.5) * 0.05, (rng() - 0.5) * 0.04);

    const ao = clamp(lerp(0.68, 1.14, lightSide) * lerp(1.02, 0.84, t), 0.54, 1.18);
    const size = lerp(0.056, 0.046, t) * (0.86 + rng() * 0.28);
    // Assemble bottom-to-top (t=1 base of stem first -> t=0 top receptacle) matching the rising camera
    const formDelay = clamp((1.0 - t) * 0.30 + rng() * 0.06, 0.01, 0.38);

    samples.push({
      posBud: pos.clone(),
      posBloom: pos,
      tanBud: textTan.clone(),
      bitanBud: textBitan.clone(),
      normBud: normal.clone(),
      tanBloom: textTan,
      bitanBloom: textBitan,
      normBloom: normal,
      color: tmpColor.clone(),
      ao,
      size,
      formDelay,
      bloomDelay: 0.3,
      opacity: 0.94,
      kind: 1,
      rimWeight: clamp(lightSide * 0.55, 0, 0.65),
    });
  }

  // 4 subtle curved rose thorns along the stem
  const thornNodes = [
    { t: 0.20, phi: 0.45 },
    { t: 0.40, phi: 3.50 },
    { t: 0.60, phi: 1.05 },
    { t: 0.80, phi: 4.15 },
  ];

  for (const node of thornNodes) {
    const { center, tangent, right, forward } = evaluateStemFrame(node.t);
    const stemR = evaluateStemRadius(node.t);
    const dirOut = new THREE.Vector3()
      .addScaledVector(right, Math.cos(node.phi))
      .addScaledVector(forward, Math.sin(node.phi))
      .normalize();
    const stemDown = tangent.clone();
    const side = new THREE.Vector3().crossVectors(dirOut, stemDown).normalize();

    for (let i = 0; i < particlesPerThorn; i++) {
      const s = (i + 0.5) / particlesPerThorn;
      const reach = stemR + s * 0.20;
      const hookDrop = s * s * 0.09;
      const spread = (1 - s) * 0.04 * ((i % 2 === 0 ? 1 : -1) * 0.7 + (rng() - 0.5) * 0.45);

      const pos = center
        .clone()
        .addScaledVector(dirOut, reach)
        .addScaledVector(stemDown, hookDrop)
        .addScaledVector(side, spread);

      const normal = dirOut.clone().addScaledVector(side, spread * 4).normalize();
      const textTan = dirOut.clone().addScaledVector(stemDown, 0.35).normalize();
      const textBitan = new THREE.Vector3().crossVectors(normal, textTan).normalize();

      tmpColor.copy(COLOR_DEEP_GREEN).lerp(COLOR_BRIGHT_GREEN, s * 0.78);

      samples.push({
        posBud: pos.clone(),
        posBloom: pos,
        tanBud: textTan.clone(),
        bitanBud: textBitan.clone(),
        normBud: normal.clone(),
        tanBloom: textTan,
        bitanBloom: textBitan,
        normBloom: normal,
        color: tmpColor.clone(),
        ao: lerp(0.75, 1.08, s),
        size: lerp(0.046, 0.032, s),
        formDelay: clamp((1.0 - node.t) * 0.30 + 0.04, 0.04, 0.38),
        bloomDelay: 0.35,
        opacity: 0.92,
        kind: 1,
        rimWeight: s * 0.55,
      });
    }
  }

  return samples;
}

/**
 * Generates 5 pointed botanical green calyx sepals cradling the base of the rose bloom.
 */
export function sampleCalyxSepalParticles(totalSepalParticles: number): BotanicalParticleSample[] {
  const rng = createRng(77213);
  const sepalCount = 5;
  const perSepal = Math.floor(totalSepalParticles / sepalCount);
  const samples: BotanicalParticleSample[] = [];
  const tmpColor = new THREE.Color();

  for (let sIdx = 0; sIdx < sepalCount; sIdx++) {
    const count =
      sIdx === sepalCount - 1
        ? totalSepalParticles - perSepal * (sepalCount - 1)
        : perSepal;

    const azimuth = (sIdx / sepalCount) * Math.PI * 2 + 0.32 + (rng() - 0.5) * 0.14;
    const length = 0.72 + rng() * 0.14;
    const maxWidth = 0.24 + rng() * 0.03;

    const evalSepal = (u: number, v: number, bloom: number, out = new THREE.Vector3()): THREE.Vector3 => {
      const widthEnv =
        Math.pow(Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 0.99), 0.65)), 0.82) *
        (1 - v * 0.32);
      const halfW = maxWidth * widthEnv;

      const baseAngle = lerp(0.32, 1.24, bloom);
      const curveAngle = baseAngle + v * lerp(0.14, 0.50, bloom);

      const r = 0.28 + v * length * Math.sin(curveAngle);
      const y = -0.34 + v * length * Math.cos(curveAngle) - v * v * lerp(0.02, 0.14, bloom);

      const arcOffset = (u * halfW) / Math.max(0.28, r);
      const theta = azimuth + arcOffset;
      const cup = (1 - u * u) * 0.045 * (1 - v);

      return out.set(Math.cos(theta) * (r + cup), y, Math.sin(theta) * (r + cup));
    };

    const evalFrame = (u: number, v: number, bloom: number) => {
      const eps = 0.015;
      const p = evalSepal(u, v, bloom, new THREE.Vector3());
      const pu0 = evalSepal(clamp(u - eps, -1, 1), v, bloom, new THREE.Vector3());
      const pu1 = evalSepal(clamp(u + eps, -1, 1), v, bloom, new THREE.Vector3());
      const pv0 = evalSepal(u, clamp(v - eps, 0.01, 0.99), bloom, new THREE.Vector3());
      const pv1 = evalSepal(u, clamp(v + eps, 0.01, 0.99), bloom, new THREE.Vector3());
      const tan = pu1.sub(pu0).normalize();
      const bitan = pv1.sub(pv0).normalize();
      const norm = new THREE.Vector3().crossVectors(bitan, tan).normalize();
      if (norm.x * p.x + norm.z * p.z < 0) norm.negate();
      const orthoBitan = new THREE.Vector3().crossVectors(norm, tan).normalize();
      return { pos: p, tan, bitan: orthoBitan, norm };
    };

    for (let i = 0; i < count; i++) {
      const v = clamp(((i + 0.5) * R2_G1) % 1 * 0.92 + 0.04, 0.04, 0.96);
      const isMidrib = i % 5 === 0;
      const u = isMidrib ? (rng() - 0.5) * 0.12 : (((i + 0.5) * R2_G2) % 1 * 2 - 1) * 0.92;

      const bud = evalFrame(u, v, 0);
      const bloom = evalFrame(u, v, 1);

      tmpColor.copy(COLOR_DEEP_GREEN).lerp(COLOR_NATURAL_GREEN, smoothstep(0.05, 0.65, v));
      if (isMidrib || v > 0.72) tmpColor.lerp(COLOR_BRIGHT_GREEN, 0.55);
      if (v > 0.85) tmpColor.lerp(COLOR_HIGHLIGHT_GREEN, 0.45);

      samples.push({
        posBud: bud.pos,
        posBloom: bloom.pos,
        tanBud: bud.tan,
        bitanBud: bud.bitan,
        normBud: bud.norm,
        tanBloom: bloom.tan,
        bitanBloom: bloom.bitan,
        normBloom: bloom.norm,
        color: tmpColor.clone(),
        ao: lerp(0.72, 1.08, v),
        size: lerp(0.054, 0.038, v) * (0.88 + rng() * 0.24),
        formDelay: clamp(0.28 + v * 0.10 + rng() * 0.05, 0.26, 0.46),
        bloomDelay: 0.46 + sIdx * 0.03,
        opacity: 0.94,
        kind: 3,
        rimWeight: isMidrib ? 0.68 : v * 0.48,
      });
    }
  }

  return samples;
}

/**
 * Builds a smooth volumetric 3D tubular surface mesh for the curved stem & swollen receptacle hip
 * so the stem has lush, natural botanical volume behind the green SDF multilingual words.
 */
export function createStemSurfaceGeometry(): THREE.BufferGeometry {
  const segLen = 40;
  const segRad = 14;
  const vertCount = (segLen + 1) * (segRad + 1);
  const idxCount = segLen * segRad * 6;

  const posArr = new Float32Array(vertCount * 3);
  const normArr = new Float32Array(vertCount * 3);
  const colArr = new Float32Array(vertCount * 3);
  const metaArr = new Float32Array(vertCount * 3);
  const indices = new Uint32Array(idxCount);

  const tmpCol = new THREE.Color();
  let vCursor = 0;

  for (let il = 0; il <= segLen; il++) {
    const t = il / segLen;
    const { center, right, forward } = evaluateStemFrame(t);
    const rad = evaluateStemRadius(t) * 0.94;

    for (let ir = 0; ir <= segRad; ir++) {
      const phi = (ir / segRad) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      const nx = right.x * cosP + forward.x * sinP;
      const ny = right.y * cosP + forward.y * sinP;
      const nz = right.z * cosP + forward.z * sinP;

      const o3 = vCursor * 3;
      posArr[o3] = center.x + nx * rad;
      posArr[o3 + 1] = center.y + ny * rad;
      posArr[o3 + 2] = center.z + nz * rad;

      normArr[o3] = nx;
      normArr[o3 + 1] = ny;
      normArr[o3 + 2] = nz;

      tmpCol.copy(COLOR_DEEP_GREEN).lerp(COLOR_NATURAL_GREEN, 0.35 + (1 - t) * 0.25);
      colArr[o3] = tmpCol.r;
      colArr[o3 + 1] = tmpCol.g;
      colArr[o3 + 2] = tmpCol.b;

      metaArr[o3] = 0.35; // bloomDelay
      metaArr[o3 + 1] = lerp(0.85, 0.65, t); // ao
      metaArr[o3 + 2] = 0.25; // rimWeight
      vCursor++;
    }
  }

  let iCursor = 0;
  for (let il = 0; il < segLen; il++) {
    for (let ir = 0; ir < segRad; ir++) {
      const a = il * (segRad + 1) + ir;
      const b = a + 1;
      const c = a + (segRad + 1);
      const d = c + 1;
      indices[iCursor++] = a;
      indices[iCursor++] = c;
      indices[iCursor++] = b;
      indices[iCursor++] = b;
      indices[iCursor++] = c;
      indices[iCursor++] = d;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('aPosBud', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('aPosBloom', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('aNormBud', new THREE.BufferAttribute(normArr, 3));
  geo.setAttribute('aNormBloom', new THREE.BufferAttribute(normArr, 3));
  geo.setAttribute('aSurfColor', new THREE.BufferAttribute(colArr, 3));
  geo.setAttribute('aSurfMeta', new THREE.BufferAttribute(metaArr, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}
