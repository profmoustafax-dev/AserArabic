import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { gradeReadingPoetry } from '../../engine/grading';
import type { GradeResult, ReadingPoetrySpec } from '../../types/curriculum';
import { VoiceInputButton } from '../VoiceInputButton';

interface ReadingPoetryWidgetProps {
  spec: ReadingPoetrySpec;
  maxMarks: number;
  correctFeedbackAr?: string;
  trapFeedbackAr?: string;
  showHint?: boolean;
  allowVoice?: boolean;
  onGraded: (result: GradeResult) => void;
}

export const ReadingPoetryWidget: React.FC<ReadingPoetryWidgetProps> = ({
  spec,
  maxMarks,
  correctFeedbackAr,
  trapFeedbackAr,
  showHint = false,
  allowVoice = true,
  onGraded,
}) => {
  const [mcqIndex, setMcqIndex] = useState<number | null>(null);
  const [writtenText, setWrittenText] = useState('');
  const [result, setResult] = useState<GradeResult | null>(null);

  const canSubmit = mcqIndex !== null && writtenText.trim().length > 0;

  const handleCheck = () => {
    const res = gradeReadingPoetry(
      spec,
      { mcqIndex, writtenText },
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
        <p className="font-ar text-xs font-semibold text-sky-300">{spec.excerptTitleAr}</p>
        <div className="space-y-1.5">
          {spec.excerptLinesAr.map((line, i) => (
            <p key={i} className="font-ar-serif text-lg sm:text-xl text-slate-100 leading-loose">
              {line}
            </p>
          ))}
        </div>
      </div>

      {showHint && (
        <div className="rounded-lg bg-amber-950/40 border border-amber-500/40 p-3 text-right" dir="rtl">
          <p className="font-ar text-xs text-amber-200">{spec.hintAr}</p>
        </div>
      )}

      <div className="space-y-2 text-right" dir="rtl">
        <p className="font-ar text-sm font-semibold text-slate-200">{spec.mcqPromptAr}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {spec.mcqOptions.map((opt, idx) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                setMcqIndex(idx);
                setResult(null);
              }}
              className={`min-h-[48px] px-4 py-2.5 rounded-lg border text-right font-ar text-sm font-semibold transition-colors cursor-pointer ${
                mcqIndex === idx
                  ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                  : 'bg-[#1E293B] border-slate-700 text-slate-200 hover:border-slate-500'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="reading-poetry-written"
            dir="rtl"
            className="font-ar text-sm font-semibold text-slate-200 flex-1 text-right"
          >
            {spec.writtenPromptAr}
          </label>
          {allowVoice && (
            <VoiceInputButton
              language="ar"
              promptHint={spec.acceptedKeywords.join(' ')}
              onTranscript={(spoken) => {
                setWrittenText((prev) => (prev ? `${prev} ${spoken}` : spoken));
                setResult(null);
              }}
            />
          )}
        </div>
        <textarea
          id="reading-poetry-written"
          dir="rtl"
          rows={3}
          value={writtenText}
          onChange={(e) => {
            setWrittenText(e.target.value);
            setResult(null);
          }}
          placeholder="اكتب إجابتك باختصار ووضوح هنا..."
          className="w-full rounded-xl bg-slate-900 border border-slate-700 focus:border-sky-400 focus:outline-none p-3.5 font-ar text-sm sm:text-base text-slate-100 placeholder:text-slate-500"
        />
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
              {result.passed ? 'Reading / Text Step Secured' : 'Partial Credit Breakdown'}
            </span>
            <span className="font-mono-num text-sm font-bold text-slate-100">
              {result.earnedMarks} / {result.maxMarks} m
            </span>
          </div>
          <p dir="rtl" className="font-ar text-sm text-slate-100">
            {result.feedbackAr}
          </p>
          {result.goldPhrasingAr && (
            <div dir="rtl" className="pt-2 border-t border-slate-700/60 text-xs text-emerald-300 font-ar">
              الإجابة النموذجية: {result.goldPhrasingAr}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
