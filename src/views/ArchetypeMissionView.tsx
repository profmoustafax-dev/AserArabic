import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, CheckCircle2, ShieldAlert, Wrench } from 'lucide-react';
import { ArabicWhiteboard } from '../components/ArabicWhiteboard';
import { CairoAudioPlayer } from '../components/CairoAudioPlayer';
import { CorrectAndTransformWidget } from '../components/widgets/CorrectAndTransformWidget';
import { ExpressionRubricWidget } from '../components/widgets/ExpressionRubricWidget';
import { ExtractFromPassageWidget } from '../components/widgets/ExtractFromPassageWidget';
import { IrabStepperWidget } from '../components/widgets/IrabStepperWidget';
import { ReadingPoetryWidget } from '../components/widgets/ReadingPoetryWidget';
import { useCoachContext } from '../context/CoachContext';
import { ARCHETYPE_MAP, ARCHETYPES } from '../data/archetypes';
import { useAserStore } from '../store/useAserStore';
import type { GradeResult } from '../types/curriculum';

export const ArchetypeMissionView: React.FC = () => {
  const { archetypeId } = useParams<{ archetypeId: string }>();
  const navigate = useNavigate();
  const { setScreenCtx } = useCoachContext();

  const archetype = (archetypeId && ARCHETYPE_MAP[archetypeId]) || ARCHETYPES[0];
  const progress = useAserStore((s) => s.progressByArchetype[archetype.id]);
  const recordVariantAttempt = useAserStore((s) => s.recordVariantAttempt);
  const setRescueCheckpoint = useAserStore((s) => s.setRescueCheckpoint);

  const [variantIdx, setVariantIdx] = useState(0);
  const [confidence, setConfidence] = useState<'sure' | 'unsure'>('sure');
  const [lastGrade, setLastGrade] = useState<GradeResult | null>(null);
  const [circuitNotice, setCircuitNotice] = useState<'none' | 'rescue' | 'parked'>('none');
  const [whyAnswer, setWhyAnswer] = useState<number | null>(null);

  const variant = archetype.variants[variantIdx] || archetype.variants[0];
  const showFadedHint = (progress?.fadeLevel ?? 3) >= 2 && variant.isGuidingModel;

  useEffect(() => {
    setVariantIdx(0);
    setLastGrade(null);
    setCircuitNotice('none');
    setWhyAnswer(null);
  }, [archetype.id]);

  useEffect(() => {
    setScreenCtx({
      currentScreen: `Mission ${archetype.code} · ${archetype.titleEn}`,
      currentArchetypeId: archetype.id,
      currentArchetypeTitleAr: archetype.titleAr,
      currentAudioScript: archetype.audioScriptAr,
      visibleControls: [
        'Zoom Whiteboard',
        'Listen / Speed (1.0x–1.5x)',
        'Guiding Model / Unseen Clone Tabs',
        'Check Step',
        '90s Tool Unlock',
      ],
      isSealedExam: false,
    });
  }, [archetype, setScreenCtx]);

  const handleGraded = (res: GradeResult) => {
    setLastGrade(res);
    setWhyAnswer(null);
    const outcome = recordVariantAttempt({
      archetypeId: archetype.id,
      isGuidingModel: variant.isGuidingModel,
      passed: res.passed,
      earnedMarks: res.earnedMarks,
      maxMarks: res.maxMarks,
      independent: !variant.isGuidingModel,
    });

    if (outcome.triggerToolRescue) {
      setCircuitNotice('rescue');
      setRescueCheckpoint({
        archetypeId: archetype.id,
        variantIndex: variantIdx,
        toolId: archetype.prerequisiteToolId,
      });
    } else if (outcome.triggerParkForTomorrow) {
      setCircuitNotice('parked');
    } else {
      setCircuitNotice('none');
    }
  };

  const renderWidget = () => {
    const c = variant.challenge;
    const key = `${archetype.id}-${variant.id}`;
    switch (c.type) {
      case 'irab_stepper':
        return (
          <IrabStepperWidget
            key={key}
            spec={c}
            maxMarks={archetype.maxMarks}
            correctFeedbackAr={variant.correctFeedbackAr}
            trapFeedbackAr={variant.trapFeedbackAr}
            showHint={showFadedHint}
            onGraded={handleGraded}
          />
        );
      case 'extract_passage':
        return (
          <ExtractFromPassageWidget
            key={key}
            spec={c}
            maxMarks={archetype.maxMarks}
            correctFeedbackAr={variant.correctFeedbackAr}
            trapFeedbackAr={variant.trapFeedbackAr}
            showHint={showFadedHint}
            onGraded={handleGraded}
          />
        );
      case 'correct_transform':
        return (
          <CorrectAndTransformWidget
            key={key}
            spec={c}
            maxMarks={archetype.maxMarks}
            correctFeedbackAr={variant.correctFeedbackAr}
            trapFeedbackAr={variant.trapFeedbackAr}
            showHint={showFadedHint}
            onGraded={handleGraded}
          />
        );
      case 'reading_poetry':
        return (
          <ReadingPoetryWidget
            key={key}
            spec={c}
            maxMarks={archetype.maxMarks}
            correctFeedbackAr={variant.correctFeedbackAr}
            trapFeedbackAr={variant.trapFeedbackAr}
            showHint={showFadedHint}
            onGraded={handleGraded}
          />
        );
      case 'expression_rubric':
        return (
          <ExpressionRubricWidget
            key={key}
            spec={c}
            maxMarks={archetype.maxMarks}
            correctFeedbackAr={variant.correctFeedbackAr}
            trapFeedbackAr={variant.trapFeedbackAr}
            showHint={showFadedHint}
            onGraded={handleGraded}
          />
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/"
          className="min-h-[40px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Cockpit</span>
        </Link>

        <div className="text-xs text-slate-400 font-mono-num">
          {archetype.code} · {archetype.authority} · Secured {progress?.securedMarks ?? 0}/
          {archetype.maxMarks} m · Fade L{progress?.fadeLevel ?? 3}
        </div>
      </div>

      {/* Title Card */}
      <div className="rounded-xl bg-[#1E293B] border border-slate-700/80 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="text-right flex-1 min-w-[240px]" dir="rtl">
          <p className="font-ar text-xs text-sky-400 font-semibold">{archetype.branchAr}</p>
          <h1 className="font-ar text-xl sm:text-2xl font-bold text-slate-100">
            {archetype.titleAr}
          </h1>
          <p className="text-xs text-slate-400 font-sans mt-1" dir="ltr">
            {archetype.titleEn} · Source: {archetype.sourceModels}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setRescueCheckpoint({
              archetypeId: archetype.id,
              variantIndex: variantIdx,
              toolId: archetype.prerequisiteToolId,
            });
            navigate(`/rescue/${archetype.prerequisiteToolId}`);
          }}
          className="min-h-[44px] px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-amber-500/40 text-xs font-semibold text-amber-200 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Wrench className="w-4 h-4 text-amber-400" />
          <span>90s Tool Unlock ({archetype.prerequisiteToolId})</span>
        </button>
      </div>

      {/* Memorization Transfer Hold Alert */}
      {progress?.memorizationFlagged && (
        <div className="rounded-xl bg-amber-950/35 border border-amber-500/50 p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-right flex-1" dir="rtl">
            <p className="font-ar text-sm font-bold text-amber-200">
              بوابة التحقق من الفهم الحقيقي (Transfer Gate)
            </p>
            <p className="font-ar text-xs text-amber-100/90 leading-relaxed">
              أداء النموذج الاسترشادي ممتاز، بس محتاجين نثبّت الفهم على مثالين جداد غير محفوظين (Unseen
              Clone) عشان الدرجات تتقفل نهائياً.
            </p>
          </div>
        </div>
      )}

      {/* 2-Fail / 3-Fail Circuit Breaker */}
      {circuitNotice === 'rescue' && (
        <div className="rounded-xl bg-amber-950/40 border border-amber-500/60 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-right flex-1" dir="rtl">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-ar text-sm font-bold text-amber-200">
                وقفة ذكية (2-Fail Circuit Breaker)
              </p>
              <p className="font-ar text-xs text-amber-100">
                بلاش محاولة تالتة على البارد يا آسر — تعالى نصلّح النقطة دي في 90 ثانية ونرجع لنفس
                الخطوة فوراً.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate(`/rescue/${archetype.prerequisiteToolId}`)}
            className="min-h-[44px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            Launch 90s Tool Unlock
          </button>
        </div>
      )}

      {circuitNotice === 'parked' && (
        <div className="rounded-xl bg-slate-800/80 border border-slate-600 p-4 flex flex-wrap items-center justify-between gap-3">
          <p dir="rtl" className="font-ar text-sm text-slate-200 flex-1">
            ركنّا النمط ده بهدوء لبكرة يا آسر — خدلك مهمة سريعة مضمونة تقفل بيها جلستك النهاردة.
          </p>
          <Link
            to="/"
            className="min-h-[44px] px-4 rounded-lg bg-sky-500 text-slate-950 text-xs font-bold inline-flex items-center"
          >
            Pick Winnable Mission
          </Link>
        </div>
      )}

      {/* Main Two-Column Desktop / Single-Column Mobile Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Top: Visual Whiteboard + Cairo Audio Teacher */}
        <div className="lg:col-span-5 space-y-4">
          <ArabicWhiteboard spec={archetype.whiteboard} />
          <CairoAudioPlayer
            id={`arch-${archetype.id}`}
            titleEn={`Audio Briefing · ${archetype.code}`}
            staticRelPath={archetype.audioFileRelPath}
            scriptAr={archetype.audioScriptAr}
            voiceName="Orus"
          />
        </div>

        {/* Right/Bottom: Interactive Isomorphic Practice Loop */}
        <div className="lg:col-span-7 rounded-2xl bg-[#1E293B] border border-slate-700/80 p-5 space-y-5">
          {/* Variant Switcher & Confidence Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
              {archetype.variants.map((v, i) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setVariantIdx(i);
                    setLastGrade(null);
                    setWhyAnswer(null);
                  }}
                  className={`min-h-[38px] px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    variantIdx === i
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {v.isGuidingModel ? '1. Guiding Model' : '2. Unseen Clone'}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <span>Confidence:</span>
              <button
                type="button"
                onClick={() => setConfidence('sure')}
                className={`min-h-[34px] px-2.5 rounded-md border text-xs font-medium cursor-pointer ${
                  confidence === 'sure'
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                    : 'border-slate-700 text-slate-400'
                }`}
              >
                Sure
              </button>
              <button
                type="button"
                onClick={() => setConfidence('unsure')}
                className={`min-h-[34px] px-2.5 rounded-md border text-xs font-medium cursor-pointer ${
                  confidence === 'unsure'
                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                    : 'border-slate-700 text-slate-400'
                }`}
              >
                Unsure
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{variant.sourceLabel}</span>
            <span className="font-mono-num">Max {archetype.maxMarks} marks</span>
          </div>

          {renderWidget()}

          {/* Stage 7 Transfer & "Why does this step work?" probe after pass */}
          {lastGrade?.passed && (
            <div className="rounded-xl bg-slate-900/80 border border-slate-700 p-4 space-y-3 text-right" dir="rtl">
              <p className="font-ar text-xs font-semibold text-sky-300">
                تحقق سريع (لماذا هذه الخطوة صحيحة؟):
              </p>
              <p className="font-ar text-sm font-bold text-slate-100">
                {variant.whyWorksQuestionAr}
              </p>
              <div className="space-y-2">
                {variant.whyWorksOptionsAr.map((opt, idx) => {
                  const chosen = whyAnswer === idx;
                  const isRight = idx === variant.whyWorksCorrectIdx;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setWhyAnswer(idx)}
                      className={`w-full min-h-[44px] px-3.5 py-2 rounded-lg border text-right font-ar text-xs sm:text-sm transition-colors cursor-pointer ${
                        whyAnswer === null
                          ? 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
                          : isRight
                            ? 'bg-emerald-950/50 border-emerald-500 text-emerald-200'
                            : chosen
                              ? 'bg-amber-950/40 border-amber-500 text-amber-200'
                              : 'bg-slate-900 border-slate-800 text-slate-500'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {whyAnswer !== null && (
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2" dir="ltr">
                  <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
                    <CheckCircle2 className="w-4 h-4" />
                    {whyAnswer === variant.whyWorksCorrectIdx
                      ? 'Reasoning verified'
                      : 'Review the highlighted rule above'}
                  </span>
                  {variantIdx < archetype.variants.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setVariantIdx(variantIdx + 1);
                        setLastGrade(null);
                        setWhyAnswer(null);
                      }}
                      className="min-h-[40px] px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
                    >
                      Prove Transfer on Unseen Clone
                    </button>
                  ) : (
                    <Link
                      to="/"
                      className="min-h-[40px] px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center"
                    >
                      Mission Complete · Return to Cockpit
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
