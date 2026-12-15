import * as THREE from 'three';
import { LANGUAGE_COUNT } from '../data/languages';
import type { BotanicalParticleSample } from '../geometry/createPetalGeometry';
import { createRng } from '../geometry/mathUtils';
import type { TextAtlasResult } from './createTextAtlas';

export interface HeroWordFocus {
  index: number;
  pos: THREE.Vector3;
  normal: THREE.Vector3;
}

export interface ParticleGeometryBundle {
  geometry: THREE.InstancedBufferGeometry;
  totalCount: number;
  heroFocus: HeroWordFocus;
  dispose: () => void;
}

/**
 * Packs an orthonormal basis (right=tan, up=bitan, forward=norm) into a unit quaternion.
 */
function basisToQuaternion(
  tan: THREE.Vector3,
  bitan: THREE.Vector3,
  norm: THREE.Vector3,
  mat: THREE.Matrix4,
  out: THREE.Quaternion
): THREE.Quaternion {
  mat.makeBasis(tan, bitan, norm);
  return out.setFromRotationMatrix(mat).normalize();
}

/**
 * Deterministic Fisher-Yates permutation so slicing geometry.instanceCount for Medium/Low
 * quality preserves uniform coverage across all 46 petals, sepals, stem, and veined leaves.
 */
function createBalancedOrder(length: number): Uint32Array {
  const order = new Uint32Array(length);
  for (let i = 0; i < length; i++) order[i] = i;
  const rng = createRng(137507);
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }
  return order;
}

/**
 * Builds a single GPU InstancedBufferGeometry containing all 22,000 multilingual
 * text particles with pre-computed stream origins, bud/bloom poses, surface-aligned
 * quaternions, botanical colors, and staggered animation timings.
 */
export function createParticleData(
  samples: BotanicalParticleSample[],
  atlas: TextAtlasResult
): ParticleGeometryBundle {
  const totalCount = samples.length;
  const order = createBalancedOrder(totalCount);

  const baseQuad = new THREE.PlaneGeometry(1, 1, 1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = baseQuad.index;
  geometry.attributes.position = baseQuad.attributes.position;
  geometry.attributes.uv = baseQuad.attributes.uv;
  geometry.instanceCount = totalCount;

  const aStartPos = new Float32Array(totalCount * 3);
  const aPosBud = new Float32Array(totalCount * 3);
  const aPosBloom = new Float32Array(totalCount * 3);
  const aQuatBud = new Float32Array(totalCount * 4);
  const aQuatBloom = new Float32Array(totalCount * 4);
  const aColor = new Float32Array(totalCount * 3);
  const aMeta1 = new Float32Array(totalCount * 4);
  const aMeta2 = new Float32Array(totalCount * 4);
  const aKind = new Float32Array(totalCount);
  const aHero = new Float32Array(totalCount);

  const rng = createRng(2026117);
  const tmpMat = new THREE.Matrix4();
  const qBud = new THREE.Quaternion();
  const qBloom = new THREE.Quaternion();

  // Select one prime front-facing outer-middle petal particle to serve as the highlighted "I Love You"
  // We pick a particle on the outer sunlit front face (high +Z, normal facing outward +Z/+Y, clear view)
  let heroDst = 0;
  let bestHeroScore = -1e9;
  const idealHeroDir = new THREE.Vector3(0.08, 0.42, 0.90).normalize();

  for (let dst = 0; dst < totalCount; dst++) {
    const s = samples[order[dst]];
    if (s.kind !== 0) continue;
    // Prefer an exposed upper-middle/outer front petal face (not buried inside the core)
    const radialXZ = Math.hypot(s.posBloom.x, s.posBloom.z);
    if (radialXZ < 1.15 || s.posBloom.z < 0.95) continue;
    if (s.posBloom.y < 0.65 || s.posBloom.y > 1.75) continue;
    if (Math.abs(s.posBloom.x) > 0.65) continue;

    const facing = s.normBloom.dot(idealHeroDir);
    if (facing < 0.55) continue;

    // Score favors most forward-exposed (+Z), cleanly front-facing, upright-aligned petal word
    const upright = Math.max(0, s.bitanBloom.y);
    const score =
      s.posBloom.z * 2.2 +
      facing * 2.5 +
      upright * 1.2 -
      Math.abs(s.posBloom.x) * 1.4 -
      Math.abs(s.posBloom.y - 1.18) * 1.1;

    if (score > bestHeroScore) {
      bestHeroScore = score;
      heroDst = dst;
    }
  }

  // Ensure hero particle is always rendered even at Low/Medium quality by placing it at slot 0
  if (heroDst !== 0) {
    const tmpOrder = order[0];
    order[0] = order[heroDst];
    order[heroDst] = tmpOrder;
    heroDst = 0;
  }

  const heroSample = samples[order[heroDst]];
  const heroFocus: HeroWordFocus = {
    index: heroDst,
    pos: heroSample.posBloom.clone(),
    normal: heroSample.normBloom.clone().normalize(),
  };

  // 7 organic undulating horizontal silk-ribbon streams for Scene 01 (0-3s)
  const ribbonCount = 7;

  for (let dst = 0; dst < totalCount; dst++) {
    const s = samples[order[dst]];
    const isHero = dst === heroDst;

    // Assign all 117 languages evenly; force the highlighted hero particle to "I Love You" (index 0)
    const glyphIndex = isHero ? 0 : dst % LANGUAGE_COUNT;
    const scaleBoost = atlas.scaleBoosts[glyphIndex] ?? 1.0;

    // Scene 01 horizontal silk streams: feathered continuously across width with sinusoidal flow
    const side = (dst & 1) === 0 ? -1 : 1;
    const ribbonIdx = dst % ribbonCount;
    const ribbonNorm = ribbonIdx / (ribbonCount - 1) - 0.5; // [-0.5, 0.5]
    const ribbonPhase = ribbonIdx * 1.37;
    // Soft Gaussian-like spread prevents hard edges or rectangular walls
    const gaussY = (rng() + rng() + rng() - 1.5) * 0.36;
    const gaussZ = (rng() + rng() - 1.0) * 1.15;

    let startX: number;
    let startY: number;
    let startZ: number;

    if (s.kind === 0) {
      // Feathered horizontal flow spanning continuously across full widescreen & portrait viewports
      const distX = Math.pow(rng(), 0.78) * 11.2;
      startX = side * distX;
      // Streams narrow gently toward center like delicate luminous silk currents
      const pinch = 0.48 + 0.52 * Math.min(1, distX / 5.4);
      const waveY = Math.sin(startX * 0.46 + ribbonPhase) * 0.48;
      startY = 0.85 + (ribbonNorm * 3.3 + waveY) * pinch + gaussY;
      startZ = Math.cos(startX * 0.38 + ribbonPhase) * 1.35 + gaussZ;
    } else {
      // Stem, sepal & leaf words gently condense from softer horizontal currents below the flower
      const distX = Math.pow(rng(), 0.82) * 7.2;
      startX = side * distX;
      startY = s.posBloom.y + Math.sin(startX * 0.52 + ribbonPhase) * 0.34 + gaussY * 0.8;
      startZ = Math.cos(startX * 0.44 + ribbonPhase) * 0.95 + gaussZ * 0.7;
    }

    const i3 = dst * 3;
    const i4 = dst * 4;

    aStartPos[i3] = startX;
    aStartPos[i3 + 1] = startY;
    aStartPos[i3 + 2] = startZ;

    aPosBud[i3] = s.posBud.x;
    aPosBud[i3 + 1] = s.posBud.y;
    aPosBud[i3 + 2] = s.posBud.z;

    aPosBloom[i3] = s.posBloom.x;
    aPosBloom[i3 + 1] = s.posBloom.y;
    aPosBloom[i3 + 2] = s.posBloom.z;

    basisToQuaternion(s.tanBud, s.bitanBud, s.normBud, tmpMat, qBud);
    basisToQuaternion(s.tanBloom, s.bitanBloom, s.normBloom, tmpMat, qBloom);

    // Pre-align quaternion hemispheres so GPU nlerp always takes shortest arc
    if (qBud.dot(qBloom) < 0) {
      qBloom.set(-qBloom.x, -qBloom.y, -qBloom.z, -qBloom.w);
    }

    aQuatBud[i4] = qBud.x;
    aQuatBud[i4 + 1] = qBud.y;
    aQuatBud[i4 + 2] = qBud.z;
    aQuatBud[i4 + 3] = qBud.w;

    aQuatBloom[i4] = qBloom.x;
    aQuatBloom[i4 + 1] = qBloom.y;
    aQuatBloom[i4 + 2] = qBloom.z;
    aQuatBloom[i4 + 3] = qBloom.w;

    aColor[i3] = s.color.r;
    aColor[i3 + 1] = s.color.g;
    aColor[i3 + 2] = s.color.b;

    aMeta1[i4] = glyphIndex;
    aMeta1[i4 + 1] = isHero ? Math.max(0.088, s.size * scaleBoost * 1.18) : s.size * scaleBoost;
    aMeta1[i4 + 2] = isHero ? 1.18 : s.ao;
    aMeta1[i4 + 3] = isHero ? 1.0 : s.opacity;

    aMeta2[i4] = s.formDelay;
    aMeta2[i4 + 1] = s.bloomDelay;
    aMeta2[i4 + 2] = isHero ? 1.2 : s.rimWeight;
    aMeta2[i4 + 3] = rng();

    aKind[dst] = s.kind;
    aHero[dst] = isHero ? 1.0 : 0.0;
  }

  geometry.setAttribute('aStartPos', new THREE.InstancedBufferAttribute(aStartPos, 3));
  geometry.setAttribute('aPosBud', new THREE.InstancedBufferAttribute(aPosBud, 3));
  geometry.setAttribute('aPosBloom', new THREE.InstancedBufferAttribute(aPosBloom, 3));
  geometry.setAttribute('aQuatBud', new THREE.InstancedBufferAttribute(aQuatBud, 4));
  geometry.setAttribute('aQuatBloom', new THREE.InstancedBufferAttribute(aQuatBloom, 4));
  geometry.setAttribute('aColor', new THREE.InstancedBufferAttribute(aColor, 3));
  geometry.setAttribute('aMeta1', new THREE.InstancedBufferAttribute(aMeta1, 4));
  geometry.setAttribute('aMeta2', new THREE.InstancedBufferAttribute(aMeta2, 4));
  geometry.setAttribute('aKind', new THREE.InstancedBufferAttribute(aKind, 1));
  geometry.setAttribute('aHero', new THREE.InstancedBufferAttribute(aHero, 1));

  // Generous bounding sphere prevents premature frustum culling during stream & macro camera moves
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -1.5, 0), 14.0);

  baseQuad.dispose();

  return {
    geometry,
    totalCount,
    heroFocus,
    dispose: () => {
      geometry.dispose();
    },
  };
}
