import gsap from 'gsap';

export interface BloomAnimationState {
  bloomProgress: number;
  bloomGlowStrength: number;
}

export function createInitialBloomState(): BloomAnimationState {
  return {
    bloomProgress: 0,
    bloomGlowStrength: 0.30,
  };
}

/**
 * Coordinates the organic bloom opening strictly AFTER multilingual words finish
 * assembling the stem, leaves, and rosebud (0-5.2s), then blooms wide open (5.2-9.4s).
 */
export function buildBloomTimeline(state: BloomAnimationState): gsap.core.Timeline {
  const tl = gsap.timeline();

  tl.to(state, { bloomGlowStrength: 0.34, duration: 2.5, ease: 'sine.inOut' }, 2.2);

  // 5.2-9.4s: Lush organic blooming from word-woven rosebud into wide translucent garden rose
  tl.to(
    state,
    {
      bloomProgress: 1.0,
      duration: 4.2,
      ease: 'power2.inOut',
    },
    5.2
  );

  // Keep macro text crisp, then let the spotlighted hero "I Love You" radiate a delicate pearl-rose halo (11.8-14.4s)
  tl.to(state, { bloomGlowStrength: 0.18, duration: 1.0, ease: 'sine.inOut' }, 10.0);
  tl.to(state, { bloomGlowStrength: 0.38, duration: 0.9, ease: 'power2.inOut' }, 11.7);
  tl.to(state, { bloomGlowStrength: 0.24, duration: 0.9, ease: 'sine.inOut' }, 14.3);
  tl.to(state, { bloomGlowStrength: 0.34, duration: 1.6, ease: 'sine.inOut' }, 15.6);
  tl.to(state, { bloomGlowStrength: 0.32, duration: 2.0, ease: 'sine.inOut' }, 22.8);
  tl.to(state, { bloomGlowStrength: 0.22, duration: 2.0, ease: 'sine.out' }, 26.5);

  return tl;
}
