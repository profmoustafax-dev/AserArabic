import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, KeyRound, ShieldCheck } from 'lucide-react';
import { CorrectAndTransformWidget } from '../components/widgets/CorrectAndTransformWidget';
import { ExpressionRubricWidget } from '../components/widgets/ExpressionRubricWidget';
import { ExtractFromPassageWidget } from '../components/widgets/ExtractFromPassageWidget';
import { IrabStepperWidget } from '../components/widgets/IrabStepperWidget';
import { ReadingPoetryWidget } from '../components/widgets/ReadingPoetryWidget';
import { useCoachContext } from '../context/CoachContext';
import { ARCHETYPE_MAP } from '../data/archetypes';
import { roundHalf } from '../engine/grading';
import type { GradeResult } from '../types/curriculum';

const MOCK_IDS = ['A01', 'A02', 'A06', 'A09', 'A14', 'A17'] as const;

export const ScaffoldedMockView: React.FC = () => {
  const { setScreenCtx } = useCoachContext();
  const [stepIdx, setStepIdx] = useState(0);
  const [unlockedHints, setUnlockedHints] = useState<Record<string, boolean>>({});
  const [scores, setScores] = useState<Record<string, { earned: number; max: number }>>({});
  const [finished, setFinished] = useState(false);

  const items = MOCK_IDS.map((id) => ARCHETYPE_MAP[id]).filter(Boolean);
  const currentArch = items[stepIdx] || items[0];
  const currentVariant = currentArch.variants[1] || currentArch.variants[0]; // Prefer unseen clone!

  const hintUnlocked = Boolean(unlockedHints[currentArch.id]);
  const effectiveMax = hintUnlocked
    ? Math.max(0.5, roundHalf(currentArch.maxMarks - 0.5))
    : currentArch.maxMarks;

  useEffect(() => {
    setScreenCtx({
      currentScreen: 'Layer 3 · Scaffolded Practice Mock',
      currentArchetypeId: currentArch.id,
      currentArchetypeTitleAr: currentArch.titleAr,
      currentAudioScript: currentArch.audioScriptAr,
      visibleControls: ['Unlock Next Checkpoint (-0.5m)', 'Check Step', 'Next Question'],
      isSealedExam: false,
    });
  }, [currentArch, setScreenCtx]);

  const handleGraded = (res: GradeResult) => {
    const cappedEarned = Math.min(effectiveMax, res.earnedMarks);
    setScores((prev) => ({
      ...prev,
      [currentArch.id]: { earned: cappedEarned, max: currentArch.maxMarks },
    }));
  };

  const totalEarned = roundHalf(Object.values(scores).reduce((s, v) => s + v.earned, 0));
  const totalMax = roundHalf(items.reduce((s, a) => s + a.maxMarks, 0));

  const renderChallenge = () => {
    const c = currentVariant.challenge;
    const key = `mock-${currentArch.id}`;
    switch (c.type) {
      case 'irab_stepper':
        return (
          <IrabStepperWidget
            key={key}
            spec={c}
            maxMarks={effectiveMax}
            showHint={hintUnlocked}
            onGraded={handleGraded}
          />
        );
      case 'extract_passage':
        return (
          <ExtractFromPassageWidget
            key={key}
            spec={c}
            maxMarks={effectiveMax}
            showHint={hintUnlocked}
            onGraded={handleGraded}
          />
        );
      case 'correct_transform':
        return (
          <CorrectAndTransformWidget
            key={key}
            spec={c}
            maxMarks={effectiveMax}
            showHint={hintUnlocked}
            onGraded={handleGraded}
          />
        );
      case 'reading_poetry':
        return (
          <ReadingPoetryWidget
            key={key}
            spec={c}
            maxMarks={effectiveMax}
            showHint={hintUnlocked}
            onGraded={handleGraded}
          />
        );
      case 'expression_rubric':
        return (
          <ExpressionRubricWidget
            key={key}
            spec={c}
            maxMarks={effectiveMax}
            showHint={hintUnlocked}
            onGraded={handleGraded}
          />
        );
    }
  };

  if (finished) {
    const pct = totalMax > 0 ? Math.round((totalEarned / totalMax) * 100) : 0;
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="rounded-2xl bg-[#1E293B] border border-slate-700 p-6 space-y-4">
          <p className="text-xs text-amber-300 font-medium">
            Practice Estimate · Supported Mock Summary
          </p>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h1 className="text-2xl font-bold text-slate-100">Scaffolded Mock Complete</h1>
            <div className="font-mono-num text-3xl font-bold text-emerald-400">
              {totalEarned} / {totalMax} m ({pct}%)
            </div>
          </div>

          <div className="divide-y divide-slate-800 border-t border-slate-800 pt-2">
            {items.map((a) => {
              const sc = scores[a.id];
              return (
                <div key={a.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="text-right flex-1" dir="rtl">
                    <p className="font-ar text-sm font-semibold text-slate-100">{a.titleAr}</p>
                    <p className="text-xs text-slate-400" dir="ltr">
                      {a.code} · {unlockedHints[a.id] ? 'Checkpoint used (−0.5m cap)' : 'Independent'}
                    </p>
                  </div>
                  <span className="font-mono-num text-sm font-bold text-sky-300 shrink-0">
                    {sc ? sc.earned : 0} / {a.maxMarks}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/mirror"
              className="flex-1 min-h-[48px] px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Ready for Layer 4 Sealed Mirror</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setStepIdx(0);
                setScores({});
                setUnlockedHints({});
                setFinished(false);
              }}
              className="min-h-[48px] px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sm font-semibold text-slate-200 cursor-pointer"
            >
              Restart Mock
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-xs text-amber-300 font-medium">
            Layer 3 · Practice Estimate (Supported) · Question {stepIdx + 1} of {items.length}
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-100">
            Scaffolded Cross-Branch Practice Mock
          </h1>
        </div>
        <span className="font-mono-num text-sm text-slate-300">
          Running: {totalEarned} / {totalMax} m
        </span>
      </div>

      {/* Priced Checkpoint Bar */}
      <div className="rounded-xl bg-[#1E293B] border border-slate-700/80 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-right" dir="rtl">
          <p className="font-ar text-sm font-bold text-slate-100">
            {currentArch.branchAr} — {currentArch.titleAr}
          </p>
          <p className="text-xs text-slate-400" dir="ltr">
            Current max credit: {effectiveMax} / {currentArch.maxMarks} m
          </p>
        </div>

        <button
          type="button"
          disabled={hintUnlocked}
          onClick={() => setUnlockedHints((prev) => ({ ...prev, [currentArch.id]: true }))}
          className="min-h-[42px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 border border-amber-500/50 text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <KeyRound className="w-3.5 h-3.5 text-amber-400" />
          <span>
            {hintUnlocked
              ? `Checkpoint Unlocked (Max ${effectiveMax}m)`
              : `Unlock Next Checkpoint (Max ${Math.max(0.5, roundHalf(currentArch.maxMarks - 0.5))}m)`}
          </span>
        </button>
      </div>

      <div className="rounded-2xl bg-[#1E293B] border border-slate-700/80 p-5">
        {renderChallenge()}
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={stepIdx === 0}
          onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
          className="min-h-[44px] px-4 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-200 cursor-pointer"
        >
          Previous
        </button>
        {stepIdx < items.length - 1 ? (
          <button
            type="button"
            onClick={() => setStepIdx((i) => i + 1)}
            className="min-h-[44px] px-5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Next Question</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setFinished(true)}
            className="min-h-[44px] px-5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Finish &amp; View Summary</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
