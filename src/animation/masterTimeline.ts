import gsap from 'gsap';
import {
  buildBloomTimeline,
  createInitialBloomState,
  type BloomAnimationState,
} from './bloomTimeline';
import {
  buildCameraTimeline,
  createInitialCameraState,
  type CameraRigState,
} from './cameraTimeline';
import type { HeroWordFocus } from '../particles/createParticleData';
import {
  buildParticleTimeline,
  createInitialParticleState,
  type ParticleAnimationState,
} from './particleTimeline';

export const TOTAL_DURATION_SECONDS = 25.5;

export interface SceneChapter {
  index: number;
  title: string;
  start: number;
  end: number;
}

export const SCENE_CHAPTERS: readonly SceneChapter[] = [
  { index: 1, title: 'Rising from Words', start: 0, end: 3.2 },
  { index: 2, title: 'Weaving the Rose', start: 3.2, end: 5.6 },
  { index: 3, title: 'Full Bloom', start: 5.6, end: 9.2 },
  { index: 4, title: 'Spiral Heart', start: 9.2, end: 11 },
  { index: 5, title: 'Macro Calligraphy', start: 11, end: 15.2 },
  { index: 6, title: 'Pull-Back Reveal', start: 15.2, end: 18 },
  { index: 7, title: 'Translucent Orbit', start: 18, end: 23 },
  { index: 8, title: 'Full Rose', start: 23, end: 25.5 },
];

export function getSceneForTime(timeSec: number): SceneChapter {
  for (let i = SCENE_CHAPTERS.length - 1; i >= 0; i--) {
    if (timeSec >= SCENE_CHAPTERS[i].start) {
      return SCENE_CHAPTERS[i];
    }
  }
  return SCENE_CHAPTERS[0];
}

export interface MasterDirector {
  timeline: gsap.core.Timeline;
  particleState: ParticleAnimationState;
  bloomState: BloomAnimationState;
  cameraState: CameraRigState;
  dispose: () => void;
}

export function createMasterDirector(
  onComplete?: () => void,
  heroFocus?: HeroWordFocus
): MasterDirector {
  const particleState = createInitialParticleState();
  const bloomState = createInitialBloomState();
  const cameraState = createInitialCameraState();

  const timeline = gsap.timeline({
    paused: true,
    onComplete,
  });

  timeline.add(buildParticleTimeline(particleState), 0);
  timeline.add(buildBloomTimeline(bloomState), 0);
  timeline.add(buildCameraTimeline(cameraState, heroFocus), 0);

  timeline.set({}, {}, TOTAL_DURATION_SECONDS);

  return {
    timeline,
    particleState,
    bloomState,
    cameraState,
    dispose: () => {
      timeline.kill();
    },
  };
}
