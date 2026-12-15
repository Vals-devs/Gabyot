import gsap from 'gsap';

export interface ParticleAnimationState {
  introProgress: number;
  formProgress: number;
  ambientMotion: number;
  globalOpacity: number;
  occlusionOpacity: number;
  macroClarity: number;
  highlightAmount: number;
  ambientTypographyOpacity: number;
  stardustOpacity: number;
}

export function createInitialParticleState(): ParticleAnimationState {
  return {
    introProgress: 0,
    formProgress: 0,
    ambientMotion: 1,
    globalOpacity: 0,
    occlusionOpacity: 0,
    macroClarity: 0,
    highlightAmount: 0,
    ambientTypographyOpacity: 0,
    stardustOpacity: 0,
  };
}

/**
 * Pure bottom-up formation from multilingual "I Love You" words (zero pre-formed rose body):
 *   0.0-5.6s : Words appear from pure black and assemble bottom-to-top (stem -> leaves -> rose petals)
 *              with occlusionOpacity = 0 so the flower is formed purely by words first!
 *   4.8-9.2s : Translucent gossamer petal veil fades in softly only AFTER the words shape the bud,
 *              blooming organically into the full translucent pink rose!
 *   9.2-15.2s: Spiral dive into emerald heart + extreme crisp ivory-white macro calligraphy glide
 *   15.2-23s : Pull-back & slow 3D orbit with twinkling pink stardust
 *   23-29s   : Centered full-rose hero composition -> smooth visual & musical fade-out
 */
export function buildParticleTimeline(state: ParticleAnimationState): gsap.core.Timeline {
  const tl = gsap.timeline();

  // 0.0-5.6s: Pure multilingual words assemble bottom-up (stem -> leaves -> inner core -> outer petals)
  // Rose body/veil remains completely invisible (0.0) until the words have formed the flower!
  tl.to(state, { globalOpacity: 1.0, duration: 0.55, ease: 'power2.out' }, 0.0);
  tl.to(state, { introProgress: 1.0, duration: 0.9, ease: 'power2.out' }, 0.0);
  tl.to(state, { formProgress: 1.0, duration: 5.6, ease: 'power1.inOut' }, 0.0);

  // Subtle ambient multilingual phrases & stardust accompany the birth of the rose
  tl.to(state, { ambientTypographyOpacity: 0.45, duration: 2.2, ease: 'sine.inOut' }, 0.8);
  tl.to(state, { stardustOpacity: 0.55, duration: 2.5, ease: 'sine.inOut' }, 1.8);

  // 4.8-7.8s: Gossamer translucent rose body fades in gently ONLY after words weave the flower
  tl.to(state, { occlusionOpacity: 0.92, duration: 3.0, ease: 'sine.inOut' }, 4.8);

  // 9.2-15.2s: Spiral dive & extreme macro calligraphy + Spotlight Highlight on single hero "I Love You"
  tl.to(state, { macroClarity: 1.0, duration: 1.2, ease: 'sine.inOut' }, 9.4);
  tl.to(state, { ambientTypographyOpacity: 0.0, duration: 0.8, ease: 'sine.inOut' }, 9.0);
  tl.to(state, { stardustOpacity: 0.15, duration: 0.8, ease: 'sine.inOut' }, 9.2);
  tl.to(state, { occlusionOpacity: 0.56, duration: 1.0, ease: 'sine.inOut' }, 10.6);

  // Hero "I Love You" spotlight builds smoothly (11.6-12.5s), holds cleanly (12.5-14.3s), fades back (14.3-15.3s)
  tl.to(state, { highlightAmount: 1.0, duration: 0.95, ease: 'power2.inOut' }, 11.65);
  tl.to(state, { highlightAmount: 0.0, duration: 1.0, ease: 'power2.inOut' }, 14.3);

  // 15.2-23.2s: Pull-back out through translucent petals into 3D orbit with twinkling stardust
  tl.to(state, { macroClarity: 0.25, duration: 1.4, ease: 'sine.inOut' }, 15.2);
  tl.to(state, { occlusionOpacity: 0.95, duration: 1.6, ease: 'sine.inOut' }, 15.4);
  tl.to(state, { stardustOpacity: 0.92, duration: 2.2, ease: 'sine.inOut' }, 15.8);
  tl.to(state, { ambientTypographyOpacity: 0.48, duration: 2.2, ease: 'sine.inOut' }, 18.0);

  // 22.8-25.5s: Serene full-rose hero composition -> synchronized fade-out right with the music end (24.85s)
  tl.to(state, { ambientMotion: 0.35, duration: 2.0, ease: 'sine.inOut' }, 22.8);
  tl.to(state, { ambientTypographyOpacity: 0.55, duration: 1.4, ease: 'sine.inOut' }, 22.8);
  tl.to(state, { globalOpacity: 0.0, duration: 1.4, ease: 'power2.inOut' }, 24.0);
  tl.to(state, { occlusionOpacity: 0.0, duration: 1.4, ease: 'power2.inOut' }, 24.0);
  tl.to(state, { ambientTypographyOpacity: 0.0, duration: 1.3, ease: 'power2.inOut' }, 24.05);
  tl.to(state, { stardustOpacity: 0.0, duration: 1.3, ease: 'power2.inOut' }, 24.05);

  return tl;
}
