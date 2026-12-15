/**
 * Audio engine synchronized with the 29-second cinematic 3D rose sequence.
 * Plays `/audio/angel-love-you.m4a` straight through naturally from start to finish
 * (no artificial looping/repeating) with a smooth fade-in and musical fade-out.
 */

const AUDIO_URL = `${import.meta.env.BASE_URL}audio/angel-love-you.m4a`;
// Clean cutoff right before the non-song closing SFX that starts at 25.0s in the source clip
const TRACK_END_SEC = 24.85;
const FADE_OUT_DURATION_SEC = 2.4;

export class RomanticFilmScore {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private decodedBuffer: AudioBuffer | null = null;
  private loadPromise: Promise<AudioBuffer | null> | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private isMuted = false;
  private isPlaying = false;
  private currentOffset = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = this.isMuted ? 0 : 0.85;
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
    }
    return this.ctx;
  }

  private async ensureBuffer(): Promise<AudioBuffer | null> {
    if (this.decodedBuffer) return this.decodedBuffer;
    const ctx = this.ensureContext();
    if (!ctx) return null;

    if (!this.loadPromise) {
      this.loadPromise = fetch(AUDIO_URL)
        .then((res) => {
          if (!res.ok) throw new Error(`Failed to fetch soundtrack (${res.status})`);
          return res.arrayBuffer();
        })
        .then((arr) => ctx.decodeAudioData(arr))
        .then((buffer) => {
          this.decodedBuffer = buffer;
          return buffer;
        })
        .catch(() => null);
    }
    return this.loadPromise;
  }

  private stopActiveSource(): void {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Already stopped/disconnected
      }
      this.activeSource = null;
    }
  }

  /**
   * Plays the track straight through once from `offsetSec` with no looping
   * and a smooth fade-out at the end of the track.
   */
  private startStraightPlayback(offsetSec: number): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    const buffer = this.decodedBuffer;
    if (!ctx || !master || !buffer) return;

    this.stopActiveSource();

    const trackDuration = Math.min(buffer.duration, TRACK_END_SEC);
    const startOffset = Math.max(0, offsetSec);
    if (startOffset >= trackDuration - 0.05) return;

    const remaining = trackDuration - startOffset;
    const now = ctx.currentTime + 0.02;

    const targetVol = this.isMuted ? 0 : 0.85;
    const fadeOutStartOffset = Math.max(0, trackDuration - FADE_OUT_DURATION_SEC);
    const fadeOutStartDelta = Math.max(0, fadeOutStartOffset - startOffset);

    master.gain.cancelScheduledValues(now);
    if (startOffset >= fadeOutStartOffset) {
      const progress = Math.min(1, (startOffset - fadeOutStartOffset) / FADE_OUT_DURATION_SEC);
      master.gain.setValueAtTime(targetVol * (1 - progress), now);
    } else {
      master.gain.setValueAtTime(targetVol * 0.001, now);
      master.gain.linearRampToValueAtTime(targetVol, now + 0.35);
      master.gain.setValueAtTime(targetVol, now + fadeOutStartDelta);
    }
    master.gain.linearRampToValueAtTime(0.0001, now + remaining);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = false;
    src.connect(master);
    src.onended = () => {
      if (this.activeSource === src) {
        this.activeSource = null;
      }
    };

    src.start(now, startOffset, remaining);
    src.stop(now + remaining + 0.01);
    this.activeSource = src;
  }

  public async play(offsetSec = 0): Promise<boolean> {
    this.currentOffset = offsetSec;
    this.isPlaying = true;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const buffer = await this.ensureBuffer();
    if (!buffer || !this.isPlaying) return false;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }

    if (ctx.state === 'running' && this.isPlaying) {
      this.startStraightPlayback(this.currentOffset);
      return true;
    }
    return false;
  }

  public pause(): void {
    this.isPlaying = false;
    this.stopActiveSource();
  }

  public async seek(offsetSec: number, shouldPlay: boolean): Promise<void> {
    this.currentOffset = offsetSec;
    this.stopActiveSource();
    if (shouldPlay) {
      await this.play(offsetSec);
    }
  }

  public async unlock(currentTimelineTime: number): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const buffer = await this.ensureBuffer();
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }

    if (ctx.state === 'running' && buffer && this.isPlaying && !this.activeSource) {
      this.startStraightPlayback(currentTimelineTime);
    }
    return ctx.state === 'running';
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.linearRampToValueAtTime(muted ? 0 : 0.85, now + 0.15);
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public isRunning(): boolean {
    return this.ctx?.state === 'running';
  }

  public getOffset(): number {
    return this.currentOffset;
  }

  public dispose(): void {
    this.stopActiveSource();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
