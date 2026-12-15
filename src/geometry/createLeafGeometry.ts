import * as THREE from 'three';
import type { BotanicalParticleSample } from './createPetalGeometry';
import { evaluateStemFrame, evaluateStemRadius } from './createStemGeometry';
import { clamp, createRng, lerp, smoothstep } from './mathUtils';

const COLOR_DEEP_GREEN = new THREE.Color('#198249');
const COLOR_NATURAL_GREEN = new THREE.Color('#34C46F');
const COLOR_BRIGHT_GREEN = new THREE.Color('#5BF094');
const COLOR_HIGHLIGHT_GREEN = new THREE.Color('#9BFFBE');

const R2_G1 = 0.7548776662466927;
const R2_G2 = 0.5698402909980532;

interface LeafletConfig {
  attachOffset: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  length: number;
  width: number;
  arch: number;
  vFold: number;
  particleShare: number;
}

interface LeafBranchConfig {
  stemT: number;
  azimuth: number;
  pitch: number;
  rachisLength: number;
  leaflets: LeafletConfig[];
}

/**
 * 3 lush botanical compound rose leaf sprays (8 broad, curved, veined leaflets),
 * balanced harmoniously around the curved stem without overpowering the rose bloom.
 */
const LEAF_BRANCHES: LeafBranchConfig[] = [
  // Branch 1: Upper-Right compound spray (3 broad leaflets)
  {
    stemT: 0.30,
    azimuth: 0.36,
    pitch: 0.36,
    rachisLength: 0.50,
    leaflets: [
      {
        attachOffset: new THREE.Vector3(0, 0, 0.50),
        yaw: 0.08,
        pitch: -0.18,
        roll: 0.52,
        length: 1.46,
        width: 0.88,
        arch: 0.30,
        vFold: 0.17,
        particleShare: 1.5,
      },
      {
        attachOffset: new THREE.Vector3(-0.04, 0.02, 0.25),
        yaw: -0.92,
        pitch: -0.06,
        roll: -0.44,
        length: 0.96,
        width: 0.58,
        arch: 0.22,
        vFold: 0.13,
        particleShare: 0.8,
      },
      {
        attachOffset: new THREE.Vector3(0.04, 0.02, 0.27),
        yaw: 0.88,
        pitch: -0.12,
        roll: 0.56,
        length: 1.00,
        width: 0.60,
        arch: 0.24,
        vFold: 0.13,
        particleShare: 0.82,
      },
    ],
  },
  // Branch 2: Mid-Left compound spray (3 broad leaflets)
  {
    stemT: 0.52,
    azimuth: Math.PI - 0.36,
    pitch: 0.32,
    rachisLength: 0.54,
    leaflets: [
      {
        attachOffset: new THREE.Vector3(0, 0, 0.54),
        yaw: -0.06,
        pitch: -0.16,
        roll: -0.54,
        length: 1.54,
        width: 0.92,
        arch: 0.32,
        vFold: 0.18,
        particleShare: 1.6,
      },
      {
        attachOffset: new THREE.Vector3(-0.04, 0.02, 0.28),
        yaw: -0.94,
        pitch: -0.10,
        roll: -0.56,
        length: 1.02,
        width: 0.62,
        arch: 0.23,
        vFold: 0.13,
        particleShare: 0.84,
      },
      {
        attachOffset: new THREE.Vector3(0.04, 0.02, 0.26),
        yaw: 0.92,
        pitch: -0.08,
        roll: 0.44,
        length: 0.98,
        width: 0.58,
        arch: 0.21,
        vFold: 0.13,
        particleShare: 0.8,
      },
    ],
  },
  // Branch 3: Lower-Right sculpted compound leaf (2 leaflets)
  {
    stemT: 0.72,
    azimuth: -0.34,
    pitch: 0.28,
    rachisLength: 0.46,
    leaflets: [
      {
        attachOffset: new THREE.Vector3(0, 0, 0.46),
        yaw: 0.10,
        pitch: -0.20,
        roll: 0.48,
        length: 1.34,
        width: 0.80,
        arch: 0.28,
        vFold: 0.16,
        particleShare: 1.32,
      },
      {
        attachOffset: new THREE.Vector3(-0.03, 0.02, 0.23),
        yaw: -0.90,
        pitch: -0.10,
        roll: -0.46,
        length: 0.88,
        width: 0.54,
        arch: 0.20,
        vFold: 0.12,
        particleShare: 0.74,
      },
    ],
  },
];

function leafWidthFactor(v: number): number {
  const vc = clamp(v, 0.002, 0.998);
  const baseShape = Math.pow(Math.sin(Math.PI * Math.pow(vc, 0.78)), 0.72);
  const tipTaper = 1.0 - 0.18 * Math.pow(vc, 2.3);
  const serration =
    1.0 +
    0.042 *
      Math.sin(vc * 24.0) *
      smoothstep(0.12, 0.30, vc) *
      smoothstep(0.96, 0.76, vc);
  return baseShape * tipTaper * serration;
}

/**
 * Evaluates a single 3D parametric rose leaflet surface in local space
 * (+Z base-to-pointed-tip, +X across blade width, +Y upward normal).
 */
function evaluateLocalLeafletPoint(
  cfg: LeafletConfig,
  u: number,
  v: number,
  out = new THREE.Vector3()
): THREE.Vector3 {
  const vc = clamp(v, 0.002, 0.998);
  const uc = clamp(u, -1, 1);

  const halfWidth = cfg.width * 0.5 * leafWidthFactor(vc);
  const x = uc * halfWidth;
  const z = vc * cfg.length;

  // Natural 3D botanical leaf volume: V-trough fold along midrib + gentle margin camber + arch
  const vTrough = Math.pow(Math.abs(uc), 1.1) * cfg.vFold * Math.sin(Math.PI * vc);
  const marginRoll = -Math.pow(Math.abs(uc), 2.6) * cfg.vFold * 0.44 * Math.sin(Math.PI * vc);
  const archDrop = -cfg.arch * Math.pow(vc, 1.72) + 0.07 * Math.sin(Math.PI * vc);
  const veinRib = Math.sin((vc * 7.5 - Math.abs(uc) * 2.4) * Math.PI) * 0.011 * (1 - Math.abs(uc) * 0.4);

  return out.set(x, vTrough + marginRoll + archDrop + veinRib, z);
}

function getBranchWorldFrame(branch: LeafBranchConfig) {
  const stemFrame = evaluateStemFrame(branch.stemT);
  const stemRad = evaluateStemRadius(branch.stemT);
  const outDir = new THREE.Vector3(Math.cos(branch.azimuth), 0, Math.sin(branch.azimuth)).normalize();
  const attachOrigin = stemFrame.center.clone().addScaledVector(outDir, stemRad * 0.85);

  const zAxis = outDir
    .clone()
    .multiplyScalar(Math.cos(branch.pitch))
    .addScaledVector(new THREE.Vector3(0, 1, 0), Math.sin(branch.pitch))
    .normalize();
  const xAxis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), zAxis).normalize();
  const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
  const branchMat = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  const branchQuat = new THREE.Quaternion().setFromRotationMatrix(branchMat);

  return { attachOrigin, branchQuat, xAxis, yAxis, zAxis };
}

function createLeafletEvaluator(
  branch: LeafBranchConfig,
  leaflet: LeafletConfig,
  attachOrigin: THREE.Vector3,
  branchQuat: THREE.Quaternion
) {
  const localEuler = new THREE.Euler(leaflet.pitch, leaflet.yaw, leaflet.roll, 'YXZ');
  const localQuat = new THREE.Quaternion().setFromEuler(localEuler);
  const worldQuat = branchQuat.clone().multiply(localQuat);

  const attachLocal = leaflet.attachOffset.clone();
  attachLocal.y -= 0.06 * Math.pow(attachLocal.z / branch.rachisLength, 2);
  const leafletOrigin = attachLocal.applyQuaternion(branchQuat).add(attachOrigin);

  return (u: number, v: number) => {
    const eps = 0.015;
    const pLocal = evaluateLocalLeafletPoint(leaflet, u, v, new THREE.Vector3());
    const pu0 = evaluateLocalLeafletPoint(leaflet, clamp(u - eps, -1, 1), v, new THREE.Vector3());
    const pu1 = evaluateLocalLeafletPoint(leaflet, clamp(u + eps, -1, 1), v, new THREE.Vector3());
    const pv0 = evaluateLocalLeafletPoint(leaflet, u, clamp(v - eps, 0.005, 0.995), new THREE.Vector3());
    const pv1 = evaluateLocalLeafletPoint(leaflet, u, clamp(v + eps, 0.005, 0.995), new THREE.Vector3());

    const tanLocal = pu1.sub(pu0).normalize();
    const bitanLocal = pv1.sub(pv0).normalize();
    const normLocal = new THREE.Vector3().crossVectors(bitanLocal, tanLocal).normalize();
    if (normLocal.y < 0) normLocal.negate();
    const orthoBitanLocal = new THREE.Vector3().crossVectors(normLocal, tanLocal).normalize();

    return {
      pos: pLocal.applyQuaternion(worldQuat).add(leafletOrigin),
      tan: tanLocal.applyQuaternion(worldQuat).normalize(),
      bitan: orthoBitanLocal.applyQuaternion(worldQuat).normalize(),
      norm: normLocal.applyQuaternion(worldQuat).normalize(),
    };
  };
}

/**
 * Generates lush green SDF text particles distributed uniformly across all 8 sculpted
 * rose leaflets plus prominent central midribs, branching secondary veins, and petioles.
 */
export function sampleLeafParticles(totalLeafParticles: number): BotanicalParticleSample[] {
  const rng = createRng(88421);
  const samples: BotanicalParticleSample[] = [];
  const tmpColor = new THREE.Color();

  const petiolePerBranch = 36;
  const totalPetiole = LEAF_BRANCHES.length * petiolePerBranch;
  const leafletBudget = totalLeafParticles - totalPetiole;

  const allShares = LEAF_BRANCHES.flatMap((b) => b.leaflets.map((l) => l.particleShare));
  const shareSum = allShares.reduce((a, b) => a + b, 0);

  let usedLeafletParticles = 0;
  let globalLeafletIdx = 0;
  const totalLeaflets = allShares.length;

  for (const branch of LEAF_BRANCHES) {
    const { attachOrigin, branchQuat, xAxis, yAxis, zAxis } = getBranchWorldFrame(branch);

    // 1. Connecting petiole / rachis particles
    for (let p = 0; p < petiolePerBranch; p++) {
      const t = (p + 0.5) / petiolePerBranch;
      const localP = new THREE.Vector3(
        (rng() - 0.5) * 0.028,
        -0.06 * t * t + (rng() - 0.5) * 0.022,
        t * branch.rachisLength
      );
      const worldP = localP.clone().applyQuaternion(branchQuat).add(attachOrigin);
      const norm = yAxis.clone().addScaledVector(xAxis, (rng() - 0.5) * 0.6).normalize();
      const tan = zAxis.clone();
      const bitan = new THREE.Vector3().crossVectors(norm, tan).normalize();

      tmpColor.copy(COLOR_DEEP_GREEN).lerp(COLOR_NATURAL_GREEN, 0.45 + t * 0.35);

      samples.push({
        posBud: worldP.clone(),
        posBloom: worldP,
        tanBud: tan.clone(),
        bitanBud: bitan.clone(),
        normBud: norm.clone(),
        tanBloom: tan,
        bitanBloom: bitan,
        normBloom: norm,
        color: tmpColor.clone(),
        ao: lerp(0.76, 1.0, t),
        size: 0.044,
        formDelay: clamp((1.0 - branch.stemT) * 0.30 + t * 0.08 + 0.04, 0.06, 0.42),
        bloomDelay: 0.42,
        opacity: 0.92,
        kind: 2,
        rimWeight: 0.35,
      });
    }

    // 2. Sculpted leaflets with R2 area-uniform blade coverage + luminous veins
    for (const leaflet of branch.leaflets) {
      globalLeafletIdx++;
      const isLast = globalLeafletIdx === totalLeaflets;
      const count = isLast
        ? leafletBudget - usedLeafletParticles
        : Math.max(100, Math.round((leaflet.particleShare / shareSum) * leafletBudget));
      usedLeafletParticles += count;

      const evalWorldFrame = createLeafletEvaluator(branch, leaflet, attachOrigin, branchQuat);

      const midribCount = Math.floor(count * 0.13);
      const lateralVeinCount = Math.floor(count * 0.17);
      const edgeCount = Math.floor(count * 0.12);
      const bladeCount = count - midribCount - lateralVeinCount - edgeCount;

      // A. Prominent Central Midrib Vein
      for (let i = 0; i < midribCount; i++) {
        const v = clamp(((i + 0.5) / midribCount) * 0.94 + 0.03, 0.02, 0.97);
        const u = (rng() - 0.5) * 0.05;
        pushLeafSample(samples, evalWorldFrame(u, v), u, v, 'midrib', branch.stemT, rng, tmpColor);
      }

      // B. 6 Pairs of Curving Secondary Pinnate Veins
      const veinPairs = 6;
      for (let i = 0; i < lateralVeinCount; i++) {
        const pairIdx = i % veinPairs;
        const side = Math.floor(i / veinPairs) % 2 === 0 ? 1 : -1;
        const s = clamp(
          (Math.floor(i / (veinPairs * 2)) + 0.5) /
            Math.max(1, lateralVeinCount / (veinPairs * 2)),
          0.08,
          0.92
        );
        const vStart = 0.10 + pairIdx * 0.135;
        const u = side * s * 0.88;
        const v = clamp(vStart + Math.pow(s, 1.12) * 0.17 + (rng() - 0.5) * 0.014, 0.05, 0.96);
        pushLeafSample(samples, evalWorldFrame(u, v), u, v, 'vein', branch.stemT, rng, tmpColor);
      }

      // C. Clean Serrated Leaf Silhouette Margin
      for (let i = 0; i < edgeCount; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const v = clamp(
          ((Math.floor(i / 2) + 0.5) / Math.max(1, edgeCount / 2)) * 0.94 + 0.03,
          0.03,
          0.985
        );
        const u = side * (0.92 + rng() * 0.055);
        pushLeafSample(samples, evalWorldFrame(u, v), u, v, 'edge', branch.stemT, rng, tmpColor);
      }

      // D. Area-Uniform R2 Quasirandom Leaf Blade Fill (ZERO skeletal gaps or stripes!)
      let placedBlade = 0;
      let qIdx = 1;
      const seedU = rng();
      const seedV = rng();
      while (placedBlade < bladeCount && qIdx < bladeCount * 8) {
        const rx = (seedU + qIdx * R2_G1) % 1;
        const ry = (seedV + qIdx * R2_G2) % 1;
        qIdx++;
        const v = 0.04 + ry * 0.92;
        if (rng() > leafWidthFactor(v) * 0.92 + 0.08) continue;
        const u = (rx * 2 - 1) * 0.92;
        pushLeafSample(samples, evalWorldFrame(u, v), u, v, 'blade', branch.stemT, rng, tmpColor);
        placedBlade++;
      }
      while (placedBlade < bladeCount) {
        const v = 0.06 + rng() * 0.88;
        const u = (rng() * 2 - 1) * 0.90;
        pushLeafSample(samples, evalWorldFrame(u, v), u, v, 'blade', branch.stemT, rng, tmpColor);
        placedBlade++;
      }
    }
  }

  return samples;
}

function pushLeafSample(
  samples: BotanicalParticleSample[],
  frame: { pos: THREE.Vector3; tan: THREE.Vector3; bitan: THREE.Vector3; norm: THREE.Vector3 },
  u: number,
  v: number,
  role: 'midrib' | 'vein' | 'edge' | 'blade',
  stemT: number,
  rng: () => number,
  tmpColor: THREE.Color
): void {
  let textTan: THREE.Vector3;
  if (role === 'midrib') {
    textTan = frame.bitan.clone();
  } else {
    const signU = u >= 0 ? 1 : -1;
    const angle = role === 'vein' ? 0.56 : role === 'edge' ? 1.12 : 0.48 + (rng() - 0.5) * 0.35;
    textTan = frame.tan
      .clone()
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(frame.bitan, signU * Math.sin(angle))
      .normalize();
  }
  const textBitan = new THREE.Vector3().crossVectors(frame.norm, textTan).normalize();

  const pos = frame.pos.clone();
  if (role === 'midrib' || role === 'vein') {
    pos.addScaledVector(frame.norm, 0.008);
  }

  if (role === 'midrib') {
    tmpColor.copy(COLOR_BRIGHT_GREEN).lerp(COLOR_HIGHLIGHT_GREEN, 0.58 + v * 0.32);
  } else if (role === 'vein') {
    tmpColor.copy(COLOR_NATURAL_GREEN).lerp(COLOR_HIGHLIGHT_GREEN, 0.56);
  } else if (role === 'edge') {
    tmpColor
      .copy(COLOR_NATURAL_GREEN)
      .lerp(COLOR_BRIGHT_GREEN, 0.48 + smoothstep(0.5, 0.98, v) * 0.44);
  } else {
    const bladeGrad = smoothstep(0.08, 0.88, v) * 0.62 + Math.abs(u) * 0.32;
    tmpColor.copy(COLOR_DEEP_GREEN).lerp(COLOR_NATURAL_GREEN, clamp(bladeGrad, 0, 1));
    if (v > 0.62) tmpColor.lerp(COLOR_BRIGHT_GREEN, (v - 0.62) * 0.78);
  }
  tmpColor.offsetHSL((rng() - 0.5) * 0.015, (rng() - 0.5) * 0.05, (rng() - 0.5) * 0.04);

  const ao =
    role === 'midrib'
      ? 1.24
      : role === 'vein'
      ? 1.14
      : role === 'edge'
      ? 1.06
      : lerp(0.72, 1.02, v);

  const size =
    role === 'midrib'
      ? lerp(0.056, 0.044, v)
      : role === 'vein'
      ? 0.046
      : lerp(0.062, 0.048, v) * (0.86 + rng() * 0.28);

  const budPos = pos.clone();
  budPos.y += 0.05 * v;

  samples.push({
    posBud: budPos,
    posBloom: pos,
    tanBud: textTan.clone(),
    bitanBud: textBitan.clone(),
    normBud: frame.norm.clone(),
    tanBloom: textTan,
    bitanBloom: textBitan,
    normBloom: frame.norm,
    color: tmpColor.clone(),
    ao,
    size,
    formDelay: clamp((1.0 - stemT) * 0.30 + v * 0.12 + 0.06 + rng() * 0.04, 0.08, 0.48),
    bloomDelay: clamp(0.42 + stemT * 0.18, 0.35, 0.62),
    opacity: role === 'blade' ? 0.90 : 0.98,
    kind: 2,
    rimWeight: role === 'midrib' ? 0.95 : role === 'vein' ? 0.74 : role === 'edge' ? 0.66 : 0.28,
  });
}

/**
 * Builds smooth 3D shaded volumetric surface meshes for all 8 broad rose leaflets
 * so leaves possess genuine botanical thickness, curved shading, and rich emerald depth
 * behind the luminous green SDF text particles (never thin or skeletal!).
 */
export function createLeafSurfaceGeometry(): THREE.BufferGeometry {
  const segU = 10;
  const segV = 14;
  const vertsPerLeaf = (segU + 1) * (segV + 1);
  const trisPerLeaf = segU * segV * 2;
  const totalLeaflets = LEAF_BRANCHES.reduce((sum, b) => sum + b.leaflets.length, 0);

  const posBudArr = new Float32Array(totalLeaflets * vertsPerLeaf * 3);
  const posBloomArr = new Float32Array(totalLeaflets * vertsPerLeaf * 3);
  const normArr = new Float32Array(totalLeaflets * vertsPerLeaf * 3);
  const colArr = new Float32Array(totalLeaflets * vertsPerLeaf * 3);
  const metaArr = new Float32Array(totalLeaflets * vertsPerLeaf * 3);
  const indices = new Uint32Array(totalLeaflets * trisPerLeaf * 3);

  const tmpCol = new THREE.Color();
  let leafIdx = 0;
  let vCursor = 0;
  let iCursor = 0;

  for (const branch of LEAF_BRANCHES) {
    const { attachOrigin, branchQuat } = getBranchWorldFrame(branch);

    for (const leaflet of branch.leaflets) {
      const evalFrame = createLeafletEvaluator(branch, leaflet, attachOrigin, branchQuat);
      const baseVertex = leafIdx * vertsPerLeaf;

      for (let iv = 0; iv <= segV; iv++) {
        const v = lerp(0.02, 0.98, iv / segV);
        for (let iu = 0; iu <= segU; iu++) {
          const u = lerp(-0.96, 0.96, iu / segU);
          const f = evalFrame(u, v);

          const o3 = vCursor * 3;
          posBloomArr[o3] = f.pos.x;
          posBloomArr[o3 + 1] = f.pos.y;
          posBloomArr[o3 + 2] = f.pos.z;

          posBudArr[o3] = f.pos.x;
          posBudArr[o3 + 1] = f.pos.y + 0.05 * v;
          posBudArr[o3 + 2] = f.pos.z;

          normArr[o3] = f.norm.x;
          normArr[o3 + 1] = f.norm.y;
          normArr[o3 + 2] = f.norm.z;

          // Subtle midrib + blade emerald shading
          const isMid = Math.exp(-u * u * 36.0);
          tmpCol.copy(COLOR_DEEP_GREEN).lerp(COLOR_NATURAL_GREEN, 0.28 + v * 0.42);
          tmpCol.lerp(COLOR_BRIGHT_GREEN, isMid * 0.38);
          colArr[o3] = tmpCol.r;
          colArr[o3 + 1] = tmpCol.g;
          colArr[o3 + 2] = tmpCol.b;

          metaArr[o3] = clamp(0.42 + branch.stemT * 0.18, 0.35, 0.62);
          metaArr[o3 + 1] = lerp(0.65, 0.95, v) + isMid * 0.18;
          metaArr[o3 + 2] = clamp(smoothstep(0.75, 0.98, Math.abs(u)) * 0.6 + isMid * 0.4, 0, 1);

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

      leafIdx++;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posBloomArr, 3));
  geo.setAttribute('aPosBud', new THREE.BufferAttribute(posBudArr, 3));
  geo.setAttribute('aPosBloom', new THREE.BufferAttribute(posBloomArr, 3));
  geo.setAttribute('aNormBud', new THREE.BufferAttribute(normArr, 3));
  geo.setAttribute('aNormBloom', new THREE.BufferAttribute(normArr, 3));
  geo.setAttribute('aSurfColor', new THREE.BufferAttribute(colArr, 3));
  geo.setAttribute('aSurfMeta', new THREE.BufferAttribute(metaArr, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}
