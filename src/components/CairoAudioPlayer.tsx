import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, Pause, Play, Volume2 } from 'lucide-react';
import { apiUrl, assetUrl } from '../lib/apiConfig';
import { iosAudioPlayer, unlockIosAudioSync } from '../lib/iosAudioPlayback';
import { getOfflineClip, putOfflineClip } from '../lib/offlineAudioDb';
import { useAserStore } from '../store/useAserStore';

const SPEEDS: Array<1 | 1.15 | 1.25 | 1.5> = [1, 1.15, 1.25, 1.5];

let audioUnlocked = false;
let activePlayerId: string | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

export function installMobileAudioUnlock(): void {
  if (typeof window === 'undefined' || audioUnlocked) return;
  const unlock = () => {
    if (audioUnlocked) return;
    audioUnlocked = true;
    unlockIosAudioSync();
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
  const [cachedBlob, setCachedBlob] = useState<Blob | null>(null);

  useEffect(() => {
    const sync = () => {
      if (activePlayerId === id && iosAudioPlayer.isPlaying()) {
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
    iosAudioPlayer.setPlaybackRate(audioSpeed);
  }, [audioSpeed]);

  const playResolvedBlob = async (blob: Blob | null, staticUrl: string | null) => {
    activePlayerId = id;
    const ok = await iosAudioPlayer.play({
      blob,
      staticUrl,
      playbackRate: audioSpeed,
      onPlay: () => {
        setStatus('playing');
        setStatusNote('');
        notifyListeners();
      },
      onPause: () => {
        if (activePlayerId === id) setStatus('idle');
        notifyListeners();
      },
      onEnded: () => {
        if (activePlayerId === id) activePlayerId = null;
        setStatus('idle');
        notifyListeners();
      },
      onError: () => {
        if (activePlayerId === id) activePlayerId = null;
        setStatus('transcript-fallback');
        setShowTranscript(true);
        setStatusNote('Audio playback unavailable — Cairo transcript opened below.');
        notifyListeners();
      },
    });
    if (!ok) {
      setStatus('transcript-fallback');
      setShowTranscript(true);
      setStatusNote('Audio playback unavailable — Cairo transcript opened below.');
    }
  };

  const handleTogglePlay = async () => {
    // MUST unlock Web Audio synchronously inside user tap BEFORE any await!
    unlockIosAudioSync();

    if (activePlayerId === id && iosAudioPlayer.isPlaying()) {
      iosAudioPlayer.pause();
      setStatus('idle');
      notifyListeners();
      return;
    }

    if (activePlayerId === id && iosAudioPlayer.isPaused()) {
      const resumed = await iosAudioPlayer.resume();
      if (resumed) {
        setStatus('playing');
        setStatusNote('');
        notifyListeners();
        return;
      }
    }

    const staticUrl = staticRelPath ? assetUrl(staticRelPath) : null;

    if (cachedBlob) {
      await playResolvedBlob(cachedBlob, staticUrl);
      return;
    }

    setStatus('loading');
    setStatusNote('Preparing Cairo mentor voice...');

    const storageKey = staticRelPath || id;

    // 0. Check permanent IndexedDB offline store FIRST (0ms, iOS Safari Airplane-Mode safe!)
    const offlineBlob = await getOfflineClip(storageKey);
    if (offlineBlob) {
      setCachedBlob(offlineBlob);
      await playResolvedBlob(offlineBlob, staticUrl);
      return;
    }

    // 1. Try pre-generated .m4a asset as Blob (decoded via Web Audio API — zero iOS blob: bug!)
    if (staticUrl) {
      try {
        const resp = await fetch(staticUrl);
        const ct = (resp.headers.get('content-type') || '').toLowerCase();
        if (resp.ok && (ct.startsWith('audio/') || ct.includes('mp4') || ct.includes('octet-stream'))) {
          const blob = await resp.blob();
          if (blob.size > 512) {
            void putOfflineClip(storageKey, blob);
            setCachedBlob(blob);
            await playResolvedBlob(blob, staticUrl);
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
          setCachedBlob(blob);
          await playResolvedBlob(blob, staticUrl);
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
