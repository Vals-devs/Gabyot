import gsap from 'gsap';
import type { HeroWordFocus } from '../particles/createParticleData';

export interface CameraRigState {
  azimuth: number;
  radius: number;
  camY: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  fov: number;
}

export const HERO_CAMERA_STATE: CameraRigState = {
  azimuth: 0.24,
  radius: 14.6,
  camY: 3.15,
  lookX: 0.0,
  lookY: -0.92,
  lookZ: 0.0,
  fov: 39,
};

/**
 * Camera starts LOW AT THE BOTTOM looking gently upward as multilingual words
 * weave the stem and leaves upward from the base before rising to the blooming rose!
 */
export function createInitialCameraState(): CameraRigState {
  return {
    azimuth: -0.22,
    radius: 7.4,
    camY: -5.4,
    lookX: 0.0,
    lookY: -3.6,
    lookZ: 0.0,
    fov: 40,
  };
}

/**
 * Cinematic bottom-up 29-second camera journey:
 *   00:00-00:03.2 : Starts at the bottom, rising slowly up the stem & leaves as words assemble them
 *   00:03.2-00:05.6: Cranes smoothly up to the flower crown as pink words weave the rosebud
 *   00:05.6-00:09.2: Elevates into a lush 3/4 view as the rose blooms wide open
 *   00:09.2-00:11.0: Dives into the shimmering pink spiral vortex & emerald heart
 *   00:11.0-00:15.2: Extreme macro calligraphy glide across crisp curved multilingual rows
 *   00:15.2-00:18.0: Sweeping pull-back out through translucent petals
 *   00:18.0-00:23.2: Elevated 3D showcase orbit with twinkling stardust
 *   00:23.2-00:29.0: Full-rose centered hero portrait with smooth fade-out
 */
export function buildCameraTimeline(
  cam: CameraRigState,
  heroFocus?: HeroWordFocus
): gsap.core.Timeline {
  const tl = gsap.timeline();

  // Compute exact orbital camera position facing the highlighted 3D hero "I Love You" word head-on
  const heroTargetX = heroFocus ? heroFocus.pos.x : 0.0;
  const heroTargetY = heroFocus ? heroFocus.pos.y : 1.15;
  const heroTargetZ = heroFocus ? heroFocus.pos.z : 1.35;

  const heroCamPos = heroFocus
    ? heroFocus.pos.clone().addScaledVector(heroFocus.normal, 1.38)
    : null;
  const heroCamAz = heroCamPos ? Math.atan2(heroCamPos.x, heroCamPos.z) : 0.08;
  const heroCamRad = heroCamPos ? Math.hypot(heroCamPos.x, heroCamPos.z) : 2.65;
  const heroCamY = heroCamPos ? heroCamPos.y : 1.85;

  // 00:00-00:03.2: Begin LOW at the base and rise smoothly up along the forming stem & veined leaves
  tl.to(
    cam,
    {
      azimuth: 0.14,
      radius: 8.6,
      camY: -1.85,
      lookX: 0.0,
      lookY: -1.35,
      lookZ: 0.0,
      fov: 39,
      duration: 3.2,
      ease: 'sine.inOut',
    },
    0.0
  );

  // 00:03.2-00:05.6: Crane smoothly upward to the rose head as 117-language pink words weave the petals
  tl.to(
    cam,
    {
      azimuth: 0.44,
      radius: 9.2,
      camY: 2.15,
      lookX: 0.0,
      lookY: 0.65,
      lookZ: 0.0,
      fov: 39,
      duration: 2.4,
      ease: 'power2.inOut',
    },
    3.2
  );

  // 00:05.6-00:09.2: Arc up & closer into an elevated 3/4 gaze as the rose blooms wide open
  tl.to(
    cam,
    {
      azimuth: 0.84,
      radius: 6.1,
      camY: 5.45,
      lookX: 0.0,
      lookY: 0.78,
      lookZ: 0.0,
      fov: 38,
      duration: 3.6,
      ease: 'power2.inOut',
    },
    5.6
  );

  // 00:09.2-00:11.0: Dive straight down into the spiral vortex & glowing emerald heart
  tl.to(
    cam,
    {
      azimuth: 1.04,
      radius: 1.65,
      camY: 3.55,
      lookX: 0.0,
      lookY: 0.28,
      lookZ: 0.0,
      fov: 34,
      duration: 1.8,
      ease: 'power2.inOut',
    },
    9.2
  );

  // 00:11.0-00:15.2: Extreme Macro Calligraphy Glide locking directly onto the spotlighted "I Love You"
  tl.to(
    cam,
    {
      azimuth: heroCamAz + 0.14,
      radius: heroCamRad + 0.35,
      camY: heroCamY + 0.22,
      lookX: heroTargetX,
      lookY: heroTargetY,
      lookZ: heroTargetZ,
      fov: 31,
      duration: 1.5,
      ease: 'power2.inOut',
    },
    11.0
  );
  // Intimate steady macro showcase holding cleanly on the highlighted "I Love You" (12.5-14.4s)
  tl.to(
    cam,
    {
      azimuth: heroCamAz - 0.04,
      radius: heroCamRad,
      camY: heroCamY,
      lookX: heroTargetX,
      lookY: heroTargetY,
      lookZ: heroTargetZ,
      fov: 28,
      duration: 1.9,
      ease: 'sine.inOut',
    },
    12.5
  );
  // Gentle release drift before pulling back out through the translucent petals
  tl.to(
    cam,
    {
      azimuth: heroCamAz - 0.16,
      radius: heroCamRad + 0.55,
      camY: heroCamY + 0.25,
      fov: 32,
      duration: 0.8,
      ease: 'sine.inOut',
    },
    14.4
  );

  // 00:15.2-00:18.0: Sweeping pull-back out through translucent petals into full bloom
  tl.to(
    cam,
    {
      azimuth: 0.70,
      radius: 10.6,
      camY: 4.85,
      lookX: 0.0,
      lookY: 0.42,
      lookZ: 0.0,
      fov: 39,
      duration: 2.8,
      ease: 'power2.inOut',
    },
    15.2
  );

  // 00:18.0-00:23.2: Slow cinematic elevated 3D orbit around the glowing translucent rose
  tl.to(
    cam,
    {
      azimuth: 3.05,
      radius: 10.8,
      camY: 6.40,
      lookX: 0.0,
      lookY: 0.35,
      lookZ: 0.0,
      fov: 39,
      duration: 2.8,
      ease: 'sine.inOut',
    },
    18.0
  );
  tl.to(
    cam,
    {
      azimuth: Math.PI * 2 + HERO_CAMERA_STATE.azimuth - 0.16,
      radius: 13.8,
      camY: 4.15,
      lookX: 0.0,
      lookY: -0.78,
      lookZ: 0.0,
      fov: 39,
      duration: 2.4,
      ease: 'power2.inOut',
    },
    20.8
  );

  // 00:23.0-00:25.5: Poised full-rose hero composition closing smoothly with the song
  tl.to(
    cam,
    {
      azimuth: Math.PI * 2 + HERO_CAMERA_STATE.azimuth,
      radius: HERO_CAMERA_STATE.radius,
      camY: HERO_CAMERA_STATE.camY,
      lookX: HERO_CAMERA_STATE.lookX,
      lookY: HERO_CAMERA_STATE.lookY,
      lookZ: HERO_CAMERA_STATE.lookZ,
      fov: HERO_CAMERA_STATE.fov,
      duration: 2.3,
      ease: 'power2.out',
    },
    23.0
  );

  return tl;
}
