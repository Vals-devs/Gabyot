import * as THREE from 'three';
import type { TextAtlasResult } from './createTextAtlas';
import {
  OCCLUSION_FRAGMENT_SHADER,
  OCCLUSION_VERTEX_SHADER,
  PARTICLE_FRAGMENT_SHADER,
  PARTICLE_VERTEX_SHADER,
} from './particleShaders';

export interface ParticleMaterialUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uAtlas: THREE.IUniform<THREE.Texture>;
  uAtlasGrid: THREE.IUniform<THREE.Vector2>;
  uTime: THREE.IUniform<number>;
  uIntroProgress: THREE.IUniform<number>;
  uFormProgress: THREE.IUniform<number>;
  uBloomProgress: THREE.IUniform<number>;
  uAmbientMotion: THREE.IUniform<number>;
  uGlobalOpacity: THREE.IUniform<number>;
  uMacroClarity: THREE.IUniform<number>;
  uHighlightAmount: THREE.IUniform<number>;
}

export interface OcclusionMaterialUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uBloomProgress: THREE.IUniform<number>;
  uOcclusionOpacity: THREE.IUniform<number>;
}

export interface RoseMaterialsBundle {
  particleMaterial: THREE.ShaderMaterial;
  particleUniforms: ParticleMaterialUniforms;
  occlusionMaterial: THREE.ShaderMaterial;
  occlusionUniforms: OcclusionMaterialUniforms;
  dispose: () => void;
}

export function createParticleMaterials(atlas: TextAtlasResult): RoseMaterialsBundle {
  const particleUniforms: ParticleMaterialUniforms = {
    uAtlas: { value: atlas.texture },
    uAtlasGrid: { value: new THREE.Vector2(atlas.cols, atlas.rows) },
    uTime: { value: 0 },
    uIntroProgress: { value: 0 },
    uFormProgress: { value: 0 },
    uBloomProgress: { value: 0 },
    uAmbientMotion: { value: 1 },
    uGlobalOpacity: { value: 0 },
    uMacroClarity: { value: 1 },
    uHighlightAmount: { value: 0 },
  };

  const particleMaterial = new THREE.ShaderMaterial({
    vertexShader: PARTICLE_VERTEX_SHADER,
    fragmentShader: PARTICLE_FRAGMENT_SHADER,
    uniforms: particleUniforms,
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });

  const occlusionUniforms: OcclusionMaterialUniforms = {
    uBloomProgress: { value: 0 },
    uOcclusionOpacity: { value: 0 },
  };

  const occlusionMaterial = new THREE.ShaderMaterial({
    vertexShader: OCCLUSION_VERTEX_SHADER,
    fragmentShader: OCCLUSION_FRAGMENT_SHADER,
    uniforms: occlusionUniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });

  return {
    particleMaterial,
    particleUniforms,
    occlusionMaterial,
    occlusionUniforms,
    dispose: () => {
      particleMaterial.dispose();
      occlusionMaterial.dispose();
    },
  };
}
