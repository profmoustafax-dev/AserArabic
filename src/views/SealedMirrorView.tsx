import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Grid,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { useCoachContext } from '../context/CoachContext';
import { SEALED_MIRROR_MAP, SEALED_MIRRORS } from '../data/sealedMirrors';
import { gradeSealedMirrorExam } from '../engine/grading';
import { useAserStore } from '../store/useAserStore';
import type { MirrorAnswerEntry, MirrorExamGradeReport } from '../types/curriculum';

function formatCountdown(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const SealedMirrorView: React.FC = () => {
  const { examId } = useParams<{ examId?: string }>();
  const navigate = useNavigate();
  const { setScreenCtx } = useCoachContext();
  const mirrorHistory = useAserStore((s) => s.mirrorHistory);
  const recordMirrorAttempt = useAserStore((s) => s.recordMirrorAttempt);

  const exam = examId ? SEALED_MIRROR_MAP[examId] : undefined;

  const [answers, setAnswers] = useState<Record<number, MirrorAnswerEntry>>({});
  const [secondsLeft, setSecondsLeft] = useState(150 * 60);
  const [navOpen, setNavOpen] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [report, setReport] = useState<MirrorExamGradeReport | null>(null);
  const [showModelAnswers, setShowModelAnswers] = useState(false);

  // Reset exam session whenever examId changes
  useEffect(() => {
    setAnswers({});
    setSecondsLeft((exam?.durationMinutes ?? 150) * 60);
    setConfirmSubmit(false);
    setReport(null);
    setShowModelAnswers(false);
  }, [exam?.id, exam?.durationMinutes]);

  // Update CoachContext — Hermetic Guard strictly active ONLY during an open unsubmitted Sealed Exam
  useEffect(() => {
    if (exam && !report) {
      setScreenCtx({
        currentScreen: `Sealed Mirror · Model ${exam.modelNumber}`,
        visibleControls: ['150-Min Timer', 'Question Navigator', 'Submit Exam', 'Ask Tutor (UI Help Only)'],
        isSealedExam: true,
      });
    } else if (exam && report) {
      setScreenCtx({
        currentScreen: `ROI Debrief · Model ${exam.modelNumber}`,
        visibleControls: ['Score Summary', 'Section Breakdown', 'ROI Fix Queue', 'Model Answers'],
        isSealedExam: false,
      });
    } else {
      setScreenCtx({
        currentScreen: 'Sealed Mirror Exam Lobby',
        visibleControls: ['Model 13', 'Model 14', 'Model 15', 'Past Mirror Scores'],
        isSealedExam: false,
      });
    }

    return () => {
      setScreenCtx({
        currentScreen: 'Exam Cockpit',
        visibleControls: ['Cockpit', 'Mock', 'Mirror Exam', 'Archive'],
        isSealedExam: false,
      });
    };
  }, [exam, report, setScreenCtx]);

  // Countdown tick while exam is active
  useEffect(() => {
    if (!exam || report) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [exam, report]);

  const answeredCount = useMemo(() => {
    if (!exam) return 0;
    return exam.questions.filter((q) => {
      const e = answers[q.number];
      if (!e) return false;
      if (q.kind === 'mcq') return typeof e.mcqIndex === 'number';
      return Boolean(e.text?.trim());
    }).length;
  }, [exam, answers]);

  const handleFinalSubmit = () => {
    if (!exam) return;
    const graded = gradeSealedMirrorExam(exam, answers);
    recordMirrorAttempt(graded);
    setReport(graded);
    setConfirmSubmit(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Lobby View (/mirror)
  if (!exam) {
    return (
      <div className="space-y-8">
        <section className="rounded-2xl bg-[#1E293B] border border-slate-700/80 p-6 space-y-3">
          <p className="text-xs font-medium text-emerald-400">
            Layer 4 · Hermetic Certificate Simulation · 40 Marks · 150 Minutes
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-100">
            Sealed Mirror Exams (Models 13, 14 &amp; 15)
          </h1>
          <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
            These 3 official blueprint models are strictly held back from practice. Inside a Sealed
            Mirror: 100% Arabic exam paper, zero hints, zero mentor audio, zero voice dictation, and
            Ask Tutor is locked to UI-control help only. Scores measure readiness on the national
            Prep 3 specification.
          </p>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {SEALED_MIRRORS.map((m) => (
            <article
              key={m.id}
              className="rounded-xl bg-[#1E293B] border border-slate-700/80 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <p className="font-mono-num text-xs text-slate-400">
                  {m.authority} · {m.totalMarks} marks · {m.durationMinutes} min · {m.questions.length} Qs
                </p>
                <h2 dir="rtl" className="font-ar text-lg font-bold text-slate-100 text-right">
                  {m.titleAr}
                </h2>
                <p className="text-xs text-slate-400">{m.titleEn}</p>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/mirror/${m.id}`)}
                className="w-full min-h-[48px] rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Start Model {m.modelNumber}</span>
              </button>
            </article>
          ))}
        </div>

        {mirrorHistory.length > 0 && (
          <section className="rounded-xl bg-[#1E293B] border border-slate-700/80 p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-100">Past Sealed Mirror Attempts</h2>
            <div className="divide-y divide-slate-800">
              {mirrorHistory.map((h, i) => (
                <div key={`${h.examId}-${i}`} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div>
                    <p dir="rtl" className="font-ar font-semibold text-slate-100">
                      {h.examTitleAr}
                    </p>
                    <p className="text-xs text-slate-400">
                      {new Date(h.submittedAtISO).toLocaleDateString()} · Answered {h.answeredCount}/
                      {h.totalQuestions}
                    </p>
                  </div>
                  <div className="font-mono-num font-bold text-sky-300">
                    {h.earnedMarks} / {h.totalMarks} ({h.percent}%)
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  // Post-Submit ROI Debrief View
  if (report) {
    return (
      <div className="space-y-6">
        <section className="rounded-2xl bg-[#1E293B] border border-slate-700 p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-sky-400">
                ROI Exam Debrief · {exam.authority} Blueprint
              </p>
              <h1 dir="rtl" className="font-ar text-xl sm:text-2xl font-bold text-slate-100">
                {report.examTitleAr}
              </h1>
              <p className="text-xs text-slate-400">
                Answered {report.answeredCount} of {report.totalQuestions} questions · Readiness
                snapshot on the national 40-mark specification
              </p>
            </div>
            <div className="text-right">
              <div
                data-testid="mirror-final-score"
                className="font-mono-num text-3xl sm:text-4xl font-bold text-emerald-400"
              >
                {report.earnedMarks} / {report.totalMarks} ({report.percent}%)
              </div>
              <p className="text-xs text-slate-400">Certificate Marks Earned</p>
            </div>
          </div>

          {/* Section Breakdown Table */}
          <div className="overflow-x-auto border-t border-slate-800 pt-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-400 border-b border-slate-800">
                  <th className="py-2 pr-4">Branch</th>
                  <th className="py-2 text-right">Earned</th>
                  <th className="py-2 text-right">Max</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {Object.values(report.sectionScores).map((sec) => (
                  <tr key={sec.labelAr}>
                    <td dir="rtl" className="py-2.5 pr-4 font-ar font-semibold text-slate-100 text-left">
                      {sec.labelAr}
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-sky-300 font-semibold">
                      {sec.earned}
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-slate-400">{sec.max}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Ranked ROI Queue */}
        <section className="rounded-2xl bg-[#1E293B] border border-slate-700/80 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-slate-100">
              Highest-ROI Fixes (Marks Recoverable / Hour)
            </h2>
          </div>

          {report.roiQueue.length === 0 ? (
            <p className="text-sm text-emerald-300">
              Full marks secured across every tested archetype on this model.
            </p>
          ) : (
            <div className="space-y-3">
              {report.roiQueue.slice(0, 6).map((rec, idx) => (
                <div
                  key={rec.archetypeId}
                  dir="rtl"
                  className="rounded-xl bg-slate-900/75 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1 text-right flex-1 min-w-[220px]">
                    <p className="font-ar text-sm font-bold text-slate-100">
                      {idx + 1}. {rec.branchAr}: {rec.titleAr}
                    </p>
                    <p className="font-mono-num text-xs text-slate-400 text-right" dir="ltr">
                      {rec.archetypeId} · Recoverable +{rec.missedMarks} m · ROI {rec.roiScore}{' '}
                      marks/hr
                    </p>
                  </div>
                  <Link
                    to={`/mission/${rec.archetypeId}`}
                    dir="ltr"
                    className="min-h-[44px] px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>Fix This Archetype</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Collapsible Model Answers for all 27 Questions */}
        <section className="rounded-2xl bg-[#1E293B] border border-slate-700/80 p-5 space-y-3">
          <button
            type="button"
            onClick={() => setShowModelAnswers((v) => !v)}
            className="w-full min-h-[44px] flex items-center justify-between text-sm font-bold text-slate-100 cursor-pointer"
            aria-expanded={showModelAnswers}
          >
            <span>Model Answers Review (All 27 Questions)</span>
            {showModelAnswers ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showModelAnswers && (
            <div className="divide-y divide-slate-800 pt-2">
              {exam.questions.map((q) => {
                const g = report.questionGrades.find((x) => x.questionNumber === q.number);
                return (
                  <div key={q.number} className="py-3 space-y-1.5 text-right" dir="rtl">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-ar text-xs font-bold text-sky-300">
                        س{q.number}: {q.promptAr}
                      </span>
                      <span className="font-mono-num text-xs font-semibold text-slate-300 shrink-0" dir="ltr">
                        {g?.earned ?? 0}/{q.marks}
                      </span>
                    </div>
                    <p className="font-ar text-xs text-emerald-300 whitespace-pre-line">
                      الإجابة النموذجية: {q.modelAnswerAr}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="flex flex-wrap gap-3">
          <Link
            to="/mirror"
            className="min-h-[44px] px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100 inline-flex items-center"
          >
            Back to Mirror Lobby
          </Link>
          <Link
            to="/"
            className="min-h-[44px] px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold inline-flex items-center"
          >
            Return to Exam Cockpit
          </Link>
        </div>
      </div>
    );
  }

  // Active Hermetic Exam View (100% Arabic content, zero hints, zero audio)
  return (
    <div className="space-y-5">
      {/* Compact Control Strip */}
      <div className="rounded-xl bg-[#1E293B] border border-slate-700 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-amber-300 font-medium">
            Hermetic Sealed Mirror · Zero Hints · Zero Audio · UI Help Only
          </p>
          <h1 dir="rtl" className="font-ar text-base sm:text-lg font-bold text-slate-100">
            {exam.titleAr}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="min-h-[40px] px-3 rounded-lg bg-slate-900 border border-slate-700 inline-flex items-center gap-1.5 font-mono-num text-sm font-semibold text-sky-300">
            <Clock className="w-4 h-4" />
            <span>{formatCountdown(secondsLeft)}</span>
          </div>

          <button
            type="button"
            onClick={() => setNavOpen((v) => !v)}
            className="min-h-[40px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Grid className="w-3.5 h-3.5" />
            <span className="font-mono-num">
              {answeredCount}/{exam.questions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmSubmit(true)}
            className="min-h-[40px] px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
          >
            Submit Exam
          </button>
        </div>
      </div>

      {/* Inline Submit Confirmation Banner (Never window.confirm) */}
      {confirmSubmit && (
        <div
          role="alertdialog"
          aria-label="Confirm Exam Submission"
          className="rounded-xl bg-amber-950/50 border border-amber-500/60 p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-sm text-amber-100">
            Submit Model {exam.modelNumber} now? Answered{' '}
            <strong className="font-mono-num">
              {answeredCount}/{exam.questions.length}
            </strong>{' '}
            questions. Unanswered questions score 0.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmSubmit(false)}
              className="min-h-[40px] px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              Keep Working
            </button>
            <button
              type="button"
              onClick={handleFinalSubmit}
              className="min-h-[40px] px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              Confirm &amp; Grade
            </button>
          </div>
        </div>
      )}

      {/* Expandable Q1–Q27 Navigator */}
      {navOpen && (
        <div className="rounded-xl bg-[#1E293B] border border-slate-700 p-4">
          <p className="text-xs text-slate-400 mb-3">Jump to question (sky = answered):</p>
          <div className="grid grid-cols-6 sm:grid-cols-9 gap-2">
            {exam.questions.map((q) => {
              const e = answers[q.number];
              const done =
                q.kind === 'mcq' ? typeof e?.mcqIndex === 'number' : Boolean(e?.text?.trim());
              return (
                <button
                  key={q.number}
                  type="button"
                  onClick={() => {
                    const el = document.getElementById(`mirror-q-${q.number}`);
                    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    setNavOpen(false);
                  }}
                  className={`min-h-[40px] rounded-lg font-mono-num text-xs font-bold border cursor-pointer ${
                    done
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400 hover:border-slate-500'
                  }`}
                >
                  {q.number}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 100% Arabic Exam Paper (Q1–Q27) */}
      <div className="space-y-4">
        {exam.questions.map((q, idx) => {
          const prevSec = idx > 0 ? exam.questions[idx - 1].sectionTitleAr : '';
          const showSectionHeader = q.sectionTitleAr !== prevSec;
          const entry = answers[q.number] || {};

          return (
            <React.Fragment key={q.number}>
              {showSectionHeader && (
                <div
                  dir="rtl"
                  className="pt-4 pb-1 border-b border-slate-700 flex items-center justify-between"
                >
                  <h2 className="font-ar text-lg font-bold text-sky-300">{q.sectionTitleAr}</h2>
                </div>
              )}

              <article
                id={`mirror-q-${q.number}`}
                dir="rtl"
                className="rounded-xl bg-[#1E293B] border border-slate-700/80 p-5 space-y-3 text-right"
              >
                {q.contextTitleAr && (
                  <p className="font-ar text-xs font-bold text-emerald-300">{q.contextTitleAr}</p>
                )}
                {q.contextTextAr && (
                  <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-4 font-ar-serif text-lg text-slate-100 leading-loose whitespace-pre-line">
                    {q.contextTextAr}
                  </div>
                )}

                <div className="flex items-start justify-between gap-3">
                  <p className="font-ar text-base font-bold text-slate-100 leading-relaxed">
                    س{q.number}: {q.promptAr}
                  </p>
                  <span
                    dir="ltr"
                    className="font-mono-num text-xs text-slate-400 whitespace-nowrap shrink-0 pt-1"
                  >
                    ({q.marks} m)
                  </span>
                </div>

                {q.kind === 'mcq' && q.options ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {q.options.map((opt, optIdx) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [q.number]: { mcqIndex: optIdx },
                          }))
                        }
                        className={`min-h-[48px] px-4 py-2.5 rounded-lg border text-right font-ar text-sm font-semibold transition-colors cursor-pointer ${
                          entry.mcqIndex === optIdx
                            ? 'bg-sky-500/20 border-sky-400 text-sky-100'
                            : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-slate-500'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                ) : (
                  <textarea
                    dir="rtl"
                    rows={q.kind === 'essay' ? 5 : 3}
                    value={entry.text || ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [q.number]: { text: e.target.value },
                      }))
                    }
                    placeholder="اكتب إجابتك هنا..."
                    className="w-full rounded-xl bg-slate-900 border border-slate-700 focus:border-sky-400 focus:outline-none p-3.5 font-ar text-base text-slate-100 placeholder:text-slate-500"
                  />
                )}
              </article>
            </React.Fragment>
          );
        })}
      </div>

      {/* Bottom Submit Action */}
      <div className="pt-2 flex justify-end">
        <button
          type="button"
          onClick={() => {
            setConfirmSubmit(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="min-h-[48px] px-6 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm cursor-pointer"
        >
          Finish &amp; Submit Exam ({answeredCount}/{exam.questions.length})
        </button>
      </div>
    </div>
  );
};
