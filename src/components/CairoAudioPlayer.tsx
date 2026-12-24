import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, Pause, Play, Volume2 } from 'lucide-react';
import { apiUrl, assetUrl } from '../lib/apiConfig';
import { getOfflineClip, putOfflineClip } from '../lib/offlineAudioDb';
import { useAserStore } from '../store/useAserStore';

const SPEEDS: Array<1 | 1.15 | 1.25 | 1.5> = [1, 1.15, 1.25, 1.5];

let sharedAudioEl: HTMLAudioElement | null = null;
let audioUnlocked = false;
let activePlayerId: string | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

function getSharedAudio(): HTMLAudioElement {
  if (!sharedAudioEl) {
    sharedAudioEl = new Audio();
    sharedAudioEl.preload = 'none';
    const anyAudio = sharedAudioEl as HTMLAudioElement & {
      preservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    anyAudio.preservesPitch = true;
    anyAudio.webkitPreservesPitch = true;
    sharedAudioEl.addEventListener('ended', () => {
      activePlayerId = null;
      notifyListeners();
    });
    sharedAudioEl.addEventListener('pause', () => {
      notifyListeners();
    });
  }
  return sharedAudioEl;
}

export function installMobileAudioUnlock(): void {
  if (typeof window === 'undefined' || audioUnlocked) return;
  const unlock = () => {
    if (audioUnlocked) return;
    audioUnlocked = true;
    const el = getSharedAudio();
    // Touch audio element cleanly inside pointerdown gesture without muting
    el.muted = false;
    window.removeEventListener('pointerdown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
}

interface CairoAudioPlayerProps {
  id: string;
  titleEn?: string;
  staticRelPath?: string;
  scriptAr: string;
  voiceName?: 'Orus' | 'Charon';
  defaultTranscriptOpen?: boolean;
}

export const CairoAudioPlayer: React.FC<CairoAudioPlayerProps> = ({
  id,
  titleEn = 'Cairo Mentor Explanation',
  staticRelPath,
  scriptAr,
  voiceName = 'Orus',
  defaultTranscriptOpen = false,
}) => {
  const audioSpeed = useAserStore((s) => s.audioSpeed);
  const setAudioSpeed = useAserStore((s) => s.setAudioSpeed);

  const [status, setStatus] = useState<'idle' | 'loading' | 'playing' | 'tap-to-play' | 'transcript-fallback'>('idle');
  const [statusNote, setStatusNote] = useState('');
  const [showTranscript, setShowTranscript] = useState(defaultTranscriptOpen);
  const [cachedBlobUrl, setCachedBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      const el = getSharedAudio();
      if (activePlayerId === id && !el.paused) {
        setStatus('playing');
      } else if (status === 'playing') {
        setStatus('idle');
      }
    };
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, [id, status]);

  useEffect(() => {
    const el = getSharedAudio();
    el.playbackRate = audioSpeed;
  }, [audioSpeed]);

  useEffect(() => {
    return () => {
      if (cachedBlobUrl) URL.revokeObjectURL(cachedBlobUrl);
    };
  }, [cachedBlobUrl]);

  const playUrl = async (url: string) => {
    const el = getSharedAudio();
    el.pause();
    el.src = url;
    el.playbackRate = audioSpeed;
    activePlayerId = id;
    try {
      await el.play();
      setStatus('playing');
      setStatusNote('');
      notifyListeners();
    } catch (err) {
      if (err instanceof Error && err.name === 'NotAllowedError') {
        setStatus('tap-to-play');
        setStatusNote('Tap to play audio');
      } else {
        setStatus('transcript-fallback');
        setShowTranscript(true);
        setStatusNote('Audio playback unavailable — Cairo transcript opened below.');
      }
    }
  };

  const handleTogglePlay = async () => {
    const el = getSharedAudio();
    if (activePlayerId === id && !el.paused) {
      el.pause();
      setStatus('idle');
      notifyListeners();
      return;
    }

    if (cachedBlobUrl) {
      await playUrl(cachedBlobUrl);
      return;
    }

    setStatus('loading');
    setStatusNote('Preparing Cairo mentor voice...');

    const storageKey = staticRelPath || id;

    // 0. Check permanent IndexedDB offline store FIRST (0ms, iOS Safari Airplane-Mode safe!)
    const offlineBlob = await getOfflineClip(storageKey);
    if (offlineBlob) {
      const blobUrl = URL.createObjectURL(offlineBlob);
      setCachedBlobUrl(blobUrl);
      await playUrl(blobUrl);
      return;
    }

    // 1. Try pre-generated .m4a asset as Blob (iOS Safari safe!)
    if (staticRelPath) {
      try {
        const url = assetUrl(staticRelPath);
        const resp = await fetch(url);
        const ct = (resp.headers.get('content-type') || '').toLowerCase();
        if (resp.ok && (ct.startsWith('audio/') || ct.includes('mp4') || ct.includes('octet-stream'))) {
          const blob = await resp.blob();
          if (blob.size > 512) {
            void putOfflineClip(storageKey, blob);
            const blobUrl = URL.createObjectURL(blob);
            setCachedBlobUrl(blobUrl);
            await playUrl(blobUrl);
            return;
          }
        }
      } catch {
        // Fall through to live /api/tts
      }
    }

    // 2. Live /api/tts via Gemini Live (90s timeout for multi-chunk uncapped walkthroughs)
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90000);
    try {
      const resp = await fetch(apiUrl('/api/tts'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: scriptAr,
          voiceName,
          voiceVariant: voiceName,
          mode: voiceName === 'Charon' ? 'ar-EG-rescue' : 'ar-EG-male',
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const ct = resp.headers.get('content-type') || '';
      if (resp.ok && ct.startsWith('audio/')) {
        const blob = await resp.blob();
        if (blob.size > 512) {
          void putOfflineClip(storageKey, blob);
          const blobUrl = URL.createObjectURL(blob);
          setCachedBlobUrl(blobUrl);
          await playUrl(blobUrl);
          return;
        }
      }
      setStatus('transcript-fallback');
      setShowTranscript(true);
      setStatusNote('Live voice offline — read the full Cairo explanation below.');
    } catch {
      clearTimeout(timeout);
      setStatus('transcript-fallback');
      setShowTranscript(true);
      setStatusNote('Live voice offline — read the full Cairo explanation below.');
    }
  };

  return (
    <div className="rounded-xl bg-[#1E293B] border border-slate-700/80 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => void handleTogglePlay()}
            disabled={status === 'loading'}
            className="min-h-[44px] px-4 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-semibold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {status === 'loading' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : status === 'playing' ? (
              <Pause className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            <span>
              {status === 'playing'
                ? 'Pause'
                : status === 'tap-to-play'
                  ? 'Tap to Play'
                  : status === 'loading'
                    ? 'Loading...'
                    : 'Listen'}
            </span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100">
              <Volume2 className="w-4 h-4 text-sky-400 shrink-0" />
              <span className="truncate">{titleEn}</span>
            </div>
            <p className="text-xs text-slate-400 truncate">
              {statusNote || `Cairo Male Mentor (${voiceName}) · Brisk ${audioSpeed}×`}
            </p>
          </div>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-700/80"
          role="group"
          aria-label="Audio playback speed"
        >
          {SPEEDS.map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => setAudioSpeed(spd)}
              className={`min-h-[34px] px-2.5 rounded-md font-mono-num text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                audioSpeed === spd
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/50'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {spd}×
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-slate-700/70 pt-2">
        <button
          type="button"
          onClick={() => setShowTranscript((v) => !v)}
          className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-sky-300 transition-colors cursor-pointer"
          aria-expanded={showTranscript}
        >
          {showTranscript ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          <span>{showTranscript ? 'Hide Cairo Transcript' : 'Show Cairo Transcript'}</span>
        </button>

        {showTranscript && (
          <p
            dir="rtl"
            className="mt-2 font-ar text-sm sm:text-base text-slate-200 bg-slate-900/70 border border-slate-800 rounded-lg p-3.5 leading-relaxed"
          >
            {scriptAr}
          </p>
        )}
      </div>
    </div>
  );
};
