import * as THREE from 'three';
import {
  buildPetalSpecs,
  createPetalOcclusionGeometry,
  sampleRosePetalParticles,
  sampleStamenHeartParticles,
  type BotanicalParticleSample,
  type PetalSpec,
} from './createPetalGeometry';
import { createLeafSurfaceGeometry, sampleLeafParticles } from './createLeafGeometry';
import {
  createStemSurfaceGeometry,
  sampleCalyxSepalParticles,
  sampleStemParticles,
} from './createStemGeometry';

export interface ProceduralRoseData {
  samples: BotanicalParticleSample[];
  petalSpecs: PetalSpec[];
  /** Merged shaded 3D botanical surface core (petals + stem + leaves) for rich depth & volume */
  occlusionGeometry: THREE.BufferGeometry;
  counts: {
    petals: number;
    sepals: number;
    stem: number;
    leaves: number;
    total: number;
  };
}

/**
 * Merges indexed BufferGeometries sharing identical custom vertex attributes
 * into a single draw call for optimal GPU performance.
 */
function mergeSurfaceGeometries(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const attrNames = ['position', 'aPosBud', 'aPosBloom', 'aNormBud', 'aNormBloom', 'aSurfColor', 'aSurfMeta'];
  let totalVerts = 0;
  let totalIndices = 0;

  for (const g of geometries) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : 0;
  }

  const merged = new THREE.BufferGeometry();
  for (const name of attrNames) {
    const out = new Float32Array(totalVerts * 3);
    let offset = 0;
    for (const g of geometries) {
      const src = g.attributes[name].array as Float32Array;
      out.set(src, offset);
      offset += src.length;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(out, 3));
  }

  const outIdx = new Uint32Array(totalIndices);
  let vertOffset = 0;
  let idxOffset = 0;
  for (const g of geometries) {
    const idx = g.index!;
    for (let i = 0; i < idx.count; i++) {
      outIdx[idxOffset++] = idx.getX(i) + vertOffset;
    }
    vertOffset += g.attributes.position.count;
    g.dispose();
  }

  merged.setIndex(new THREE.BufferAttribute(outIdx, 1));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Orchestrates the full botanical rose sculpture totaling exactly 22,000 surface-aligned
 * multilingual SDF text particles across 4 petal layers, calyx sepals, curved stem, and
 * 3 compound veined leaf sprays, plus a single-draw-call velvety shaded 3D depth core.
 */
export function createRoseGeometry(): ProceduralRoseData {
  const petalTarget = 18650;
  const stamenTarget = 150;
  const sepalTarget = 320;
  const stemTarget = 1130;
  const leafTarget = 1750;

  const petalSpecs = buildPetalSpecs(petalTarget);
  const petalSamples = sampleRosePetalParticles(petalSpecs);
  const stamenSamples = sampleStamenHeartParticles(stamenTarget);
  const sepalSamples = sampleCalyxSepalParticles(sepalTarget);
  const stemSamples = sampleStemParticles(stemTarget);
  const leafSamples = sampleLeafParticles(leafTarget);

  const samples: BotanicalParticleSample[] = [
    ...petalSamples,
    ...stamenSamples,
    ...sepalSamples,
    ...stemSamples,
    ...leafSamples,
  ];

  const petalSurf = createPetalOcclusionGeometry(petalSpecs);
  const stemSurf = createStemSurfaceGeometry();
  const leafSurf = createLeafSurfaceGeometry();
  const occlusionGeometry = mergeSurfaceGeometries([petalSurf, stemSurf, leafSurf]);

  return {
    samples,
    petalSpecs,
    occlusionGeometry,
    counts: {
      petals: petalSamples.length,
      sepals: sepalSamples.length + stamenSamples.length,
      stem: stemSamples.length,
      leaves: leafSamples.length,
      total: samples.length,
    },
  };
}
