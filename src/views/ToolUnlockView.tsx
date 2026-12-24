import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, RotateCcw } from 'lucide-react';
import { ArabicWhiteboard } from '../components/ArabicWhiteboard';
import { CairoAudioPlayer } from '../components/CairoAudioPlayer';
import { useCoachContext } from '../context/CoachContext';
import { TOOL_UNLOCKS } from '../data/toolUnlocks';
import { useAserStore } from '../store/useAserStore';

export const ToolUnlockView: React.FC = () => {
  const { toolId } = useParams<{ toolId: string }>();
  const navigate = useNavigate();
  const { setScreenCtx } = useCoachContext();
  const rescueCheckpoint = useAserStore((s) => s.rescueCheckpoint);
  const completeToolUnlock = useAserStore((s) => s.completeToolUnlock);
  const setRescueCheckpoint = useAserStore((s) => s.setRescueCheckpoint);

  const tool = (toolId && TOOL_UNLOCKS[toolId]) || TOOL_UNLOCKS.T01;
  const [answers, setAnswers] = useState<Record<string, number>>({});

  useEffect(() => {
    setAnswers({});
    setScreenCtx({
      currentScreen: `90s Tool Unlock · ${tool.id}`,
      currentArchetypeId: tool.id,
      currentArchetypeTitleAr: tool.titleAr,
      currentAudioScript: tool.audioScriptAr,
      visibleControls: ['Zoom Whiteboard', 'Listen', 'Micro-Checks', 'Return to Suspended Step'],
      isSealedExam: false,
    });
  }, [tool, setScreenCtx]);

  const allCorrect = tool.microChecks.every((mc) => answers[mc.id] === mc.correctIndex);

  const handleReturnToMission = () => {
    completeToolUnlock(tool.id);
    if (rescueCheckpoint) {
      const target = rescueCheckpoint.archetypeId;
      setRescueCheckpoint(null);
      navigate(`/mission/${target}`);
    } else {
      navigate('/');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={rescueCheckpoint ? `/mission/${rescueCheckpoint.archetypeId}` : '/'}
          className="min-h-[40px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </Link>
        <span className="font-mono-num text-xs text-amber-300">
          90-Second Tool Unlock · {tool.id}
        </span>
      </div>

      <div className="rounded-xl bg-[#1E293B] border border-slate-700/80 p-5 text-right space-y-2" dir="rtl">
        <h1 className="font-ar text-xl sm:text-2xl font-bold text-slate-100">{tool.titleAr}</h1>
        <p className="text-xs text-slate-400 font-sans" dir="ltr">
          {tool.titleEn}
        </p>
        <p className="font-ar text-sm text-emerald-300 pt-1">{tool.examMarkLinkAr}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-4">
          <ArabicWhiteboard spec={tool.whiteboard} />
          <CairoAudioPlayer
            id={`tool-${tool.id}`}
            titleEn={`Tool Rescue Audio · ${tool.id}`}
            staticRelPath={tool.audioFileRelPath}
            scriptAr={tool.audioScriptAr}
            voiceName="Charon"
          />
        </div>

        <div className="lg:col-span-7 space-y-5">
          {/* 35s Worked Contrast Example */}
          <section className="rounded-xl bg-[#1E293B] border border-slate-700/80 p-5 space-y-3 text-right" dir="rtl">
            <h2 className="font-ar text-base font-bold text-slate-100">{tool.contrastTitleAr}</h2>
            <div className="rounded-lg bg-red-950/35 border border-red-500/40 p-3.5">
              <p className="font-ar text-xs font-bold text-red-300 mb-1">الفخ الشائع:</p>
              <p className="font-ar text-sm text-slate-100">{tool.wrongExampleAr}</p>
            </div>
            <div className="rounded-lg bg-emerald-950/35 border border-emerald-500/40 p-3.5">
              <p className="font-ar text-xs font-bold text-emerald-300 mb-1">التطبيق السليم:</p>
              <p className="font-ar text-sm text-slate-100">{tool.rightExampleAr}</p>
            </div>
          </section>

          {/* 40s Two Quick Micro-Checks */}
          <section className="rounded-xl bg-[#1E293B] border border-slate-700/80 p-5 space-y-5 text-right" dir="rtl">
            <h2 className="font-ar text-base font-bold text-slate-100">
              اختبار سريع للتثبيت (سؤالان في 40 ثانية)
            </h2>

            {tool.microChecks.map((mc, idx) => {
              const chosen = answers[mc.id];
              const isRight = chosen === mc.correctIndex;
              return (
                <div key={mc.id} className="space-y-2.5 pt-2 border-t border-slate-800 first:border-t-0 first:pt-0">
                  <p className="font-ar text-sm font-semibold text-slate-100">
                    {idx + 1}. {mc.promptAr}
                  </p>
                  <div className="space-y-2">
                    {mc.options.map((opt, optIdx) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [mc.id]: optIdx }))}
                        className={`w-full min-h-[48px] px-4 py-2 rounded-lg border text-right font-ar text-sm transition-colors cursor-pointer ${
                          chosen === optIdx
                            ? optIdx === mc.correctIndex
                              ? 'bg-emerald-950/50 border-emerald-500 text-emerald-200'
                              : 'bg-amber-950/40 border-amber-500 text-amber-200'
                            : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-slate-500'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  {chosen !== undefined && (
                    <p className={`font-ar text-xs ${isRight ? 'text-emerald-300' : 'text-amber-300'}`}>
                      {mc.explanationAr}
                    </p>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              disabled={!allCorrect}
              onClick={handleReturnToMission}
              className="w-full min-h-[48px] rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              dir="ltr"
            >
              {allCorrect ? <CheckCircle2 className="w-4 h-4" /> : <RotateCcw className="w-4 h-4" />}
              <span>
                {allCorrect
                  ? rescueCheckpoint
                    ? `Tool Unlocked · Resume ${rescueCheckpoint.archetypeId}`
                    : 'Tool Unlocked · Return to Cockpit'
                  : 'Answer both micro-checks correctly to unlock'}
              </span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
