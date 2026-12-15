import { useCallback, useEffect, useRef, useState } from 'react';
import { TOTAL_DURATION_SECONDS } from './animation/masterTimeline';
import { LoadingScreen } from './components/LoadingScreen';
import { PlaybackControls } from './components/PlaybackControls';
import {
  RoseScene,
  type PlaybackTelemetry,
  type QualityLevel,
  type RoseSceneHandle,
} from './components/RoseScene';

function detectInitialQuality(): QualityLevel {
  if (typeof window === 'undefined') return 'high';
  const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency ?? 8;
  if (isCoarsePointer && cores <= 4) return 'medium';
  return 'high';
}

export default function App() {
  const sceneRef = useRef<RoseSceneHandle | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const [ready, setReady] = useState(false);
  const [quality, setQuality] = useState<QualityLevel>(detectInitialQuality);
  const [controlsVisible, setControlsVisible] = useState(false);
  const [telemetry, setTelemetry] = useState<PlaybackTelemetry>({
    time: 0,
    duration: TOTAL_DURATION_SECONDS,
    isPlaying: true,
    isInteractive: false,
    isMuted: false,
    audioActive: false,
    fps: 60,
    particleCount: 22000,
  });

  const handleReady = useCallback(() => {
    setReady(true);
  }, []);

  const handleTelemetry = useCallback((next: PlaybackTelemetry) => {
    setTelemetry(next);
  }, []);

  const revealControlsBriefly = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 3200);
  }, []);

  const handleFirstGesture = useCallback(() => {
    sceneRef.current?.unlockAudio();
  }, []);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, []);

  const hideHud =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('hud') === '0';

  const showControls =
    !hideHud &&
    ready &&
    (controlsVisible || telemetry.isInteractive || !telemetry.isPlaying);

  return (
    <main className="gallery-backdrop">
      <div
        className="stage-frame"
        onPointerDown={handleFirstGesture}
        onMouseMove={revealControlsBriefly}
        onTouchStart={revealControlsBriefly}
        onMouseLeave={() => setControlsVisible(false)}
      >
        <RoseScene
          ref={sceneRef}
          quality={quality}
          onReady={handleReady}
          onTelemetry={handleTelemetry}
        />

        <LoadingScreen visible={!ready} />

        <PlaybackControls
          telemetry={telemetry}
          quality={quality}
          visible={showControls}
          onPlay={() => sceneRef.current?.play()}
          onPause={() => sceneRef.current?.pause()}
          onReplay={() => sceneRef.current?.replay()}
          onSeek={(s) => sceneRef.current?.seek(s)}
          onEnterInteractive={() => sceneRef.current?.enterInteractive()}
          onResetCamera={() => sceneRef.current?.resetInteractiveCamera()}
          onToggleMute={() => sceneRef.current?.toggleMute()}
          onQualityChange={setQuality}
        />
      </div>
    </main>
  );
}
