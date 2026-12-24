import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { gradeIrabStepper } from '../../engine/grading';
import type { GradeResult, IrabStepperSpec } from '../../types/curriculum';

interface IrabStepperWidgetProps {
  spec: IrabStepperSpec;
  maxMarks: number;
  correctFeedbackAr?: string;
  trapFeedbackAr?: string;
  showHint?: boolean;
  onGraded: (result: GradeResult) => void;
}

export const IrabStepperWidget: React.FC<IrabStepperWidgetProps> = ({
  spec,
  maxMarks,
  correctFeedbackAr,
  trapFeedbackAr,
  showHint = false,
  onGraded,
}) => {
  const [fn, setFn] = useState('');
  const [grammaticalCase, setGrammaticalCase] = useState('');
  const [sign, setSign] = useState('');
  const [result, setResult] = useState<GradeResult | null>(null);

  const canSubmit = Boolean(fn && grammaticalCase && sign);

  const handleCheck = () => {
    const res = gradeIrabStepper(
      spec,
      { fn, grammaticalCase, sign },
      maxMarks,
      correctFeedbackAr,
      trapFeedbackAr,
    );
    setResult(res);
    onGraded(res);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-slate-900/90 border border-slate-700 p-4 text-right" dir="rtl">
        <p className="font-ar text-xs text-sky-300 mb-1.5">{spec.promptAr}</p>
        <p className="font-ar-serif text-xl sm:text-2xl text-slate-100 leading-loose">
          {spec.sentenceAr.split(spec.targetWordAr).map((part, i, arr) => (
            <React.Fragment key={i}>
              {part}
              {i < arr.length - 1 && (
                <span className="underline decoration-sky-400 decoration-2 underline-offset-8 text-sky-300 font-bold px-1">
                  {spec.targetWordAr}
                </span>
              )}
            </React.Fragment>
          ))}
        </p>
      </div>

      {showHint && (
        <div className="rounded-lg bg-amber-950/40 border border-amber-500/40 p-3 text-right" dir="rtl">
          <p className="font-ar text-xs text-amber-200">{spec.hintAr}</p>
        </div>
      )}

      <div className="space-y-4 text-right" dir="rtl">
        <div>
          <p className="font-ar text-xs font-semibold text-slate-400 mb-2">
            1. اختر الوظيفة النحوية:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {spec.functionOptions.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setFn(opt);
                  setResult(null);
                }}
                className={`min-h-[48px] px-4 py-2.5 rounded-lg border text-right font-ar text-sm font-semibold transition-colors cursor-pointer ${
                  fn === opt
                    ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                    : 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="font-ar text-xs font-semibold text-slate-400 mb-2">
            2. اختر الحالة الإعرابية:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {spec.caseOptions.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setGrammaticalCase(opt);
                  setResult(null);
                }}
                className={`min-h-[48px] px-4 py-2.5 rounded-lg border text-right font-ar text-sm font-semibold transition-colors cursor-pointer ${
                  grammaticalCase === opt
                    ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                    : 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="font-ar text-xs font-semibold text-slate-400 mb-2">
            3. اختر علامة الإعراب:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {spec.signOptions.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setSign(opt);
                  setResult(null);
                }}
                className={`min-h-[48px] px-4 py-2.5 rounded-lg border text-right font-ar text-sm font-semibold transition-colors cursor-pointer ${
                  sign === opt
                    ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                    : 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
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
          className={`rounded-xl p-4 border space-y-3 ${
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
              {result.passed ? 'Secured Full Step Credit' : 'Partial / Diagnostic Trap'}
            </span>
            <span className="font-mono-num text-sm font-bold text-slate-100">
              {result.earnedMarks} / {result.maxMarks} m
            </span>
          </div>

          <p dir="rtl" className="font-ar text-sm text-slate-100 leading-relaxed">
            {result.feedbackAr}
          </p>

          <div className="divide-y divide-slate-800 border-t border-slate-700/70 pt-2" dir="rtl">
            {result.steps.map((st, idx) => (
              <div key={idx} className="py-2 flex items-center justify-between gap-3 text-xs">
                <div className="font-ar text-slate-200">
                  <span className="font-semibold">{st.labelAr}</span>
                  {st.noteAr && <span className="text-slate-400 mr-2">· {st.noteAr}</span>}
                </div>
                <span
                  className={`font-mono-num font-semibold shrink-0 ${
                    st.passed ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {st.earned}/{st.max}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
