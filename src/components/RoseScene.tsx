import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  createMasterDirector,
  TOTAL_DURATION_SECONDS,
  type MasterDirector,
} from '../animation/masterTimeline';
import { HERO_CAMERA_STATE } from '../animation/cameraTimeline';
import { RomanticFilmScore } from '../audio/romanticScore';
import { createRoseGeometry } from '../geometry/createRoseGeometry';
import { createAmbientTypography } from '../particles/createAmbientTypography';
import { createParticleData } from '../particles/createParticleData';
import { createParticleMaterials } from '../particles/createParticleMaterials';
import { createStardustField } from '../particles/createStardust';
import {
  createTextAtlas,
  waitForMultilingualFonts,
} from '../particles/createTextAtlas';

export type QualityLevel = 'high' | 'medium' | 'low';

export interface QualityPreset {
  particleCount: number;
  maxDpr: number;
  bloomEnabled: boolean;
  bloomScale: number;
}

export const QUALITY_PRESETS: Record<QualityLevel, QualityPreset> = {
  high: {
    particleCount: 22000,
    maxDpr: 2.0,
    bloomEnabled: true,
    bloomScale: 1.0,
  },
  medium: {
    particleCount: 15000,
    maxDpr: 1.5,
    bloomEnabled: true,
    bloomScale: 0.85,
  },
  low: {
    particleCount: 9000,
    maxDpr: 1.0,
    bloomEnabled: false,
    bloomScale: 0.0,
  },
};

export interface PlaybackTelemetry {
  time: number;
  duration: number;
  isPlaying: boolean;
  isInteractive: boolean;
  isMuted: boolean;
  audioActive: boolean;
  fps: number;
  particleCount: number;
}

export interface RoseSceneHandle {
  play: () => void;
  pause: () => void;
  replay: () => void;
  seek: (seconds: number) => void;
  enterInteractive: () => void;
  resetInteractiveCamera: () => void;
  toggleMute: () => void;
  unlockAudio: () => void;
}

interface RoseSceneProps {
  quality: QualityLevel;
  onReady: (stats: { totalParticles: number; languageCount: number }) => void;
  onTelemetry: (telemetry: PlaybackTelemetry) => void;
}

declare global {
  interface Window {
    __ROSE_DIRECTOR__?: {
      seek: (seconds: number) => void;
      play: () => void;
      pause: () => void;
      replay: () => void;
      enterInteractive: () => void;
      getState: () => PlaybackTelemetry;
    };
  }
}

export const RoseScene = forwardRef<RoseSceneHandle, RoseSceneProps>(
  function RoseScene({ quality, onReady, onTelemetry }, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const qualityRef = useRef<QualityLevel>(quality);
    qualityRef.current = quality;

    const engineRef = useRef<{
      director: MasterDirector;
      score: RomanticFilmScore;
      controls: OrbitControls;
      camera: THREE.PerspectiveCamera;
      renderer: THREE.WebGLRenderer;
      composer: EffectComposer;
      bloomPass: UnrealBloomPass;
      particleGeo: THREE.InstancedBufferGeometry;
      isInteractive: boolean;
      isPlaying: boolean;
      applyCameraFromState: () => void;
      applyQuality: (level: QualityLevel) => void;
      renderSingleFrame: () => void;
      enterInteractive: () => void;
      resetInteractiveCamera: () => void;
      syncTelemetry: () => void;
    } | null>(null);

    // Apply quality changes instantaneously without rebuilding geometry or atlas
    useEffect(() => {
      engineRef.current?.applyQuality(quality);
    }, [quality]);

    useImperativeHandle(ref, () => ({
      play: () => {
        const eng = engineRef.current;
        if (!eng) return;
        if (eng.isInteractive) {
          eng.isInteractive = false;
          eng.controls.enabled = false;
          if (eng.director.timeline.time() >= TOTAL_DURATION_SECONDS - 0.05) {
            eng.director.timeline.time(0);
          }
        }
        eng.isPlaying = true;
        eng.director.timeline.play();
        void eng.score.play(eng.director.timeline.time());
        eng.syncTelemetry();
      },
      pause: () => {
        const eng = engineRef.current;
        if (!eng) return;
        eng.isPlaying = false;
        eng.director.timeline.pause();
        eng.score.pause();
        eng.syncTelemetry();
      },
      replay: () => {
        const eng = engineRef.current;
        if (!eng) return;
        eng.isInteractive = false;
        eng.controls.enabled = false;
        eng.isPlaying = true;
        eng.director.timeline.restart();
        void eng.score.play(0);
        eng.syncTelemetry();
      },
      seek: (seconds: number) => {
        const eng = engineRef.current;
        if (!eng) return;
        eng.isInteractive = false;
        eng.controls.enabled = false;
        const clamped = Math.max(0, Math.min(TOTAL_DURATION_SECONDS, seconds));
        eng.director.timeline.time(clamped, false);
        void eng.score.seek(clamped, eng.isPlaying);
        eng.renderSingleFrame();
        eng.syncTelemetry();
      },
      enterInteractive: () => {
        engineRef.current?.enterInteractive();
      },
      resetInteractiveCamera: () => {
        engineRef.current?.resetInteractiveCamera();
      },
      toggleMute: () => {
        const eng = engineRef.current;
        if (!eng) return;
        const nextMuted = !eng.score.getMuted();
        eng.score.setMuted(nextMuted);
        if (!nextMuted && eng.isPlaying) {
          void eng.score.unlock(eng.director.timeline.time());
        }
        eng.syncTelemetry();
      },
      unlockAudio: () => {
        const eng = engineRef.current;
        if (!eng) return;
        void eng.score.unlock(eng.director.timeline.time()).then(() => {
          eng.syncTelemetry();
        });
      },
    }));

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      let disposed = false;
      let rafId = 0;

      const init = async () => {
        await waitForMultilingualFonts(2200);
        if (disposed) return;

        // 1. WebGL Renderer (pure #000000 gallery void)
        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          powerPreference: 'high-performance',
          alpha: false,
          preserveDrawingBuffer: false,
        });
        renderer.setClearColor(0x000000, 1);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.02;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        container.appendChild(renderer.domElement);

        // 2. Scene & Perspective Camera
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x000000);

        const initialWidth = Math.max(1, container.clientWidth);
        const initialHeight = Math.max(1, container.clientHeight);
        const camera = new THREE.PerspectiveCamera(
          40,
          initialWidth / initialHeight,
          0.1,
          80
        );

        // 3. Build 117-language GPU Texture Atlas
        const maxTex = renderer.capabilities.maxTextureSize;
        const maxAniso = renderer.capabilities.getMaxAnisotropy();
        const atlas = createTextAtlas(maxTex, maxAniso);

        // 4. Build Procedural Botanical Rose Geometry (22,000 surface-aligned samples)
        const roseData = createRoseGeometry();
        const particleBundle = createParticleData(roseData.samples, atlas);
        const materials = createParticleMaterials(atlas);

        // 5. Recessed dark-velvet petal occlusion mesh (renders first to give true 3D layer separation)
        const occlusionMesh = new THREE.Mesh(
          roseData.occlusionGeometry,
          materials.occlusionMaterial
        );
        occlusionMesh.renderOrder = 1;
        occlusionMesh.frustumCulled = false;
        scene.add(occlusionMesh);

        // 6. Single-draw-call GPU text-particle rose sculpture (22,000 text quads)
        const particleMesh = new THREE.Mesh(
          particleBundle.geometry,
          materials.particleMaterial
        );
        particleMesh.renderOrder = 2;
        particleMesh.frustumCulled = false;
        scene.add(particleMesh);

        // 6b. Large floating multilingual typography halo surrounding the rose
        const ambientTypography = createAmbientTypography(atlas);
        scene.add(ambientTypography.mesh);

        // 6c. Twinkling pale-pink stardust motes floating in the black space
        const stardust = createStardustField();
        scene.add(stardust.points);

        // 6d. Synchronized 29-second romantic felt-piano & ambient string score
        const score = new RomanticFilmScore();

        // 7. Restrained Post-Processing Pipeline (ethereal rose radiance, crisp macro text)
        const composer = new EffectComposer(renderer);
        const renderPass = new RenderPass(scene, camera);
        composer.addPass(renderPass);

        const bloomPass = new UnrealBloomPass(
          new THREE.Vector2(initialWidth, initialHeight),
          0.32,
          0.42,
          0.62
        );
        composer.addPass(bloomPass);

        const outputPass = new OutputPass();
        composer.addPass(outputPass);

        // 8. Optional Interactive OrbitControls (disabled during cinematic sequence)
        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.06;
        controls.enablePan = false;
        controls.minDistance = 2.8;
        controls.maxDistance = 24.0;
        controls.maxPolarAngle = Math.PI * 0.85;
        controls.minPolarAngle = Math.PI * 0.08;
        controls.target.set(
          HERO_CAMERA_STATE.lookX,
          HERO_CAMERA_STATE.lookY,
          HERO_CAMERA_STATE.lookZ
        );
        controls.enabled = false;

        // 9. Master 29-Second GSAP Director
        let isInteractive = false;
        let isPlaying = true;
        let currentFps = 60;
        let aspectScale = 1.0;

        const enterInteractiveMode = () => {
          isInteractive = true;
          isPlaying = false;
          director.timeline.pause();
          score.pause();

          // Set rose cleanly into full lush bloomed hero state with gentle floating phrases & stardust
          director.particleState.introProgress = 1;
          director.particleState.formProgress = 1;
          director.particleState.ambientMotion = 0.45;
          director.particleState.globalOpacity = 1;
          director.particleState.occlusionOpacity = 0.92;
          director.particleState.macroClarity = 0.85;
          director.particleState.highlightAmount = 0;
          director.particleState.ambientTypographyOpacity = 0.55;
          director.particleState.stardustOpacity = 0.9;
          director.bloomState.bloomProgress = 1;
          director.bloomState.bloomGlowStrength = 0.32;

          resetInteractiveCamera();
          controls.enabled = true;
          syncTelemetry();
        };

        const resetInteractiveCamera = () => {
          const r = HERO_CAMERA_STATE.radius * aspectScale;
          camera.fov = HERO_CAMERA_STATE.fov;
          camera.updateProjectionMatrix();
          camera.position.set(
            Math.sin(HERO_CAMERA_STATE.azimuth) * r,
            HERO_CAMERA_STATE.camY,
            Math.cos(HERO_CAMERA_STATE.azimuth) * r
          );
          controls.target.set(
            HERO_CAMERA_STATE.lookX,
            HERO_CAMERA_STATE.lookY,
            HERO_CAMERA_STATE.lookZ
          );
          controls.update();
        };

        const director = createMasterDirector(() => {
          // Smoothly transition into interactive exploration once the 29s sequence finishes
          window.setTimeout(() => {
            if (!disposed && !isInteractive) {
              enterInteractiveMode();
            }
          }, 450);
        }, particleBundle.heroFocus);

        // Responsive aspect adaptation: ensures the entire rose stays unclipped on any screen ratio
        const updateViewportSize = () => {
          const w = Math.max(1, container.clientWidth);
          const h = Math.max(1, container.clientHeight);
          const aspect = w / h;
          const preset = QUALITY_PRESETS[qualityRef.current];
          const dpr = Math.min(window.devicePixelRatio || 1, preset.maxDpr);

          // Reference composition is 9:16 (0.5625). If narrower than 9:16, step camera back slightly.
          const refAspect = 9 / 16;
          aspectScale = aspect < refAspect ? refAspect / aspect : 1.0;

          camera.aspect = aspect;
          camera.updateProjectionMatrix();

          renderer.setPixelRatio(dpr);
          renderer.setSize(w, h, false);
          composer.setPixelRatio(dpr);
          composer.setSize(w, h);
          bloomPass.resolution.set(w * dpr, h * dpr);
        };

        const applyQuality = (level: QualityLevel) => {
          const preset = QUALITY_PRESETS[level];
          particleBundle.geometry.instanceCount = Math.min(
            preset.particleCount,
            particleBundle.totalCount
          );
          bloomPass.enabled = preset.bloomEnabled;
          updateViewportSize();
        };

        const applyCameraFromState = () => {
          const c = director.cameraState;
          const r = c.radius * aspectScale;
          camera.position.set(
            Math.sin(c.azimuth) * r,
            c.camY,
            Math.cos(c.azimuth) * r
          );
          camera.lookAt(c.lookX, c.lookY, c.lookZ);
          if (Math.abs(camera.fov - c.fov) > 0.01) {
            camera.fov = c.fov;
            camera.updateProjectionMatrix();
          }
        };

        const applyUniforms = (elapsedTime: number) => {
          const ps = director.particleState;
          const bs = director.bloomState;
          const preset = QUALITY_PRESETS[qualityRef.current];

          materials.particleUniforms.uTime.value = elapsedTime;
          materials.particleUniforms.uIntroProgress.value = ps.introProgress;
          materials.particleUniforms.uFormProgress.value = ps.formProgress;
          materials.particleUniforms.uBloomProgress.value = bs.bloomProgress;
          materials.particleUniforms.uAmbientMotion.value = ps.ambientMotion;
          materials.particleUniforms.uGlobalOpacity.value = ps.globalOpacity;
          materials.particleUniforms.uMacroClarity.value = ps.macroClarity;
          materials.particleUniforms.uHighlightAmount.value = ps.highlightAmount;

          materials.occlusionUniforms.uBloomProgress.value = bs.bloomProgress;
          materials.occlusionUniforms.uOcclusionOpacity.value = ps.occlusionOpacity;

          ambientTypography.uniforms.uTime.value = elapsedTime;
          ambientTypography.uniforms.uOpacity.value = ps.ambientTypographyOpacity;
          ambientTypography.uniforms.uMotion.value = ps.ambientMotion;

          stardust.uniforms.uTime.value = elapsedTime;
          stardust.uniforms.uOpacity.value = ps.stardustOpacity;

          bloomPass.strength = bs.bloomGlowStrength * preset.bloomScale;
        };

        const renderSingleFrame = () => {
          const t = director.timeline.time();
          applyUniforms(t);
          if (!isInteractive) {
            applyCameraFromState();
          } else {
            controls.update();
          }
          if (QUALITY_PRESETS[qualityRef.current].bloomEnabled) {
            composer.render();
          } else {
            renderer.render(scene, camera);
          }
        };

        const getTelemetrySnapshot = (): PlaybackTelemetry => ({
          time: director.timeline.time(),
          duration: TOTAL_DURATION_SECONDS,
          isPlaying,
          isInteractive,
          isMuted: score.getMuted(),
          audioActive: score.isRunning(),
          fps: currentFps,
          particleCount: particleBundle.geometry.instanceCount,
        });

        const syncTelemetry = () => {
          onTelemetry(getTelemetrySnapshot());
        };

        applyQuality(qualityRef.current);

        const resizeObserver = new ResizeObserver(() => {
          updateViewportSize();
          renderSingleFrame();
        });
        resizeObserver.observe(container);

        engineRef.current = {
          director,
          score,
          controls,
          camera,
          renderer,
          composer,
          bloomPass,
          particleGeo: particleBundle.geometry,
          get isInteractive() {
            return isInteractive;
          },
          set isInteractive(v: boolean) {
            isInteractive = v;
          },
          get isPlaying() {
            return isPlaying;
          },
          set isPlaying(v: boolean) {
            isPlaying = v;
          },
          applyCameraFromState,
          applyQuality,
          renderSingleFrame,
          enterInteractive: enterInteractiveMode,
          resetInteractiveCamera,
          syncTelemetry,
        };

        // Expose deterministic director handle for automated verification & inspection
        window.__ROSE_DIRECTOR__ = {
          seek: (seconds: number) => {
            isInteractive = false;
            isPlaying = false;
            controls.enabled = false;
            director.timeline.pause();
            director.timeline.time(
              Math.max(0, Math.min(TOTAL_DURATION_SECONDS, seconds)),
              false
            );
            renderSingleFrame();
            syncTelemetry();
          },
          play: () => {
            isInteractive = false;
            isPlaying = true;
            controls.enabled = false;
            director.timeline.play();
            syncTelemetry();
          },
          pause: () => {
            isPlaying = false;
            director.timeline.pause();
            syncTelemetry();
          },
          replay: () => {
            isInteractive = false;
            isPlaying = true;
            controls.enabled = false;
            director.timeline.restart();
            syncTelemetry();
          },
          enterInteractive: enterInteractiveMode,
          getState: getTelemetrySnapshot,
        };

        onReady({
          totalParticles: roseData.counts.total,
          languageCount: atlas.count,
        });

        // Optional URL timestamp & camera angle parameters for deterministic 360-degree visual QA:
        // e.g. ?t=24&hud=0&view=front|side|34|top|back|macro or ?t=24&hud=0&angle=90&camY=2.5
        const urlParams = new URLSearchParams(window.location.search);
        const seekParam = urlParams.get('t');
        const viewParam = urlParams.get('view');
        const angleParam = urlParams.get('angle');
        const camYParam = urlParams.get('camY');
        const radiusParam = urlParams.get('radius');
        const lookYParam = urlParams.get('lookY');

        const initialSeek = seekParam !== null ? Number(seekParam) : NaN;
        if (Number.isFinite(initialSeek) || viewParam || angleParam) {
          isPlaying = false;
          const clamped = Number.isFinite(initialSeek)
            ? Math.max(0, Math.min(TOTAL_DURATION_SECONDS, initialSeek))
            : 24.0;
          director.timeline.pause();
          director.timeline.time(clamped, false);

          if (viewParam === 'front') {
            Object.assign(director.cameraState, { azimuth: 0.0, radius: 14.8, camY: 1.3, lookX: 0, lookY: -0.78, lookZ: 0, fov: 39 });
          } else if (viewParam === 'side') {
            Object.assign(director.cameraState, { azimuth: Math.PI * 0.5, radius: 14.8, camY: 1.8, lookX: 0, lookY: -0.78, lookZ: 0, fov: 39 });
          } else if (viewParam === '34') {
            Object.assign(director.cameraState, { ...HERO_CAMERA_STATE });
          } else if (viewParam === 'top') {
            Object.assign(director.cameraState, { azimuth: 0.28, radius: 5.0, camY: 9.2, lookX: 0, lookY: 0.95, lookZ: 0, fov: 38 });
          } else if (viewParam === 'back') {
            Object.assign(director.cameraState, { azimuth: Math.PI, radius: 14.8, camY: 4.2, lookX: 0, lookY: -0.78, lookZ: 0, fov: 39 });
          }

          if (angleParam !== null && Number.isFinite(Number(angleParam))) {
            director.cameraState.azimuth = (Number(angleParam) * Math.PI) / 180;
          }
          if (camYParam !== null && Number.isFinite(Number(camYParam))) {
            director.cameraState.camY = Number(camYParam);
          }
          if (radiusParam !== null && Number.isFinite(Number(radiusParam))) {
            director.cameraState.radius = Number(radiusParam);
          }
          if (lookYParam !== null && Number.isFinite(Number(lookYParam))) {
            director.cameraState.lookY = Number(lookYParam);
          }

          renderSingleFrame();
          syncTelemetry();
        } else {
          // Start the 29-second cinematic film & romantic musical score
          director.timeline.play(0);
          void score.play(0);
        }

        let lastNow = performance.now();
        let ambientClock = 0;
        let fpsFrames = 0;
        let fpsLastSample = lastNow;
        let telemetryLastEmit = lastNow;

        const tick = (now: number) => {
          if (disposed) return;
          rafId = requestAnimationFrame(tick);

          const dt = Math.min(0.05, (now - lastNow) * 0.001);
          lastNow = now;

          if (isInteractive || isPlaying) {
            ambientClock += dt;
          }

          const shaderTime = isInteractive
            ? TOTAL_DURATION_SECONDS + ambientClock
            : director.timeline.time();

          applyUniforms(shaderTime);

          if (isInteractive) {
            controls.update();
          } else {
            applyCameraFromState();
          }

          if (QUALITY_PRESETS[qualityRef.current].bloomEnabled) {
            composer.render();
          } else {
            renderer.render(scene, camera);
          }

          fpsFrames++;
          if (now - fpsLastSample >= 500) {
            currentFps = Math.round((fpsFrames * 1000) / (now - fpsLastSample));
            fpsFrames = 0;
            fpsLastSample = now;
          }

          if (now - telemetryLastEmit >= 65) {
            telemetryLastEmit = now;
            syncTelemetry();
          }
        };

        rafId = requestAnimationFrame(tick);

        // Cleanup registration
        return () => {
          resizeObserver.disconnect();
          controls.dispose();
          director.dispose();
          score.dispose();
          ambientTypography.dispose();
          stardust.dispose();
          composer.dispose();
          materials.dispose();
          particleBundle.dispose();
          roseData.occlusionGeometry.dispose();
          atlas.dispose();
          renderer.dispose();
          if (renderer.domElement.parentNode === container) {
            container.removeChild(renderer.domElement);
          }
          delete window.__ROSE_DIRECTOR__;
          engineRef.current = null;
        };
      };

      let cleanupFn: (() => void) | undefined;
      init().then((fn) => {
        if (disposed) {
          fn?.();
        } else {
          cleanupFn = fn;
        }
      });

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        cleanupFn?.();
      };
    }, [onReady, onTelemetry]);

    return (
      <div
        ref={containerRef}
        className="rose-canvas-host"
        aria-label="Language of Love — 3D Multilingual Text Particle Rose"
      />
    );
  }
);
