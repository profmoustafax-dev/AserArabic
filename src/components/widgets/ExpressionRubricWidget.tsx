import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { gradeExpressionRubric } from '../../engine/grading';
import type { ExpressionRubricSpec, GradeResult } from '../../types/curriculum';
import { VoiceInputButton } from '../VoiceInputButton';

interface ExpressionRubricWidgetProps {
  spec: ExpressionRubricSpec;
  maxMarks: number;
  correctFeedbackAr?: string;
  trapFeedbackAr?: string;
  showHint?: boolean;
  allowVoice?: boolean;
  onGraded: (result: GradeResult) => void;
}

export const ExpressionRubricWidget: React.FC<ExpressionRubricWidgetProps> = ({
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

  const wordCount = text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0;

  const handleCheck = () => {
    const res = gradeExpressionRubric(
      spec,
      { text },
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
        <p className="font-ar text-xs font-semibold text-sky-300">{spec.formatLabelAr}</p>
        <p className="font-ar text-base text-slate-100 leading-relaxed">{spec.promptAr}</p>
      </div>

      {showHint && (
        <div className="rounded-lg bg-amber-950/40 border border-amber-500/40 p-3 text-right" dir="rtl">
          <p className="font-ar text-xs text-amber-200">{spec.hintAr}</p>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono-num text-xs text-slate-400">
            Words: {wordCount} (target {spec.minWords}+)
          </span>
          {allowVoice && (
            <VoiceInputButton
              language="ar"
              promptHint={spec.formatLabelAr}
              onTranscript={(spoken) => {
                setText((prev) => (prev ? `${prev}\n${spoken}` : spoken));
                setResult(null);
              }}
            />
          )}
        </div>
        <textarea
          dir="rtl"
          rows={5}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setResult(null);
          }}
          placeholder="اكتب إجابتك هنا بالتنسيق المطلوب..."
          className="w-full rounded-xl bg-slate-900 border border-slate-700 focus:border-sky-400 focus:outline-none p-3.5 font-ar text-base text-slate-100 placeholder:text-slate-500 leading-relaxed"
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
              {result.passed ? 'Writing Rubric Met' : 'Rubric Checklist'}
            </span>
            <span className="font-mono-num text-sm font-bold text-slate-100">
              {result.earnedMarks} / {result.maxMarks} m
            </span>
          </div>

          <p dir="rtl" className="font-ar text-sm text-slate-100">
            {result.feedbackAr}
          </p>

          <div className="divide-y divide-slate-800 border-t border-slate-700/60 pt-2" dir="rtl">
            {result.steps.map((st, idx) => (
              <div key={idx} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                <span className="font-ar text-slate-200">{st.labelAr}</span>
                <span className={`font-mono-num ${st.passed ? 'text-emerald-400' : 'text-amber-300'}`}>
                  {st.earned}/{st.max}
                </span>
              </div>
            ))}
          </div>

          {result.modelAnswerAr && (
            <div dir="rtl" className="pt-2 border-t border-slate-700/60 text-xs text-emerald-300 font-ar whitespace-pre-line">
              النموذج الاسترشادي:{'\n'}
              {result.modelAnswerAr}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
