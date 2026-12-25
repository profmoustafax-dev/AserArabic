import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  Lightbulb,
  XCircle,
} from 'lucide-react';
import {
  HUB_URL,
  OUTBOX_KEY,
  type DropEvent,
  type DropParams,
  type SubjectId,
} from './contract';

export interface WizardPracticeQuestion {
  id: string;
  prompt: React.ReactNode;
  context?: React.ReactNode;
  options: React.ReactNode[];
  correctIndex: number;
  hint: React.ReactNode;
  whyRight: React.ReactNode;
  whyWrong: React.ReactNode;
  dir?: 'rtl' | 'ltr';
}

export interface WizardExamQuestion {
  id: string;
  prompt: React.ReactNode;
  context?: React.ReactNode;
  options: React.ReactNode[];
  correctIndex: number;
  explanation: React.ReactNode;
  dir?: 'rtl' | 'ltr';
}

export interface WizardLessonBundle {
  subjectId: SubjectId;
  subjectLabelEn: string;
  archetypeId: string;
  title: string;
  titleDir?: 'rtl' | 'ltr';
  keyRule?: React.ReactNode;
  keyRuleDir?: 'rtl' | 'ltr';
  whiteboard: React.ReactNode;
  audioPlayer: React.ReactNode;
  practice2: WizardPracticeQuestion[]; // Strictly 2 guided practice questions
  exam5: WizardExamQuestion[]; // Strictly 5 exam-style questions (answers revealed only after all 5)
}

interface Props {
  params: DropParams;
  lesson: WizardLessonBundle;
  onRecordVerified?: (attempts: number, passes: number) => void;
}

type PageNum = 1 | 2 | 3 | 4;

export const GuidedMissionWizard: React.FC<Props> = ({ params, lesson, onRecordVerified }) => {
  const [page, setPage] = useState<PageNum>(1);
  const startedAtRef = useRef<number>(Date.now());
  const emittedRef = useRef<boolean>(false);

  // Page 2: Practice (2 questions)
  const [pIdx, setPIdx] = useState(0);
  const [pSelected, setPSelected] = useState<number | null>(null);
  const [pChecked, setPChecked] = useState(false);
  const [pShowHint, setPShowHint] = useState(false);
  const [pPasses, setPPasses] = useState(0);

  // Page 3: Mini-Exam (5 questions — no feedback until all 5 submitted)
  const [eIdx, setEIdx] = useState(0);
  const [eAnswers, setEAnswers] = useState<Record<number, number>>({});
  const [eSubmitted, setESubmitted] = useState(false);

  const practiceList = lesson.practice2.slice(0, 2);
  const examList = lesson.exam5.slice(0, 5);
  const currentPractice = practiceList[pIdx];
  const currentExam = examList[eIdx];

  const examScore = examList.reduce(
    (acc, q, i) => acc + (eAnswers[i] === q.correctIndex ? 1 : 0),
    0,
  );

  // Scroll to top cleanly on every page or question change
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [page, pIdx, eIdx, eSubmitted]);

  const emitReceipt = (exit: DropEvent['exit']) => {
    if (emittedRef.current) return;
    emittedRef.current = true;
    const durationSec = Math.max(10, Math.round((Date.now() - startedAtRef.current) / 1000));
    const examAnsweredCount = Object.keys(eAnswers).length;
    const totalAttempts = (pChecked ? pIdx + 1 : pIdx) + (eSubmitted ? examList.length : examAnsweredCount);
    const totalPasses = pPasses + (eSubmitted ? examScore : 0);
    const completed = page === 4 || eSubmitted || totalAttempts >= 2;

    if (onRecordVerified && totalAttempts > 0) {
      try {
        onRecordVerified(totalAttempts, totalPasses);
      } catch {
        /* non-blocking */
      }
    }

    const ev: DropEvent = {
      v: 1,
      id: `${params.dropId}-${Date.now()}`,
      dropId: params.dropId,
      subjectId: lesson.subjectId,
      archetypeId: lesson.archetypeId,
      day: new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date()),
      blocksCompleted: completed ? 1 : 0,
      attempts: Math.max(totalAttempts, completed ? 2 : 0),
      passes: totalPasses,
      stalledCount: pShowHint ? 1 : 0,
      neededArabicBridge: params.bridge === 'ar',
      delayedRecallPassed: eSubmitted && examScore >= 4 ? true : null,
      durationSec,
      exit,
    };

    let box: DropEvent[] = [];
    try {
      box = JSON.parse(localStorage.getItem(OUTBOX_KEY) ?? '[]');
    } catch {
      /* reset */
    }
    localStorage.setItem(OUTBOX_KEY, JSON.stringify([...box, ev].slice(-120)));
  };

  const handleReturnToHub = (exit: DropEvent['exit']) => {
    emitReceipt(exit);
    window.location.assign(HUB_URL);
  };

  const stepLabels = ['1. Explain', '2. Practice (2)', '3. Exam (5)', '4. Done'];

  return (
    <div className="min-h-screen bg-[#0B0F14] text-slate-100 flex flex-col">
      {/* Clean Top Progress Bar — 100% English Buttons */}
      <header className="sticky top-0 z-40 bg-[#0B0F14]/95 backdrop-blur border-b border-[#24303F] px-4 py-3">
        <div className="max-w-[460px] mx-auto space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleReturnToHub(page === 4 ? 'done' : 'early')}
              className="min-h-[38px] px-3 rounded-lg bg-[#131A22] border border-[#24303F] text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Hub</span>
            </button>
            <span className="text-xs font-bold text-[#F5B700]">
              {lesson.subjectLabelEn} · Page {page} of 4
            </span>
          </div>

          {/* 4-Step Visual Stepper */}
          <div className="grid grid-cols-4 gap-1.5">
            {stepLabels.map((lbl, idx) => {
              const num = (idx + 1) as PageNum;
              const isCurrent = page === num;
              const isDone = page > num;
              return (
                <div
                  key={lbl}
                  className={`rounded-lg px-1.5 py-1 text-center text-[10px] font-bold border ${
                    isCurrent
                      ? 'bg-[#F5B700]/15 border-[#F5B700] text-[#F5B700]'
                      : isDone
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                        : 'bg-[#131A22] border-[#24303F] text-slate-500'
                  }`}
                >
                  {lbl}
                </div>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Single-Page Content */}
      <main className="flex-1 px-4 pt-4 pb-[calc(104px+env(safe-area-inset-bottom))]">
        <div className="max-w-[460px] mx-auto space-y-4">
          {/* ==================== PAGE 1: EXPLAIN & LISTEN ==================== */}
          {page === 1 && (
            <>
              <section className="rounded-2xl bg-[#131A22] border border-[#24303F] p-4 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                  Page 1 · Explain &amp; Listen (~2 min)
                </div>
                <h1
                  className="text-lg font-bold text-white leading-snug"
                  dir={lesson.titleDir ?? 'rtl'}
                >
                  {lesson.title}
                </h1>
              </section>

              {/* Real Cairo Arabic Audio Player */}
              <div>{lesson.audioPlayer}</div>

              {/* Real Visual SVG Whiteboard */}
              <div>{lesson.whiteboard}</div>

              {/* Key Exam Rule / Trap */}
              {lesson.keyRule && (
                <section
                  className="rounded-2xl bg-[#131A22] border border-amber-500/35 p-4 space-y-1"
                  dir={lesson.keyRuleDir ?? 'rtl'}
                >
                  <div className="text-xs font-bold text-[#F5B700]">أهم فكرة في الامتحان:</div>
                  <p className="text-xs text-slate-200 leading-relaxed">{lesson.keyRule}</p>
                </section>
              )}
            </>
          )}

          {/* ==================== PAGE 2: GUIDED PRACTICE (2 QUESTIONS) ==================== */}
          {page === 2 && currentPractice && (
            <>
              <section className="rounded-2xl bg-[#131A22] border border-[#24303F] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-sky-400">
                    Practice · Question {pIdx + 1} of {practiceList.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPShowHint((v) => !v)}
                    className="min-h-[38px] px-3 rounded-lg bg-[#0B0F14] border border-amber-500/50 text-[#F5B700] text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>{pShowHint ? 'Hide Hint' : 'Show Hint'}</span>
                  </button>
                </div>

                {currentPractice.context && (
                  <div
                    className="rounded-xl bg-[#0B0F14] border border-[#24303F] p-3 text-xs text-slate-300 leading-relaxed"
                    dir={currentPractice.dir ?? 'rtl'}
                  >
                    {currentPractice.context}
                  </div>
                )}

                <h2
                  className="text-base font-bold text-white leading-relaxed"
                  dir={currentPractice.dir ?? 'rtl'}
                >
                  {currentPractice.prompt}
                </h2>

                {/* On-demand Hint (hidden until Show Hint is clicked) */}
                {pShowHint && (
                  <div
                    className="rounded-xl bg-amber-500/10 border border-amber-500/40 p-3 text-xs text-amber-200 leading-relaxed"
                    dir="rtl"
                  >
                    <strong>تلميح:</strong> {currentPractice.hint}
                  </div>
                )}

                {/* Answer Options */}
                <div className="space-y-2 pt-1">
                  {currentPractice.options.map((opt, idx) => {
                    const isPicked = pSelected === idx;
                    const isRightOpt = idx === currentPractice.correctIndex;
                    let cls = 'bg-[#0B0F14] border-[#24303F] text-slate-200';
                    if (pChecked) {
                      if (isRightOpt) cls = 'bg-emerald-500/15 border-emerald-400 text-emerald-200';
                      else if (isPicked && !isRightOpt)
                        cls = 'bg-amber-500/15 border-amber-400 text-amber-200';
                    } else if (isPicked) {
                      cls = 'bg-sky-500/20 border-sky-400 text-white';
                    }
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={pChecked}
                        onClick={() => setPSelected(idx)}
                        dir={currentPractice.dir ?? 'rtl'}
                        className={`w-full min-h-[48px] rounded-xl border px-3.5 py-2.5 text-sm font-semibold text-start transition ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>

                {/* Check Answer Button (before checking) */}
                {!pChecked && (
                  <button
                    type="button"
                    disabled={pSelected === null}
                    onClick={() => {
                      setPChecked(true);
                      if (pSelected === currentPractice.correctIndex) {
                        setPPasses((n) => n + 1);
                      }
                    }}
                    className="w-full min-h-[48px] rounded-xl bg-sky-500 disabled:bg-slate-700 disabled:text-slate-400 text-[#0B0F14] font-extrabold text-sm transition"
                  >
                    Check Answer
                  </button>
                )}

                {/* Immediate WHY Right / WHY Wrong Feedback */}
                {pChecked && (
                  <div
                    dir="rtl"
                    className={`rounded-xl border p-3.5 space-y-1.5 text-xs leading-relaxed ${
                      pSelected === currentPractice.correctIndex
                        ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-200'
                        : 'bg-sky-500/10 border-sky-500/50 text-sky-100'
                    }`}
                  >
                    <div className="font-bold flex items-center gap-1.5 text-sm">
                      {pSelected === currentPractice.correctIndex ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span>إجابتك صح! ليه؟</span>
                        </>
                      ) : (
                        <>
                          <HelpCircle className="w-4 h-4 text-sky-400 shrink-0" />
                          <span>إجابتك مش مظبوطة — اعرف ليه:</span>
                        </>
                      )}
                    </div>
                    <p>
                      {pSelected === currentPractice.correctIndex
                        ? currentPractice.whyRight
                        : currentPractice.whyWrong}
                    </p>
                  </div>
                )}
              </section>
            </>
          )}

          {/* ==================== PAGE 3: MINI-EXAM (5 QUESTIONS — DELAYED REVIEW) ==================== */}
          {page === 3 && !eSubmitted && currentExam && (
            <section className="rounded-2xl bg-[#131A22] border border-[#24303F] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#F5B700] inline-flex items-center gap-1.5">
                  <ClipboardCheck className="w-4 h-4" />
                  <span>
                    Mini-Exam · Question {eIdx + 1} of {examList.length}
                  </span>
                </span>
                <span className="text-[11px] font-semibold text-slate-400">
                  Answers shown after Q5
                </span>
              </div>

              {/* 5-Question Dot Bar */}
              <div className="grid grid-cols-5 gap-1.5">
                {examList.map((q, i) => {
                  const answered = eAnswers[i] !== undefined;
                  const active = i === eIdx;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setEIdx(i)}
                      className={`min-h-[34px] rounded-lg text-xs font-bold border ${
                        active
                          ? 'bg-[#F5B700] text-[#0B0F14] border-[#F5B700]'
                          : answered
                            ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                            : 'bg-[#0B0F14] text-slate-400 border-[#24303F]'
                      }`}
                    >
                      Q{i + 1}
                    </button>
                  );
                })}
              </div>

              {currentExam.context && (
                <div
                  className="rounded-xl bg-[#0B0F14] border border-[#24303F] p-3 text-xs text-slate-300 leading-relaxed"
                  dir={currentExam.dir ?? 'rtl'}
                >
                  {currentExam.context}
                </div>
              )}

              <h2
                className="text-base font-bold text-white leading-relaxed"
                dir={currentExam.dir ?? 'rtl'}
              >
                {currentExam.prompt}
              </h2>

              <div className="space-y-2 pt-1">
                {currentExam.options.map((opt, idx) => {
                  const picked = eAnswers[eIdx] === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setEAnswers((prev) => ({ ...prev, [eIdx]: idx }))}
                      dir={currentExam.dir ?? 'rtl'}
                      className={`w-full min-h-[48px] rounded-xl border px-3.5 py-2.5 text-sm font-semibold text-start transition ${
                        picked
                          ? 'bg-[#F5B700]/20 border-[#F5B700] text-white'
                          : 'bg-[#0B0F14] border-[#24303F] text-slate-200'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* PAGE 3B: FULL 5-QUESTION ANSWER REVIEW AFTER SUBMITTING ALL 5 */}
          {page === 3 && eSubmitted && (
            <section className="space-y-3">
              <div className="rounded-2xl bg-[#131A22] border border-emerald-500/50 p-4 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-emerald-400">Mini-Exam Result</div>
                  <div className="text-2xl font-extrabold text-white font-mono">
                    {examScore} / {examList.length}
                  </div>
                </div>
                <span className="text-xs text-slate-300" dir="rtl">
                  راجع إجابات الـ 5 أسئلة تحت
                </span>
              </div>

              {examList.map((q, i) => {
                const picked = eAnswers[i];
                const isCorrect = picked === q.correctIndex;
                return (
                  <div
                    key={q.id}
                    className={`rounded-2xl bg-[#131A22] border p-3.5 space-y-2 ${
                      isCorrect ? 'border-emerald-500/40' : 'border-amber-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-400">Question {i + 1}</span>
                      {isCorrect ? (
                        <span className="text-xs font-bold text-emerald-400 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Correct
                        </span>
                      ) : (
                        <span className="text-xs font-bold text-amber-300 inline-flex items-center gap-1">
                          <XCircle className="w-3.5 h-3.5" /> Review
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-white" dir={q.dir ?? 'rtl'}>
                      {q.prompt}
                    </div>
                    {!isCorrect && picked !== undefined && (
                      <div className="text-xs text-amber-300" dir={q.dir ?? 'rtl'}>
                        Your answer: {q.options[picked]}
                      </div>
                    )}
                    <div className="text-xs text-emerald-300 font-semibold" dir={q.dir ?? 'rtl'}>
                      Correct answer: {q.options[q.correctIndex]}
                    </div>
                    <div className="text-xs text-slate-300 leading-relaxed" dir="rtl">
                      {q.explanation}
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* ==================== PAGE 4: MISSION COMPLETE ==================== */}
          {page === 4 && (
            <section className="rounded-2xl bg-[#131A22] border border-emerald-500/60 p-6 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
              <div className="space-y-1">
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Mission Complete
                </div>
                <h2 className="text-xl font-bold text-white" dir={lesson.titleDir ?? 'rtl'}>
                  {lesson.title}
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <div className="rounded-xl bg-[#0B0F14] border border-[#24303F] p-3">
                  <div className="text-xs text-slate-400">Practice</div>
                  <div className="text-lg font-extrabold text-sky-400 font-mono">
                    {pPasses} / {practiceList.length}
                  </div>
                </div>
                <div className="rounded-xl bg-[#0B0F14] border border-[#24303F] p-3">
                  <div className="text-xs text-slate-400">Mini-Exam</div>
                  <div className="text-lg font-extrabold text-emerald-400 font-mono">
                    {examScore} / {examList.length}
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed" dir="rtl">
                عاش يا آسر! خلصت الشرح + سؤالين التدريب + الـ 5 أسئلة بتوع الامتحان. اضغط الزرار
                عشان ترجع للوبي وتسجل الدرس.
              </p>
            </section>
          )}
        </div>
      </main>

      {/* Fixed Bottom Navigation — Strictly English-Only Next Page / Finish & Return */}
      <footer className="fixed bottom-0 inset-x-0 z-40 bg-[#0B0F14]/95 backdrop-blur border-t border-[#24303F] px-4 pt-2.5 pb-[calc(12px+env(safe-area-inset-bottom))]">
        <div className="max-w-[460px] mx-auto flex items-center gap-2">
          {page === 1 && (
            <button
              type="button"
              onClick={() => setPage(2)}
              className="w-full min-h-[52px] rounded-xl bg-[#F5B700] hover:bg-amber-400 text-[#0B0F14] font-extrabold text-sm flex items-center justify-center gap-2"
            >
              <span>Next Page</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {page === 2 && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (pIdx > 0) {
                    setPIdx(0);
                    setPSelected(null);
                    setPChecked(false);
                    setPShowHint(false);
                  } else {
                    setPage(1);
                  }
                }}
                className="min-h-[52px] px-4 rounded-xl bg-[#131A22] border border-[#24303F] text-slate-200 font-bold text-xs"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={!pChecked}
                onClick={() => {
                  if (pIdx + 1 < practiceList.length) {
                    setPIdx((i) => i + 1);
                    setPSelected(null);
                    setPChecked(false);
                    setPShowHint(false);
                  } else {
                    setPage(3);
                  }
                }}
                className="flex-1 min-h-[52px] rounded-xl bg-[#F5B700] disabled:bg-slate-800 disabled:text-slate-500 text-[#0B0F14] font-extrabold text-sm flex items-center justify-center gap-2"
              >
                <span>{pIdx + 1 < practiceList.length ? 'Next Question' : 'Next Page'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          )}

          {page === 3 && !eSubmitted && (
            <>
              <button
                type="button"
                onClick={() => (eIdx > 0 ? setEIdx((i) => i - 1) : setPage(2))}
                className="min-h-[52px] px-4 rounded-xl bg-[#131A22] border border-[#24303F] text-slate-200 font-bold text-xs"
              >
                Previous
              </button>
              {eIdx + 1 < examList.length ? (
                <button
                  type="button"
                  disabled={eAnswers[eIdx] === undefined}
                  onClick={() => setEIdx((i) => i + 1)}
                  className="flex-1 min-h-[52px] rounded-xl bg-[#F5B700] disabled:bg-slate-800 disabled:text-slate-500 text-[#0B0F14] font-extrabold text-sm flex items-center justify-center gap-2"
                >
                  <span>Next Question</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={Object.keys(eAnswers).length < examList.length}
                  onClick={() => setESubmitted(true)}
                  className="flex-1 min-h-[52px] rounded-xl bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-[#0B0F14] font-extrabold text-sm flex items-center justify-center gap-2"
                >
                  <span>Submit Exam</span>
                  <ClipboardCheck className="w-4 h-4" />
                </button>
              )}
            </>
          )}

          {page === 3 && eSubmitted && (
            <button
              type="button"
              onClick={() => {
                emitReceipt('done');
                setPage(4);
              }}
              className="w-full min-h-[52px] rounded-xl bg-[#F5B700] text-[#0B0F14] font-extrabold text-sm flex items-center justify-center gap-2"
            >
              <span>Next Page</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {page === 4 && (
            <button
              type="button"
              onClick={() => handleReturnToHub('done')}
              className="w-full min-h-[54px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0B0F14] font-extrabold text-base flex items-center justify-center gap-2"
            >
              <span>Finish &amp; Return</span>
              <CheckCircle2 className="w-5 h-5" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
};
