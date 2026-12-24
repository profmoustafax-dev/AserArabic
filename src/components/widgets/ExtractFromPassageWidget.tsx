import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { gradeExtractPassage } from '../../engine/grading';
import type { ExtractPassageSpec, GradeResult } from '../../types/curriculum';

interface ExtractFromPassageWidgetProps {
  spec: ExtractPassageSpec;
  maxMarks: number;
  correctFeedbackAr?: string;
  trapFeedbackAr?: string;
  showHint?: boolean;
  onGraded: (result: GradeResult) => void;
}

export const ExtractFromPassageWidget: React.FC<ExtractFromPassageWidgetProps> = ({
  spec,
  maxMarks,
  correctFeedbackAr,
  trapFeedbackAr,
  showHint = false,
  onGraded,
}) => {
  const [selectedToken, setSelectedToken] = useState('');
  const [secondaryAnswer, setSecondaryAnswer] = useState('');
  const [result, setResult] = useState<GradeResult | null>(null);

  const needsSecondary = Boolean(spec.secondaryQuestionAr && spec.secondaryOptions?.length);
  const canSubmit = Boolean(selectedToken && (!needsSecondary || secondaryAnswer));

  const handleCheck = () => {
    const res = gradeExtractPassage(
      spec,
      { selectedToken, secondaryAnswer },
      maxMarks,
      correctFeedbackAr,
      trapFeedbackAr,
    );
    setResult(res);
    onGraded(res);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-slate-900/90 border border-slate-700 p-4 text-right space-y-2" dir="rtl">
        <p className="font-ar text-xs text-sky-300">{spec.promptAr}</p>
        <p className="font-ar-serif text-lg sm:text-xl text-slate-100 leading-loose">
          {spec.passageAr}
        </p>
      </div>

      {showHint && (
        <div className="rounded-lg bg-amber-950/40 border border-amber-500/40 p-3 text-right" dir="rtl">
          <p className="font-ar text-xs text-amber-200">{spec.hintAr}</p>
        </div>
      )}

      <div className="space-y-3 text-right" dir="rtl">
        <p className="font-ar text-xs font-semibold text-slate-400">
          اضغط على الكلمة المستخرجة من الفقرة:
        </p>
        <div className="flex flex-wrap gap-2">
          {spec.tokens.map((tok) => (
            <button
              key={tok}
              type="button"
              onClick={() => {
                setSelectedToken(tok);
                setResult(null);
              }}
              className={`min-h-[48px] px-4 py-2 rounded-lg border font-ar text-base font-semibold transition-colors cursor-pointer ${
                selectedToken === tok
                  ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                  : 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
              }`}
            >
              {tok}
            </button>
          ))}
        </div>

        {needsSecondary && spec.secondaryOptions && (
          <div className="pt-2">
            <p className="font-ar text-xs font-semibold text-slate-400 mb-2">
              {spec.secondaryQuestionAr}
            </p>
            <div className="grid grid-cols-1 gap-2">
              {spec.secondaryOptions.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setSecondaryAnswer(opt);
                    setResult(null);
                  }}
                  className={`min-h-[48px] px-4 py-2.5 rounded-lg border text-right font-ar text-sm font-semibold transition-colors cursor-pointer ${
                    secondaryAnswer === opt
                      ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                      : 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={!canSubmit}
        onClick={handleCheck}
        className="w-full min-h-[48px] rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
      >
        Check Step
      </button>

      {result && (
        <div
          className={`rounded-xl p-4 border space-y-2.5 ${
            result.passed
              ? 'bg-emerald-950/40 border-emerald-500/50'
              : 'bg-amber-950/35 border-amber-500/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100">
              {result.passed ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              )}
              {result.passed ? 'Extraction Verified' : 'Review Extraction'}
            </span>
            <span className="font-mono-num text-sm font-bold text-slate-100">
              {result.earnedMarks} / {result.maxMarks} m
            </span>
          </div>
          <p dir="rtl" className="font-ar text-sm text-slate-100">
            {result.feedbackAr}
          </p>
        </div>
      )}
    </div>
  );
};
