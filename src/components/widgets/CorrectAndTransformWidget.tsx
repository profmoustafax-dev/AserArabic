import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { gradeCorrectTransform } from '../../engine/grading';
import type { CorrectTransformSpec, GradeResult } from '../../types/curriculum';
import { VoiceInputButton } from '../VoiceInputButton';

interface CorrectAndTransformWidgetProps {
  spec: CorrectTransformSpec;
  maxMarks: number;
  correctFeedbackAr?: string;
  trapFeedbackAr?: string;
  showHint?: boolean;
  allowVoice?: boolean;
  onGraded: (result: GradeResult) => void;
}

export const CorrectAndTransformWidget: React.FC<CorrectAndTransformWidgetProps> = ({
  spec,
  maxMarks,
  correctFeedbackAr,
  trapFeedbackAr,
  showHint = false,
  allowVoice = true,
  onGraded,
}) => {
  const [text, setText] = useState('');
  const [result, setResult] = useState<GradeResult | null>(null);

  const handleCheck = () => {
    const res = gradeCorrectTransform(
      spec,
      text,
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
        <p className="font-ar-serif text-xl text-slate-100">{spec.originalSentenceAr}</p>
      </div>

      {showHint && (
        <div className="rounded-lg bg-amber-950/40 border border-amber-500/40 p-3 text-right" dir="rtl">
          <p className="font-ar text-xs text-amber-200">{spec.hintAr}</p>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="correct-transform-input" className="text-xs font-medium text-slate-400">
            Write or dictate the corrected sentence (Arabic)
          </label>
          {allowVoice && (
            <VoiceInputButton
              language="ar"
              promptHint={spec.modelAnswerAr}
              onTranscript={(spoken) => {
                setText(spoken);
                setResult(null);
              }}
            />
          )}
        </div>
        <textarea
          id="correct-transform-input"
          dir="rtl"
          rows={2}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setResult(null);
          }}
          placeholder={spec.placeholderAr}
          className="w-full rounded-xl bg-slate-900 border border-slate-700 focus:border-sky-400 focus:outline-none p-3.5 font-ar text-base text-slate-100 placeholder:text-slate-500"
        />
      </div>

      <button
        type="button"
        disabled={!text.trim()}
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
              {result.passed ? 'Correction Verified' : 'Compare With MOE Form'}
            </span>
            <span className="font-mono-num text-sm font-bold text-slate-100">
              {result.earnedMarks} / {result.maxMarks} m
            </span>
          </div>
          <p dir="rtl" className="font-ar text-sm text-slate-100">
            {result.feedbackAr}
          </p>
          {result.modelAnswerAr && (
            <div dir="rtl" className="pt-2 border-t border-slate-700/60 text-xs text-emerald-300 font-ar">
              الصياغة النموذجية: {result.modelAnswerAr}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
