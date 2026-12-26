// Bulletproof iOS Safari / iOS PWA / Android Audio Engine
// Solves WebKit's IndexedDB Blob + blob: URL MEDIA_ERR_SRC_NOT_SUPPORTED + async user-gesture loss bugs.
// Uses Web Audio API (AudioContext + decodeAudioData) unlocked synchronously inside the user tap,
// with navigator.audioSession='playback' (iOS 17+ silent-switch bypass) + direct static URL fallback.

const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

type PitchAudioEl = HTMLAudioElement & {
  preservesPitch?: boolean;
  mozPreservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
};

let sharedCtx: AudioContext | null = null;
let sharedHtmlAudio: HTMLAudioElement | null = null;
let iosAudioUnlocked = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedCtx && sharedCtx.state !== 'closed') return sharedCtx;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    sharedCtx = new Ctor();
    return sharedCtx;
  } catch {
    return null;
  }
}

function getFallbackHtmlAudio(): HTMLAudioElement {
  if (!sharedHtmlAudio) {
    sharedHtmlAudio = new Audio();
    sharedHtmlAudio.preload = 'auto';
    sharedHtmlAudio.setAttribute('playsinline', 'true');
    sharedHtmlAudio.setAttribute('webkit-playsinline', 'true');
  }
  return sharedHtmlAudio;
}

function applyHtmlPitchRate(el: HTMLAudioElement, rate: number): void {
  const p = el as PitchAudioEl;
  p.preservesPitch = true;
  p.mozPreservesPitch = true;
  p.webkitPreservesPitch = true;
  el.defaultPlaybackRate = rate;
  el.playbackRate = rate;
}

/**
 * MUST be called SYNCHRONOUSLY as the first line inside a user click/tap handler
 * BEFORE any `await` (IndexedDB / fetch). Unlocks both Web Audio API and iOS hardware audio session.
 */
export function unlockIosAudioSync(): void {
  if (typeof window === 'undefined') return;

  // iOS 17+: force playback audio session so Web Audio plays even if physical Mute/Silent switch is ON!
  try {
    const nav = navigator as unknown as { audioSession?: { type: string } };
    if (nav.audioSession) {
      nav.audioSession.type = 'playback';
    }
  } catch {
    // Ignore on non-iOS browsers
  }

  // 1. Unlock Web Audio API AudioContext synchronously
  const ctx = getAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      if (!iosAudioUnlocked) {
        const silentBuf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silentBuf;
        src.connect(ctx.destination);
        src.start(0);
      }
    } catch {
      // Ignore
    }
  }

  // 2. Also unlock iOS 15/16 AVAudioSession playback channel via disposable silent <audio>
  if (!iosAudioUnlocked) {
    iosAudioUnlocked = true;
    try {
      const probe = new Audio(SILENT_WAV_DATA_URI);
      probe.muted = false;
      probe.setAttribute('playsinline', 'true');
      const p = probe.play();
      if (p) {
        p.then(() => {
          probe.pause();
          probe.src = '';
        }).catch(() => {
          iosAudioUnlocked = false;
        });
      }
    } catch {
      // Ignore
    }
  }
}

function decodeAudioBytes(ctx: AudioContext, rawBytes: ArrayBuffer): Promise<AudioBuffer> {
  // Copy buffer because WebKit detaches the input ArrayBuffer on decodeAudioData
  const copy = rawBytes.slice(0);
  return new Promise<AudioBuffer>((resolve, reject) => {
    try {
      const maybePromise = ctx.decodeAudioData(
        copy,
        (decoded) => resolve(decoded),
        (err) => reject(err ?? new Error('decodeAudioData failed')),
      );
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(resolve, reject);
      }
    } catch (err) {
      reject(err);
    }
  });
}

function arrayBufferToDataUri(buf: ArrayBuffer, mimeType = 'audio/mp4'): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mimeType};base64,${btoa(bin)}`;
}

export interface PlayOptions {
  arrayBuffer?: ArrayBuffer | null;
  blob?: Blob | null;
  staticUrl?: string | null;
  playbackRate?: number;
  onPlay?: () => void;
  onPause?: () => void;
  onEnded?: () => void;
  onError?: () => void;
  onDuration?: (sec: number) => void;
  onTimeUpdate?: (sec: number) => void;
}

class IosBulletproofPlayer {
  private mode: 'idle' | 'webaudio' | 'html' = 'idle';
  private activeBuffer: AudioBuffer | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private startedAtCtxTime = 0;
  private offsetSec = 0;
  private paused = false;
  private rate = 1.15;
  private callbacks: Pick<PlayOptions, 'onPlay' | 'onPause' | 'onEnded' | 'onError' | 'onDuration' | 'onTimeUpdate'> = {};
  private tickTimer: number | null = null;
  private playSeq = 0;

  private clearTick(): void {
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private startTick(): void {
    this.clearTick();
    if (!this.callbacks.onTimeUpdate) return;
    this.tickTimer = window.setInterval(() => {
      if (this.mode === 'webaudio' && !this.paused && sharedCtx && this.activeBuffer) {
        const elapsed = (sharedCtx.currentTime - this.startedAtCtxTime) * this.rate;
        const pos = Math.min(this.activeBuffer.duration, this.offsetSec + Math.max(0, elapsed));
        this.callbacks.onTimeUpdate?.(pos);
      } else if (this.mode === 'html' && sharedHtmlAudio && !sharedHtmlAudio.paused) {
        this.callbacks.onTimeUpdate?.(sharedHtmlAudio.currentTime || 0);
      }
    }, 250);
  }

  public isPlaying(): boolean {
    if (this.mode === 'webaudio') return Boolean(this.activeSource) && !this.paused;
    if (this.mode === 'html') return sharedHtmlAudio !== null && !sharedHtmlAudio.paused;
    return false;
  }

  public isPaused(): boolean {
    if (this.mode === 'webaudio') return Boolean(this.activeBuffer) && this.paused;
    if (this.mode === 'html') return sharedHtmlAudio !== null && Boolean(sharedHtmlAudio.src) && sharedHtmlAudio.paused;
    return false;
  }

  public getCurrentTime(): number {
    if (this.mode === 'webaudio' && this.activeBuffer) {
      if (this.paused || !sharedCtx) return this.offsetSec;
      const elapsed = (sharedCtx.currentTime - this.startedAtCtxTime) * this.rate;
      return Math.min(this.activeBuffer.duration, this.offsetSec + Math.max(0, elapsed));
    }
    if (this.mode === 'html' && sharedHtmlAudio) {
      return sharedHtmlAudio.currentTime || 0;
    }
    return 0;
  }

  public stop(silent = true): void {
    this.playSeq++;
    this.clearTick();
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.activeSource = null;
    }
    this.activeBuffer = null;
    this.offsetSec = 0;
    this.paused = false;

    if (sharedHtmlAudio) {
      sharedHtmlAudio.onended = null;
      sharedHtmlAudio.onerror = null;
      sharedHtmlAudio.onloadedmetadata = null;
      sharedHtmlAudio.pause();
      try {
        sharedHtmlAudio.currentTime = 0;
      } catch {
        // Ignore
      }
    }
    this.mode = 'idle';
    if (!silent) {
      this.callbacks.onPause?.();
    }
  }

  public pause(): void {
    if (this.mode === 'webaudio' && this.activeSource && !this.paused && sharedCtx) {
      const elapsed = (sharedCtx.currentTime - this.startedAtCtxTime) * this.rate;
      this.offsetSec = Math.min(
        this.activeBuffer?.duration ?? 0,
        this.offsetSec + Math.max(0, elapsed),
      );
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Ignore
      }
      this.activeSource = null;
      this.paused = true;
      this.clearTick();
      this.callbacks.onPause?.();
    } else if (this.mode === 'html' && sharedHtmlAudio && !sharedHtmlAudio.paused) {
      sharedHtmlAudio.pause();
      this.paused = true;
      this.clearTick();
      this.callbacks.onPause?.();
    }
  }

  public async resume(): Promise<boolean> {
    unlockIosAudioSync();
    if (this.mode === 'webaudio' && this.activeBuffer && this.paused) {
      return this.startWebAudioFromOffset(this.offsetSec, this.playSeq);
    }
    if (this.mode === 'html' && sharedHtmlAudio && sharedHtmlAudio.src) {
      try {
        applyHtmlPitchRate(sharedHtmlAudio, this.rate);
        await sharedHtmlAudio.play();
        this.paused = false;
        this.startTick();
        this.callbacks.onPlay?.();
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  public seek(sec: number): void {
    const safe = Math.max(0, sec);
    if (this.mode === 'webaudio' && this.activeBuffer) {
      const clamped = Math.min(this.activeBuffer.duration, safe);
      if (this.paused) {
        this.offsetSec = clamped;
        this.callbacks.onTimeUpdate?.(clamped);
      } else {
        void this.startWebAudioFromOffset(clamped, this.playSeq);
      }
    } else if (this.mode === 'html' && sharedHtmlAudio) {
      try {
        sharedHtmlAudio.currentTime = safe;
        this.callbacks.onTimeUpdate?.(safe);
      } catch {
        // Ignore
      }
    }
  }

  public setPlaybackRate(nextRate: number): void {
    if (!Number.isFinite(nextRate) || nextRate <= 0) return;
    if (this.mode === 'webaudio' && this.activeSource && !this.paused && sharedCtx && this.activeBuffer) {
      // Checkpoint current offset before changing playbackRate so elapsed math stays exact
      const elapsed = (sharedCtx.currentTime - this.startedAtCtxTime) * this.rate;
      this.offsetSec = Math.min(this.activeBuffer.duration, this.offsetSec + Math.max(0, elapsed));
      this.startedAtCtxTime = sharedCtx.currentTime;
      this.rate = nextRate;
      try {
        this.activeSource.playbackRate.value = nextRate;
      } catch {
        // Ignore
      }
    } else {
      this.rate = nextRate;
    }
    if (this.mode === 'html' && sharedHtmlAudio) {
      applyHtmlPitchRate(sharedHtmlAudio, nextRate);
    }
  }

  private async startWebAudioFromOffset(offset: number, seq: number): Promise<boolean> {
    const ctx = getAudioContext();
    if (!ctx || !this.activeBuffer) return false;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Ignore
      }
    }
    if (seq !== this.playSeq || !this.activeBuffer) return false;

    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Ignore
      }
      this.activeSource = null;
    }

    const src = ctx.createBufferSource();
    src.buffer = this.activeBuffer;
    src.playbackRate.value = this.rate;
    src.connect(ctx.destination);

    const safeOffset = Math.max(0, Math.min(offset, Math.max(0, this.activeBuffer.duration - 0.05)));
    this.offsetSec = safeOffset;
    this.startedAtCtxTime = ctx.currentTime;
    this.paused = false;
    this.activeSource = src;
    this.mode = 'webaudio';

    src.onended = () => {
      if (seq !== this.playSeq || this.paused) return;
      this.activeSource = null;
      this.offsetSec = 0;
      this.clearTick();
      this.callbacks.onTimeUpdate?.(0);
      this.callbacks.onEnded?.();
    };

    try {
      src.start(0, safeOffset);
      this.startTick();
      this.callbacks.onPlay?.();
      return true;
    } catch {
      return false;
    }
  }

  public async play(opts: PlayOptions): Promise<boolean> {
    this.stop(true);
    const seq = ++this.playSeq;
    this.rate = opts.playbackRate ?? this.rate;
    this.callbacks = {
      onPlay: opts.onPlay,
      onPause: opts.onPause,
      onEnded: opts.onEnded,
      onError: opts.onError,
      onDuration: opts.onDuration,
      onTimeUpdate: opts.onTimeUpdate,
    };

    // Extract raw bytes cleanly (works even from old IndexedDB Blobs!)
    let bytes: ArrayBuffer | null = opts.arrayBuffer ?? null;
    if (!bytes && opts.blob && opts.blob.size > 256) {
      try {
        bytes = await opts.blob.arrayBuffer();
      } catch {
        bytes = null;
      }
    }
    if (seq !== this.playSeq) return false;

    // PATH 1 (PRIMARY): Web Audio API (100% iOS Safari / PWA / Offline / IndexedDB Safe!)
    const ctx = getAudioContext();
    if (ctx && bytes && bytes.byteLength > 256) {
      try {
        const decoded = await decodeAudioBytes(ctx, bytes);
        if (seq !== this.playSeq) return false;
        this.activeBuffer = decoded;
        this.callbacks.onDuration?.(decoded.duration);
        const started = await this.startWebAudioFromOffset(0, seq);
        if (started) return true;
      } catch {
        // Fall through to HTMLAudioElement fallback
      }
    }

    if (seq !== this.playSeq) return false;

    // PATH 2 (FALLBACK): Direct HTTPS staticUrl OR base64 data URI (NEVER blob: URL on iOS!)
    const fallbackSrc =
      opts.staticUrl ||
      (bytes && bytes.byteLength > 256 && bytes.byteLength < 6_000_000
        ? arrayBufferToDataUri(bytes, opts.blob?.type || 'audio/mp4')
        : null);

    if (!fallbackSrc) {
      this.callbacks.onError?.();
      return false;
    }

    const el = getFallbackHtmlAudio();
    this.mode = 'html';
    this.paused = false;
    el.src = fallbackSrc;
    el.load();
    applyHtmlPitchRate(el, this.rate);

    el.onloadedmetadata = () => {
      if (seq !== this.playSeq) return;
      applyHtmlPitchRate(el, this.rate);
      if (Number.isFinite(el.duration) && el.duration > 0) {
        this.callbacks.onDuration?.(el.duration);
      }
    };
    el.onended = () => {
      if (seq !== this.playSeq) return;
      this.clearTick();
      this.callbacks.onTimeUpdate?.(0);
      this.callbacks.onEnded?.();
    };
    el.onerror = () => {
      if (seq !== this.playSeq) return;
      this.clearTick();
      this.callbacks.onError?.();
    };

    try {
      await el.play();
      if (seq !== this.playSeq) {
        el.pause();
        return false;
      }
      applyHtmlPitchRate(el, this.rate);
      this.startTick();
      this.callbacks.onPlay?.();
      return true;
    } catch {
      if (seq !== this.playSeq) return false;
      this.callbacks.onError?.();
      return false;
    }
  }
}

export const iosAudioPlayer = new IosBulletproofPlayer();