import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, Loader2, Square, Trash2 } from 'lucide-react';
import { ARCHETYPES } from '../data/archetypes';
import { TOOL_UNLOCKS } from '../data/toolUnlocks';
import { assetUrl } from '../lib/apiConfig';
import {
  clearOfflineClips,
  downloadOfflineAudioPack,
  listOfflineClipKeys,
  type OfflineAudioItem,
} from '../lib/offlineAudioDb';

export const OfflineAudioCard: React.FC = () => {
  const items = useMemo<OfflineAudioItem[]>(() => {
    const briefs: OfflineAudioItem[] = ARCHETYPES.map((a) => ({
      key: a.audioFileRelPath || a.id,
      label: `${a.id} · ${a.titleAr}`,
      staticUrl: a.audioFileRelPath ? assetUrl(a.audioFileRelPath) : undefined,
      ttsText: a.audioScriptAr,
      ttsMode: 'ar-EG-male',
      voiceVariant: 'Orus',
    }));
    const rescues: OfflineAudioItem[] = Object.values(TOOL_UNLOCKS).map((t) => ({
      key: t.audioFileRelPath || t.id,
      label: `${t.id} · ${t.titleAr}`,
      staticUrl: t.audioFileRelPath ? assetUrl(t.audioFileRelPath) : undefined,
      ttsText: t.audioScriptAr,
      ttsMode: 'ar-EG-rescue',
      voiceVariant: 'Charon',
    }));
    return [...briefs, ...rescues];
  }, []);

  const [savedCount, setSavedCount] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [currentLabel, setCurrentLabel] = useState('');
  const [failedCount, setFailedCount] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    void (async () => {
      const keys = new Set(await listOfflineClipKeys());
      setSavedCount(items.filter((i) => keys.has(i.key)).length);
    })();
    return () => {
      abortRef.current?.abort();
    };
  }, [items]);

  const allReady = items.length > 0 && savedCount >= items.length;
  const pct = items.length > 0 ? Math.round((savedCount / items.length) * 100) : 0;

  const handleDownload = async () => {
    if (downloading) {
      abortRef.current?.abort();
      setDownloading(false);
      return;
    }
    const ac = new AbortController();
    abortRef.current = ac;
    setDownloading(true);
    setFailedCount(0);
    try {
      const res = await downloadOfflineAudioPack(
        items,
        (p) => {
          setSavedCount(p.done);
          setFailedCount(p.failed);
          setCurrentLabel(p.currentLabel);
        },
        ac.signal,
      );
      setSavedCount(res.done);
      setFailedCount(res.failed);
    } finally {
      setDownloading(false);
      setCurrentLabel('');
      abortRef.current = null;
    }
  };

  const handleClear = async () => {
    abortRef.current?.abort();
    setDownloading(false);
    await clearOfflineClips();
    setSavedCount(0);
    setFailedCount(0);
  };

  return (
    <div className="rounded-2xl bg-[#1E293B] border border-slate-700/80 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            {allReady ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <Download className="w-4 h-4 text-sky-400 shrink-0" />
            )}
            <span>Offline Audio Pack (iPhone / PWA)</span>
          </div>
          <p className="text-[11px] text-slate-400">
            محفوظ على جهازك للأوفلاين: <span className="font-mono-num text-slate-200 font-semibold">{savedCount} / {items.length}</span> تسجيل ({pct}%). ثبّت التطبيق من Safari ← مشاركة ← Add to Home Screen.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleDownload()}
            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              downloading
                ? 'bg-amber-500/20 border border-amber-400/60 text-amber-200'
                : allReady
                  ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                  : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
            }`}
          >
            {downloading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <Square className="w-3 h-3 fill-current" />
                <span>إيقاف ({savedCount}/{items.length})</span>
              </>
            ) : allReady ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>جاهز للأوفلاين</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>{savedCount > 0 ? 'استكمال التحميل' : 'تحميل كل الصوتيات'}</span>
              </>
            )}
          </button>

          {savedCount > 0 && !downloading && (
            <button
              type="button"
              onClick={() => void handleClear()}
              aria-label="Clear saved offline audio"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-400 hover:text-slate-200 inline-flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {(downloading || savedCount > 0) && (
        <div className="space-y-1">
          <div className="h-2 w-full rounded-full bg-slate-900 overflow-hidden border border-slate-800">
            <div
              className={`h-full transition-all duration-300 ${allReady ? 'bg-emerald-400' : 'bg-sky-400'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {downloading && currentLabel && (
            <p dir="rtl" className="text-[11px] text-sky-300 truncate">جاري الحفظ: {currentLabel}</p>
          )}
          {failedCount > 0 && !downloading && (
            <p className="text-[11px] text-amber-300">
              توقّف {failedCount} تسجيل — اضغط استكمال التحميل على الواي فاي.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
