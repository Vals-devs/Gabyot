import * as THREE from 'three';
import { clamp, createRng, lerp, organicWave2D, smoothstep } from './mathUtils';

export type ParticleKind = 0 | 1 | 2 | 3; // 0 = petal, 1 = stem, 2 = leaf, 3 = sepal/stamen

export interface BotanicalParticleSample {
  /** Tight tall egg-bud (pre-bloom, 0-4s) 3D position */
  posBud: THREE.Vector3;
  /** Lush wide full-bloom (6-29s) 3D position */
  posBloom: THREE.Vector3;
  tanBud: THREE.Vector3;
  bitanBud: THREE.Vector3;
  normBud: THREE.Vector3;
  tanBloom: THREE.Vector3;
  bitanBloom: THREE.Vector3;
  normBloom: THREE.Vector3;
  color: THREE.Color;
  ao: number;
  size: number;
  /** Formation stagger [0, 1] — ~30% already glow inside the initial bud core at t=0 */
  formDelay: number;
  /** Bloom stagger [0, 1] — inner unfolds smoothly -> middle -> outer petals spread wide */
  bloomDelay: number;
  opacity: number;
  kind: ParticleKind;
  rimWeight: number;
}

export interface PetalSpec {
  index: number;
  layer: 0 | 1 | 2 | 3;
  maturity: number;
  azimuth: number;
  baseRadius: number;
  baseY: number;
  length: number;
  maxWidth: number;
  cupDepth: number;
  budTilt: number;
  bloomTilt: number;
  bellyOutBud: number;
  bellyOutBloom: number;
  lipCurlBud: number;
  lipCurlBloom: number;
  lipDropBloom: number;
  spiralRoll: number;
  twist: number;
  waveAmp: number;
  asymmetry: number;
  seed: number;
  bloomDelay: number;
  particleCount: number;
}

const GOLDEN_ANGLE = 2.399963229728653;

// Ethereal luminous translucent pink palette matching reference video (00:06 - 00:24)
const C_HEART_ROSE = new THREE.Color('#D94B8E');
const C_VIBRANT_PINK = new THREE.Color('#F26AA8');
const C_SOFT_ROSE = new THREE.Color('#FF8CC2');
const C_BLUSH_PINK = new THREE.Color('#FFB2D8');
const C_PALE_SILK = new THREE.Color('#FFD6EB');
const C_IVORY_GLOW = new THREE.Color('#FFEBF5');
const C_STAMEN_EMERALD = new THREE.Color('#45F096');
const C_STAMEN_MINT = new THREE.Color('#9BFFCA');

function cubic1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return mt2 * mt * p0 + 3 * mt2 * t * p1 + 3 * mt * t2 * p2 + t2 * t * p3;
}

/**
 * Broad rounded peony/garden-rose petal silhouette matching the reference video:
 * smooth narrow claw -> wide velvety rounded belly -> soft broad arched upper edge.
 */
function petalWidthFactor(v: number): number {
  const vc = clamp(v, 0.001, 0.999);
  const arch = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(vc, 1.32))), 0.54);
  return 0.16 + 0.84 * arch;
}

/**
 * Builds 38 wide, ruffled, translucent garden-rose petals across 4 progressive layers
 * that morph smoothly from the tall upright egg-shaped bud (00:00-00:04) into the
 * lush, wide, glowing open pink rose (00:06-00:24).
 */
export function buildPetalSpecs(totalPetalParticles: number): PetalSpec[] {
  const rng = createRng(2026117);
  const specs: PetalSpec[] = [];
  const weights: number[] = [];

  const layerDefs: Array<{
    layer: 0 | 1 | 2 | 3;
    count: number;
    rBase: number;
    yBase: number;
    lenBase: number;
    widthBase: number;
    cupBase: number;
    budTilt: number;
    bloomTilt: number;
    bellyBloom: number;
    lipCurlBloom: number;
    lipDrop: number;
    spiralRoll: number;
    waveAmp: number;
    bloomDelayBase: number;
  }> = [
    // LAYER A — INNER SPIRAL HEART (8 petals, balanced 360-deg golden spiral)
    {
      layer: 0,
      count: 8,
      rBase: 0.14,
      yBase: 0.18,
      lenBase: 1.72,
      widthBase: 1.08,
      cupBase: 0.40,
      budTilt: 0.06,
      bloomTilt: 0.24,
      bellyBloom: 0.24,
      lipCurlBloom: 0.12,
      lipDrop: 0.04,
      spiralRoll: 0.30,
      waveAmp: 0.022,
      bloomDelayBase: 0.06,
    },
    // LAYER B — INNER-MIDDLE CUP (9 petals, uniform balanced ring elevation & opening)
    {
      layer: 1,
      count: 9,
      rBase: 0.32,
      yBase: 0.08,
      lenBase: 2.08,
      widthBase: 1.62,
      cupBase: 0.46,
      budTilt: 0.13,
      bloomTilt: 0.46,
      bellyBloom: 0.36,
      lipCurlBloom: 0.24,
      lipDrop: 0.09,
      spiralRoll: 0.14,
      waveAmp: 0.038,
      bloomDelayBase: 0.20,
    },
    // LAYER C — OUTER-MIDDLE RUFFLED CUP (10 petals, symmetrical lush garden rose cup)
    {
      layer: 2,
      count: 10,
      rBase: 0.48,
      yBase: -0.02,
      lenBase: 2.26,
      widthBase: 2.04,
      cupBase: 0.44,
      budTilt: 0.20,
      bloomTilt: 0.70,
      bellyBloom: 0.44,
      lipCurlBloom: 0.32,
      lipDrop: 0.14,
      spiralRoll: 0.05,
      waveAmp: 0.056,
      bloomDelayBase: 0.34,
    },
    // LAYER D — WIDE BALANCED OUTER PETALS (11 petals, graceful outward curve, never drooping onto stem)
    {
      layer: 3,
      count: 11,
      rBase: 0.62,
      yBase: -0.10,
      lenBase: 2.32,
      widthBase: 2.34,
      cupBase: 0.38,
      budTilt: 0.28,
      bloomTilt: 0.92,
      bellyBloom: 0.46,
      lipCurlBloom: 0.38,
      lipDrop: 0.18,
      spiralRoll: 0.0,
      waveAmp: 0.072,
      bloomDelayBase: 0.48,
    },
  ];

  const totalPetals = layerDefs.reduce((s, d) => s + d.count, 0);
  let globalIdx = 0;

  for (const def of layerDefs) {
    for (let j = 0; j < def.count; j++) {
      const p = globalIdx / (totalPetals - 1);

      // True botanical golden-angle phyllotaxis distributes every petal evenly around 360 degrees
      // so left, right, front, and back are ALWAYS naturally balanced and never lopsided!
      const azimuth = globalIdx * GOLDEN_ANGLE + (rng() - 0.5) * 0.09;

      // Subtle, zero-mean organic variation around each tier's balanced baseline (no lopsided drift!)
      const baseRadius = def.rBase + (rng() - 0.5) * 0.045;
      const baseY = def.yBase + (rng() - 0.5) * 0.04;
      const length = def.lenBase * (0.95 + rng() * 0.10);
      const maxWidth = def.widthBase * (0.94 + rng() * 0.12);
      const cupDepth = def.cupBase * (0.93 + rng() * 0.14);

      const budTilt = def.budTilt + (rng() - 0.5) * 0.035;
      const bloomTilt = def.bloomTilt + (rng() - 0.5) * 0.075;

      const bellyOutBud = lerp(0.16, 0.32, p) * (0.94 + rng() * 0.12);
      const bellyOutBloom = def.bellyBloom * (0.93 + rng() * 0.14);

      const lipCurlBud = lerp(-0.08, -0.13, p);
      const lipCurlBloom = def.lipCurlBloom * (0.90 + rng() * 0.20);
      const lipDropBloom = def.lipDrop * (0.90 + rng() * 0.20);

      const bloomDelay = clamp(def.bloomDelayBase + (rng() - 0.5) * 0.10, 0, 0.60);

      weights.push(length * maxWidth);

      specs.push({
        index: globalIdx,
        layer: def.layer,
        maturity: p,
        azimuth,
        baseRadius,
        baseY,
        length,
        maxWidth,
        cupDepth,
        budTilt,
        bloomTilt,
        bellyOutBud,
        bellyOutBloom,
        lipCurlBud,
        lipCurlBloom,
        lipDropBloom,
        spiralRoll: def.spiralRoll * (0.88 + rng() * 0.24),
        twist: (rng() - 0.5) * 0.10,
        waveAmp: def.waveAmp * (0.82 + rng() * 0.36),
        asymmetry: (rng() - 0.5) * 0.10,
        seed: rng() * 100.0,
        bloomDelay,
        particleCount: 0,
      });

      globalIdx++;
    }
  }

  const weightSum = weights.reduce((acc, w) => acc + w, 0);
  let assigned = 0;
  for (let i = 0; i < specs.length; i++) {
    const raw = Math.max(200, Math.round((weights[i] / weightSum) * totalPetalParticles));
    specs[i].particleCount = raw;
    assigned += raw;
  }

  let diff = totalPetalParticles - assigned;
  let idx = specs.length - 1;
  while (diff !== 0) {
    const step = diff > 0 ? 1 : -1;
    specs[idx].particleCount += step;
    diff -= step;
    idx = (idx - 1 + specs.length) % specs.length;
  }

  return specs;
}

/**
 * Evaluates a point on an individual sculpted 3D Bézier garden-rose petal.
 */
export function evaluatePetalPoint(
  spec: PetalSpec,
  u: number,
  v: number,
  bloom: number,
  out = new THREE.Vector3()
): THREE.Vector3 {
  const uc = clamp(u, -1, 1);
  const vc = clamp(v, 0.001, 0.999);
  const u2 = uc * uc;

  const wEnv = petalWidthFactor(vc);
  const asym = 1.0 + spec.asymmetry * uc * smoothstep(0.15, 0.85, vc);
  // Bud is slightly narrower and taller; bloom widens into lush rounded peony petals
  const halfW = spec.maxWidth * 0.5 * wEnv * asym * lerp(0.76, 1.06, bloom);

  // Softly rounded upper arch (smooth lush contour matching 00:18 - 00:24)
  const topRoundDrop = 0.14 * spec.length * u2 * smoothstep(0.50, 1.0, vc) * wEnv;

  const tilt = lerp(spec.budTilt, spec.bloomTilt, bloom);
  const bellyOut = lerp(spec.bellyOutBud, spec.bellyOutBloom, bloom);
  const lipCurl = lerp(spec.lipCurlBud, spec.lipCurlBloom, bloom);
  const lipDrop = spec.lipDropBloom * bloom;

  // Tall egg-bud spine -> wide lush cupped garden-rose spine
  const lenScale = lerp(1.06, 1.0, bloom);
  const zSpine = cubic1D(
    0.0,
    bellyOut * 1.05,
    bellyOut * 0.62 + lipCurl * 0.20,
    bellyOut * 0.30 + lipCurl,
    vc
  );
  const ySpine = cubic1D(
    0.0,
    spec.length * lenScale * 0.36,
    spec.length * lenScale * 0.78,
    spec.length * lenScale - lipDrop,
    vc
  );

  // Lush transverse spoon-cupping around the flower center
  const cupStrength = spec.cupDepth * lerp(1.18, 0.94, bloom) * Math.sin(Math.PI * Math.pow(vc, 0.82));
  const arcAngle = uc * Math.min(1.42, (halfW / Math.max(0.42, spec.baseRadius + 0.52)) * 0.92);
  const localX = halfW * uc * (1.0 - 0.14 * Math.abs(arcAngle));
  const cupZ = cupStrength * (1.0 - u2) - cupStrength * 0.68 * u2;

  // Delicate ruffled recurved upper rim
  const lipT = smoothstep(0.58, 1.0, vc);
  const lipOutZ = lipCurl * 0.52 * lipT * lipT * (0.65 + 0.45 * u2);
  const lipRollY = -lipDrop * 0.42 * lipT * lipT * (0.45 + 0.55 * u2);

  // Organic silky petal ruffle along outer margins (especially visible in 00:18-00:22)
  const ruffleWave =
    (organicWave2D(uc * 1.9, vc * 1.3, spec.seed) * 0.7 +
      Math.sin(uc * 5.2 + spec.seed) * 0.3) *
    spec.waveAmp *
    smoothstep(0.32, 1.0, vc) *
    lerp(0.35, 1.0, bloom);

  const px = localX;
  const py = ySpine - topRoundDrop + lipRollY + ruffleWave * 0.25;
  const pz = zSpine + cupZ + lipOutZ + ruffleWave;

  const rollAngle = spec.spiralRoll * (1.0 - 0.35 * bloom) + spec.twist * vc;
  const cr = Math.cos(rollAngle);
  const sr = Math.sin(rollAngle);
  const rx = px * cr - py * sr * 0.32;
  const ry0 = px * sr * 0.20 + py;
  const rz0 = pz;

  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const radialZ = spec.baseRadius * lerp(0.82, 1.05, bloom) + rz0 * ct + ry0 * st;
  const worldY = spec.baseY - rz0 * st + ry0 * ct;

  const ca = Math.cos(spec.azimuth);
  const sa = Math.sin(spec.azimuth);
  const worldX = ca * radialZ - sa * rx;
  const worldZ = sa * radialZ + ca * rx;

  return out.set(worldX, worldY, worldZ);
}

export function evaluatePetalFrame(
  spec: PetalSpec,
  u: number,
  v: number,
  bloom: number
): {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  bitangent: THREE.Vector3;
  normal: THREE.Vector3;
} {
  const epsU = 0.012;
  const epsV = 0.008;
  const u0 = clamp(u - epsU, -0.994, 0.994);
  const u1 = clamp(u + epsU, -0.994, 0.994);
  const v0 = clamp(v - epsV, 0.005, 0.995);
  const v1 = clamp(v + epsV, 0.005, 0.995);

  const pos = evaluatePetalPoint(spec, u, v, bloom, new THREE.Vector3());
  const pU0 = evaluatePetalPoint(spec, u0, v, bloom, new THREE.Vector3());
  const pU1 = evaluatePetalPoint(spec, u1, v, bloom, new THREE.Vector3());
  const pV0 = evaluatePetalPoint(spec, u, v0, bloom, new THREE.Vector3());
  const pV1 = evaluatePetalPoint(spec, u, v1, bloom, new THREE.Vector3());

  const tangent = pU1.sub(pU0).normalize();
  const bitangentRaw = pV1.sub(pV0).normalize();

  const normal = new THREE.Vector3().crossVectors(tangent, bitangentRaw).normalize();
  const radialOut = new THREE.Vector3(pos.x, 0, pos.z);
  if (radialOut.lengthSq() > 1e-4 && normal.dot(radialOut) < 0) {
    normal.negate();
  }

  let bitangent = new THREE.Vector3().crossVectors(normal, tangent).normalize();
  if (bitangent.dot(bitangentRaw) < 0) {
    bitangent.negate();
    tangent.negate();
  }
  if (bitangent.y < -0.25) {
    bitangent.negate();
    tangent.negate();
  }

  return { pos, tangent, bitangent, normal };
}

function evaluatePetalColor(
  spec: PetalSpec,
  u: number,
  v: number,
  isRim: boolean,
  out: THREE.Color
): THREE.Color {
  const lipGlow = smoothstep(0.62, 0.98, v);
  const outerFace = smoothstep(0.18, 0.82, v);
  const edgeHighlight = smoothstep(0.60, 0.98, Math.abs(u)) * smoothstep(0.35, 0.95, v);

  // Luminous pastel-to-vibrant pink rose glow matching reference stills 00:06 - 00:24
  if (spec.layer === 0) {
    out.copy(C_HEART_ROSE).lerp(C_VIBRANT_PINK, outerFace * 0.85);
    out.lerp(C_SOFT_ROSE, lipGlow * 0.72);
    if (isRim) out.lerp(C_BLUSH_PINK, 0.4);
  } else if (spec.layer === 1) {
    out.copy(C_HEART_ROSE).lerp(C_VIBRANT_PINK, smoothstep(0.05, 0.38, v));
    out.lerp(C_SOFT_ROSE, smoothstep(0.28, 0.76, v));
    out.lerp(C_BLUSH_PINK, lipGlow * 0.75);
  } else if (spec.layer === 2) {
    out.copy(C_VIBRANT_PINK).lerp(C_SOFT_ROSE, smoothstep(0.06, 0.42, v));
    out.lerp(C_BLUSH_PINK, smoothstep(0.32, 0.78, v));
    out.lerp(C_PALE_SILK, lipGlow * 0.72 + edgeHighlight * 0.24);
  } else {
    out.copy(C_SOFT_ROSE).lerp(C_BLUSH_PINK, smoothstep(0.08, 0.46, v));
    out.lerp(C_PALE_SILK, smoothstep(0.38, 0.82, v));
    out.lerp(C_IVORY_GLOW, clamp(lipGlow * 0.65 + edgeHighlight * 0.25, 0, 0.75));
  }

  return out;
}

/**
 * Distributes multilingual SDF text particles in CLEAN, NON-OVERLAPPING CURVED
 * CALLIGRAPHIC ROWS along every petal's 2D Bézier surface—recreating the crystal-clear,
 * book-like legible rows of phrases seen in the reference macro shots (00:10 - 00:14)
 * while blending into a gossamer luminous pink tapestry at full-flower distance!
 */
export function sampleRosePetalParticles(
  specs: PetalSpec[]
): BotanicalParticleSample[] {
  const rng = createRng(99401);
  const samples: BotanicalParticleSample[] = [];
  const tmpColor = new THREE.Color();

  for (const spec of specs) {
    const count = spec.particleCount;

    // Calculate clean non-overlapping grid of curved calligraphic lines on this petal:
    // Each word quad is ~2:1 wide, so rows > cols gives crisp breathing space between phrases!
    const aspectRatio = spec.length / Math.max(0.5, spec.maxWidth);
    const rows = Math.max(14, Math.round(Math.sqrt(count * aspectRatio * 1.45)));

    // Precompute row capacities proportional to exact petal width W(v) so words never collide!
    const rowWidths: number[] = [];
    let widthSum = 0;
    for (let r = 0; r < rows; r++) {
      const vRow = lerp(0.07, 0.96, (r + 0.5) / rows);
      const w = petalWidthFactor(vRow);
      rowWidths.push(w);
      widthSum += w;
    }

    let placed = 0;
    for (let r = 0; r < rows && placed < count; r++) {
      const vRow = lerp(0.07, 0.96, (r + 0.5) / rows);
      const isLastRow = r === rows - 1;
      const remaining = count - placed;
      const targetCols = isLastRow
        ? remaining
        : Math.max(2, Math.min(remaining, Math.round((rowWidths[r] / widthSum) * count)));

      // Alternate slight brick-stagger between rows so phrases interleave gracefully like real typography
      const brickOffset = (r % 2 === 0 ? 0.0 : 0.35 / Math.max(2, targetCols));

      // Compute physical arc length of this row to size words cleanly WITHOUT overlapping neighbors!
      const pLeft = evaluatePetalPoint(spec, -0.92, vRow, 1.0, new THREE.Vector3());
      const pMid = evaluatePetalPoint(spec, 0.0, vRow, 1.0, new THREE.Vector3());
      const pRight = evaluatePetalPoint(spec, 0.92, vRow, 1.0, new THREE.Vector3());
      const rowPhysicalWidth = pLeft.distanceTo(pMid) + pMid.distanceTo(pRight);
      const rowStepV = (spec.length * 0.89) / rows;

      // Guarantee each word fits cleanly inside its (colStep x rowStep) typographic cell!
      const maxQuadW = (rowPhysicalWidth / Math.max(1.5, targetCols)) * 0.94;
      const maxQuadH = Math.min(rowStepV * 0.88, maxQuadW * 0.5);
      const cleanSize = clamp(maxQuadH, 0.036, 0.082);

      for (let c = 0; c < targetCols && placed < count; c++) {
        placed++;
        const frac = (c + 0.5) / targetCols + brickOffset;
        const u = clamp((frac * 2 - 1) * 0.92, -0.95, 0.95);
        // Tiny gentle vertical organic variance (keeps calligraphic rows ultra-clean in macro!)
        const v = clamp(vRow + (rng() - 0.5) * (0.14 / rows), 0.05, 0.975);
        const isRim = r >= rows - 2;

        samples.push(createPetalSample(spec, u, v, cleanSize, isRim, rng, tmpColor));
      }
    }
  }

  return samples;
}

function createPetalSample(
  spec: PetalSpec,
  u: number,
  v: number,
  cleanSize: number,
  isRim: boolean,
  rng: () => number,
  tmpColor: THREE.Color
): BotanicalParticleSample {
  const bud = evaluatePetalFrame(spec, u, v, 0.0);
  const bloom = evaluatePetalFrame(spec, u, v, 1.0);

  // Subtle plush surface offset
  const thicknessOffset = (rng() - 0.5) * 0.006;
  bud.pos.addScaledVector(bud.normal, thicknessOffset);
  bloom.pos.addScaledVector(bloom.normal, thicknessOffset);

  evaluatePetalColor(spec, u, v, isRim, tmpColor);
  const jitter = (rng() - 0.5) * 0.025;
  tmpColor.offsetHSL(jitter * 0.08, jitter * 0.12, jitter * 0.18);

  // Luminous soft shading (never muddy dark!)
  const baseCupAO = lerp(0.54, 1.08, smoothstep(0.05, 0.68, v));
  const layerAO = lerp(0.84, 1.12, spec.layer / 3);
  const ao = clamp(baseCupAO * layerAO + (isRim ? 0.12 : 0), 0.50, 1.20);

  // 100% of petal particles start dispersed as multilingual words and assemble progressively
  // after the stem & leaves form from below (inner spiral core -> middle -> outer petals).
  const formDelay = clamp(0.28 + spec.maturity * 0.50 + v * 0.08 + rng() * 0.10, 0.26, 0.96);

  const lipGlow = smoothstep(0.62, 0.98, v);

  return {
    posBud: bud.pos,
    posBloom: bloom.pos,
    tanBud: bud.tangent,
    bitanBud: bud.bitangent,
    normBud: bud.normal,
    tanBloom: bloom.tangent,
    bitanBloom: bloom.bitangent,
    normBloom: bloom.normal,
    color: tmpColor.clone(),
    ao,
    size: cleanSize * (0.94 + rng() * 0.12),
    formDelay,
    bloomDelay: spec.bloomDelay,
    opacity: lerp(0.86, 0.98, v),
    kind: 0,
    rimWeight: clamp(lipGlow * 0.85 + (isRim ? 0.45 : 0), 0, 1.25),
  };
}

/**
 * Generates the delicate glowing emerald-mint stamen heart right at the base center
 * of the rose spiral (revealed magically when the camera dives into the vortex at 00:08-00:09).
 */
export function sampleStamenHeartParticles(count: number): BotanicalParticleSample[] {
  const rng = createRng(44108);
  const samples: BotanicalParticleSample[] = [];
  const tmpColor = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const t = i / count;
    const r = Math.sqrt(t) * 0.24;
    const theta = i * GOLDEN_ANGLE;
    const y = 0.20 + (1 - t) * 0.16 + (rng() - 0.5) * 0.04;

    const pos = new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r);
    const norm = new THREE.Vector3(Math.cos(theta) * 0.25, 0.96, Math.sin(theta) * 0.25).normalize();
    const tan = new THREE.Vector3(-Math.sin(theta), 0, Math.cos(theta)).normalize();
    const bitan = new THREE.Vector3().crossVectors(norm, tan).normalize();

    tmpColor.copy(C_STAMEN_EMERALD).lerp(C_STAMEN_MINT, (1 - t) * 0.75);

    samples.push({
      posBud: pos.clone().setY(y - 0.08),
      posBloom: pos,
      tanBud: tan.clone(),
      bitanBud: bitan.clone(),
      normBud: norm.clone(),
      tanBloom: tan,
      bitanBloom: bitan,
      normBloom: norm,
      color: tmpColor.clone(),
      ao: 1.22,
      size: lerp(0.036, 0.052, 1 - t),
      formDelay: clamp(0.26 + t * 0.12, 0.24, 0.42),
      bloomDelay: 0.02,
      opacity: 0.96,
      kind: 3,
      rimWeight: 0.9,
    });
  }

  return samples;
}

/**
 * Builds high-resolution smooth 3D Bézier gossamer petal veil meshes for all 38 petals.
 * Rendered as a delicate, luminous, semi-transparent backlit pink silk veil so the rose
 * glows with ethereal translucency just like the reference video (00:06, 00:18, 00:21, 00:24).
 */
export function createPetalOcclusionGeometry(specs: PetalSpec[]): THREE.BufferGeometry {
  const segU = 16;
  const segV = 18;
  const vertsPerPetal = (segU + 1) * (segV + 1);
  const trisPerPetal = segU * segV * 2;

  const totalVerts = specs.length * vertsPerPetal;
  const totalIndices = specs.length * trisPerPetal * 3;

  const posBudArr = new Float32Array(totalVerts * 3);
  const posBloomArr = new Float32Array(totalVerts * 3);
  const normBudArr = new Float32Array(totalVerts * 3);
  const normBloomArr = new Float32Array(totalVerts * 3);
  const colorArr = new Float32Array(totalVerts * 3);
  const metaArr = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIndices);

  const tmpColor = new THREE.Color();
  let vCursor = 0;
  let iCursor = 0;

  for (let pIdx = 0; pIdx < specs.length; pIdx++) {
    const spec = specs[pIdx];
    const baseVertex = pIdx * vertsPerPetal;

    for (let iv = 0; iv <= segV; iv++) {
      const v = lerp(0.02, 0.97, iv / segV);
      for (let iu = 0; iu <= segU; iu++) {
        const u = lerp(-0.96, 0.96, iu / segU);
        const fBud = evaluatePetalFrame(spec, u, v, 0.0);
        const fBloom = evaluatePetalFrame(spec, u, v, 1.0);

        const o3 = vCursor * 3;
        posBudArr[o3] = fBud.pos.x;
        posBudArr[o3 + 1] = fBud.pos.y;
        posBudArr[o3 + 2] = fBud.pos.z;

        posBloomArr[o3] = fBloom.pos.x;
        posBloomArr[o3 + 1] = fBloom.pos.y;
        posBloomArr[o3 + 2] = fBloom.pos.z;

        normBudArr[o3] = fBud.normal.x;
        normBudArr[o3 + 1] = fBud.normal.y;
        normBudArr[o3 + 2] = fBud.normal.z;

        normBloomArr[o3] = fBloom.normal.x;
        normBloomArr[o3 + 1] = fBloom.normal.y;
        normBloomArr[o3 + 2] = fBloom.normal.z;

        evaluatePetalColor(spec, u, v, false, tmpColor);
        colorArr[o3] = tmpColor.r;
        colorArr[o3 + 1] = tmpColor.g;
        colorArr[o3 + 2] = tmpColor.b;

        const baseCupAO = lerp(0.45, 1.05, smoothstep(0.05, 0.72, v));
        const layerAO = lerp(0.76, 1.08, spec.layer / 3);
        const rimW = clamp(
          smoothstep(0.70, 0.97, v) * 0.9 + smoothstep(0.76, 0.96, Math.abs(u)) * 0.45,
          0,
          1
        );

        metaArr[o3] = spec.bloomDelay;
        metaArr[o3 + 1] = clamp(baseCupAO * layerAO, 0.40, 1.10);
        metaArr[o3 + 2] = rimW;

        vCursor++;
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = baseVertex + iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        indices[iCursor++] = a;
        indices[iCursor++] = c;
        indices[iCursor++] = b;
        indices[iCursor++] = b;
        indices[iCursor++] = c;
        indices[iCursor++] = d;
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(posBloomArr, 3));
  geometry.setAttribute('aPosBud', new THREE.BufferAttribute(posBudArr, 3));
  geometry.setAttribute('aPosBloom', new THREE.BufferAttribute(posBloomArr, 3));
  geometry.setAttribute('aNormBud', new THREE.BufferAttribute(normBudArr, 3));
  geometry.setAttribute('aNormBloom', new THREE.BufferAttribute(normBloomArr, 3));
  geometry.setAttribute('aSurfColor', new THREE.BufferAttribute(colorArr, 3));
  geometry.setAttribute('aSurfMeta', new THREE.BufferAttribute(metaArr, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  return geometry;
}
