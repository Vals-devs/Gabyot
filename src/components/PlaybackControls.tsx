import type { QualityLevel, PlaybackTelemetry } from './RoseScene';
import { getSceneForTime } from '../animation/masterTimeline';

interface PlaybackControlsProps {
  telemetry: PlaybackTelemetry;
  quality: QualityLevel;
  visible: boolean;
  onPlay: () => void;
  onPause: () => void;
  onReplay: () => void;
  onSeek: (seconds: number) => void;
  onEnterInteractive: () => void;
  onResetCamera: () => void;
  onToggleMute: () => void;
  onQualityChange: (level: QualityLevel) => void;
}

function formatSec(s: number): string {
  const clamped = Math.max(0, Math.floor(s));
  const m = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export function PlaybackControls({
  telemetry,
  quality,
  visible,
  onPlay,
  onPause,
  onReplay,
  onSeek,
  onEnterInteractive,
  onResetCamera,
  onToggleMute,
  onQualityChange,
}: PlaybackControlsProps) {
  const chapter = getSceneForTime(telemetry.time);
  const progressPct = (telemetry.time / telemetry.duration) * 100;

  return (
    <div className={`controls-dock ${visible ? 'is-visible' : ''}`}>
      {!telemetry.isInteractive && (
        <div className="timeline-row">
          <span className="chapter-label">{chapter.title}</span>
          <span className="time-readout">
            {formatSec(telemetry.time)} / {formatSec(telemetry.duration)}
          </span>
        </div>
      )}

      {!telemetry.isInteractive && (
        <div className="scrubber-wrap">
          <input
            type="range"
            min={0}
            max={telemetry.duration}
            step={0.05}
            value={telemetry.time}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Timeline position"
            className="scrubber-input"
            style={{
              background: `linear-gradient(90deg, rgba(244,154,194,0.82) ${progressPct}%, rgba(255,255,255,0.14) ${progressPct}%)`,
            }}
          />
        </div>
      )}

      <div className="actions-row">
        <div className="actions-group">
          {telemetry.isInteractive ? (
            <>
              <button type="button" className="ctrl-btn primary" onClick={onReplay}>
                Replay film
              </button>
              <button type="button" className="ctrl-btn" onClick={onResetCamera}>
                Reset view
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="ctrl-btn primary"
                onClick={telemetry.isPlaying ? onPause : onPlay}
              >
                {telemetry.isPlaying ? 'Pause' : 'Play'}
              </button>
              <button type="button" className="ctrl-btn" onClick={onReplay}>
                Replay
              </button>
              <button type="button" className="ctrl-btn" onClick={onEnterInteractive}>
                Explore 3D
              </button>
              <button type="button" className="ctrl-btn" onClick={onToggleMute}>
                {telemetry.isMuted ? 'Sound off' : 'Sound on'}
              </button>
            </>
          )}
        </div>

        <div className="quality-group" role="group" aria-label="Render quality">
          {(['high', 'medium', 'low'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              className={`quality-pill ${quality === lvl ? 'is-active' : ''}`}
              onClick={() => onQualityChange(lvl)}
            >
              {lvl === 'high' ? 'High' : lvl === 'medium' ? 'Med' : 'Low'}
            </button>
          ))}
        </div>
      </div>

      {telemetry.isInteractive && (
        <p className="interactive-hint">Drag to orbit · Scroll or pinch to zoom</p>
      )}
    </div>
  );
}
