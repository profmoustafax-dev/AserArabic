import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  Undo2,
  X,
  XCircle,
} from 'lucide-react';
import {
  HUB_URL,
  OUTBOX_KEY,
  type DropEvent,
  type DropParams,
  type SubjectId,
} from './contract';

export type WizardQuestionKind =
  | 'mcq'
  | 'text'
  | 'textarea'
  | 'multi_input'
  | 'multi_step'
  | 'combo_choice_text'
  | 'order';

export interface WizardAnswer {
  mcqIndex?: number;
  text?: string;
  multiInput?: Record<string, string>;
  multiStep?: Record<string, string>;
  choiceValue?: string;
  orderedIds?: string[];
}

export interface WizardGradeOutput {
  isCorrect: boolean;
  userAnswerDisplay: React.ReactNode;
  modelAnswerDisplay: React.ReactNode;
  whyRight?: React.ReactNode;
  whyWrong?: React.ReactNode;
  explanation?: React.ReactNode;
}

export interface WizardQuestion {
  id: string;
  /** Stable base ID used for anti-memorization rotation in localStorage['sa_seen_p_<subject>'] */
  baseId?: string;
  /** Short English MOE question-type badge (e.g. "MCQ", "Written", "Irab 3-Step", "Map Pin") */
  formatBadge: string;
  kind: WizardQuestionKind;
  dir?: 'rtl' | 'ltr';
  /** Optional rich visual (e.g. ZoomableWhiteboard map or diagram) */
  visual?: React.ReactNode;
  /** Optional passage, sentence, word box, or context */
  context?: React.ReactNode;
  /** Main question prompt */
  prompt: React.ReactNode;
  /** On-demand hint (displayed ONLY on Page 2 Practice when Show Hint is pressed) */
  hint?: React.ReactNode;

  // 'mcq'
  options?: React.ReactNode[];
  correctIndex?: number;

  // 'text' | 'textarea'
  placeholder?: string;
  inputDir?: 'rtl' | 'ltr';
  inputLabel?: React.ReactNode;

  // 'multi_input'
  inputs?: Array<{
    id: string;
    label: React.ReactNode;
    placeholder?: string;
    unit?: string;
    dir?: 'rtl' | 'ltr';
  }>;

  // 'multi_step'
  steps?: Array<{
    id: string;
    label: React.ReactNode;
    options: string[];
    dir?: 'rtl' | 'ltr';
  }>;

  // 'combo_choice_text'
  choiceLabel?: React.ReactNode;
  choiceOptions?: string[];
  choiceDir?: 'rtl' | 'ltr';
  textLabel?: React.ReactNode;
  textPlaceholder?: string;
  textMultiline?: boolean;
  textDir?: 'rtl' | 'ltr';

  // 'order'
  orderItems?: Array<{ id: string; label: string }>;

  // Deterministic grader (called on Check Answer in Page 2, and ONLY on Submit Exam in Page 3)
  grade: (ans: WizardAnswer) => WizardGradeOutput;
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
  /** Strictly 5 dynamic guided practice questions (5 distinct MOE exam ideas) */
  practice5: WizardQuestion[];
  /** Strictly 5 Official MOE-format exam questions (locked until Submit Exam on Q5) */
  exam5: WizardQuestion[];
}

// ==================== ANTI-MEMORIZATION & SHUFFLE UTILITIES ====================

export function shuffleArray<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function shuffleMcqOptions<T>(
  options: readonly T[],
  correctIndex: number,
  rng: () => number = Math.random,
): { options: T[]; correctIndex: number } {
  const indexed = options.map((opt, idx) => ({ opt, isRight: idx === correctIndex }));
  const shuffled = shuffleArray(indexed, rng);
  return {
    options: shuffled.map((x) => x.opt),
    correctIndex: Math.max(
      0,
      shuffled.findIndex((x) => x.isRight),
    ),
  };
}

export function seenStorageKey(subjectId: SubjectId): string {
  return `sa_seen_p_${subjectId}`;
}

export function loadSeenIds(subjectId: SubjectId): string[] {
  try {
    const raw = localStorage.getItem(seenStorageKey(subjectId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function markSeenIds(subjectId: SubjectId, ids: string[]): void {
  try {
    const existing = loadSeenIds(subjectId);
    const merged = Array.from(new Set([...existing, ...ids])).slice(-120);
    localStorage.setItem(seenStorageKey(subjectId), JSON.stringify(merged));
  } catch {
    /* ignore storage quota errors */
  }
}

export const QCOVERAGE_KEY = 'aser.qcoverage.v1';

export function recordQuestionCoverage(
  subjectId: SubjectId,
  entries: Array<{ id: string; isCorrect: boolean }>,
): void {
  try {
    const raw = localStorage.getItem(QCOVERAGE_KEY);
    const map: Record<
      string,
      { seen: string[]; correct: string[]; counts?: Record<string, number> }
    > = raw ? JSON.parse(raw) : {};
    const cur = map[subjectId] ?? { seen: [], correct: [], counts: {} };
    const seenSet = new Set(Array.isArray(cur.seen) ? cur.seen : []);
    const correctSet = new Set(Array.isArray(cur.correct) ? cur.correct : []);
    const counts: Record<string, number> =
      cur.counts && typeof cur.counts === 'object' ? { ...cur.counts } : {};

    // Backfill count=1 for any previously seen IDs without a counter yet
    for (const id of seenSet) {
      if (!counts[id]) counts[id] = 1;
    }

    for (const item of entries) {
      if (!item.id) continue;
      seenSet.add(item.id);
      counts[item.id] = (counts[item.id] ?? 0) + 1;
      if (item.isCorrect) correctSet.add(item.id);
    }

    map[subjectId] = {
      seen: Array.from(seenSet).slice(-300),
      correct: Array.from(correctSet).slice(-300),
      counts,
    };
    localStorage.setItem(QCOVERAGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore storage quota errors */
  }
}

/**
 * Selects `count` questions prioritizing:
 * 1) Unseen IDs (not in `localStorage['sa_seen_p_<subject>']`)
 * 2) Distinct MOE `formatBadge` types so Aser practices 5 distinct exam ideas
 * 3) Randomized rotation within unseen/seen pools so answers cannot be memorized
 */
export function pickDiverseQuestions(
  candidates: WizardQuestion[],
  subjectId: SubjectId,
  count = 5,
  excludeIds: Set<string> = new Set(),
  excludeFormats: Set<string> = new Set(),
): WizardQuestion[] {
  const seen = new Set(loadSeenIds(subjectId));
  const filtered = candidates.filter((c) => !excludeIds.has(c.baseId ?? c.id) && !excludeIds.has(c.id));
  const unseen = shuffleArray(filtered.filter((c) => !seen.has(c.baseId ?? c.id)));
  const previouslySeen = shuffleArray(filtered.filter((c) => seen.has(c.baseId ?? c.id)));
  const ordered = [...unseen, ...previouslySeen];

  const picked: WizardQuestion[] = [];
  const usedIds = new Set<string>();
  const usedFormats = new Set<string>(excludeFormats);

  // Pass 1: maximize distinct MOE question formats from unseen-first pool
  for (const q of ordered) {
    if (picked.length >= count) break;
    const key = q.baseId ?? q.id;
    if (usedIds.has(key)) continue;
    if (!usedFormats.has(q.formatBadge)) {
      picked.push(q);
      usedIds.add(key);
      usedFormats.add(q.formatBadge);
    }
  }

  // Pass 2: fill remaining slots up to `count` from unseen-first pool
  for (const q of ordered) {
    if (picked.length >= count) break;
    const key = q.baseId ?? q.id;
    if (usedIds.has(key)) continue;
    picked.push(q);
    usedIds.add(key);
  }

  // Pass 3: fallback to any candidate if excludeIds was too restrictive
  if (picked.length < count) {
    for (const q of shuffleArray(candidates)) {
      if (picked.length >= count) break;
      if (usedIds.has(q.id)) continue;
      picked.push(q);
      usedIds.add(q.id);
    }
  }

  return picked.slice(0, count);
}

// ==================== ANSWER COMPLETENESS & QUESTION RENDERER ====================

function isAnswerComplete(q: WizardQuestion, ans: WizardAnswer | undefined): boolean {
  if (!ans) return false;
  switch (q.kind) {
    case 'mcq':
      return typeof ans.mcqIndex === 'number';
    case 'text':
    case 'textarea':
      return Boolean(ans.text && ans.text.trim().length > 0);
    case 'multi_input': {
      const inputs = q.inputs ?? [];
      return inputs.length > 0 && inputs.every((inp) => Boolean(ans.multiInput?.[inp.id]?.trim()));
    }
    case 'multi_step': {
      const steps = q.steps ?? [];
      return steps.length > 0 && steps.every((st) => Boolean(ans.multiStep?.[st.id]));
    }
    case 'combo_choice_text':
      return Boolean(ans.choiceValue) && Boolean(ans.text && ans.text.trim().length > 0);
    case 'order': {
      const total = q.orderItems?.length ?? 0;
      return total > 0 && (ans.orderedIds?.length ?? 0) === total;
    }
  }
}

interface QuestionInputBodyProps {
  question: WizardQuestion;
  answer: WizardAnswer;
  onChange: (next: WizardAnswer) => void;
  disabled: boolean;
  /** Only true on Page 2 Practice AFTER clicking Check Answer */
  revealMcqColors: boolean;
  accent: 'sky' | 'amber';
}

const QuestionInputBody: React.FC<QuestionInputBodyProps> = ({
  question,
  answer,
  onChange,
  disabled,
  revealMcqColors,
  accent,
}) => {
  const qDir = question.dir ?? 'rtl';
  const pickedBorder =
    accent === 'amber'
      ? 'bg-[#F5B700]/20 border-[#F5B700] text-white'
      : 'bg-sky-500/20 border-sky-400 text-white';

  if (question.kind === 'mcq') {
    const opts = question.options ?? [];
    return (
      <div className="space-y-2 pt-1">
        {opts.map((opt, idx) => {
          const isPicked = answer.mcqIndex === idx;
          const isRightOpt = idx === question.correctIndex;
          let cls = 'bg-[#0B0F14] border-[#24303F] text-slate-200';
          if (revealMcqColors) {
            if (isRightOpt) cls = 'bg-emerald-500/15 border-emerald-400 text-emerald-200';
            else if (isPicked && !isRightOpt) cls = 'bg-amber-500/15 border-amber-400 text-amber-200';
          } else if (isPicked) {
            cls = pickedBorder;
          }
          return (
            <button
              key={idx}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ ...answer, mcqIndex: idx })}
              dir={qDir}
              className={`w-full min-h-[48px] rounded-xl border px-3.5 py-2.5 text-sm font-semibold text-start transition ${cls}`}
            >
              {opt}
            </button>
          );
        })}
      </div>
    );
  }

  if (question.kind === 'text') {
    return (
      <div className="space-y-1.5 pt-1">
        {question.inputLabel && (
          <label className="block text-xs font-semibold text-slate-300" dir={question.inputDir ?? qDir}>
            {question.inputLabel}
          </label>
        )}
        <input
          type="text"
          value={answer.text ?? ''}
          disabled={disabled}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          dir={question.inputDir ?? qDir}
          placeholder={question.placeholder ?? 'Type your answer...'}
          onChange={(e) => onChange({ ...answer, text: e.target.value })}
          className="w-full min-h-[48px] rounded-xl bg-[#0B0F14] border border-[#24303F] focus:border-sky-400 focus:outline-none px-3.5 py-2.5 text-base text-white placeholder:text-slate-500 disabled:opacity-75"
        />
      </div>
    );
  }

  if (question.kind === 'textarea') {
    return (
      <div className="space-y-1.5 pt-1">
        {question.inputLabel && (
          <label className="block text-xs font-semibold text-slate-300" dir={question.inputDir ?? qDir}>
            {question.inputLabel}
          </label>
        )}
        <textarea
          rows={3}
          value={answer.text ?? ''}
          disabled={disabled}
          autoComplete="off"
          dir={question.inputDir ?? qDir}
          placeholder={question.placeholder ?? 'Write your answer here...'}
          onChange={(e) => onChange({ ...answer, text: e.target.value })}
          className="w-full min-h-[96px] rounded-xl bg-[#0B0F14] border border-[#24303F] focus:border-sky-400 focus:outline-none px-3.5 py-2.5 text-base text-white placeholder:text-slate-500 leading-relaxed disabled:opacity-75"
        />
      </div>
    );
  }

  if (question.kind === 'multi_input') {
    const inputs = question.inputs ?? [];
    const currentMap = answer.multiInput ?? {};
    return (
      <div className="space-y-3 pt-1">
        {inputs.map((inp) => (
          <div key={inp.id} className="space-y-1.5">
            <label
              className="block text-xs font-semibold text-slate-200 leading-relaxed"
              dir={inp.dir ?? qDir}
            >
              {inp.label}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="text"
                value={currentMap[inp.id] ?? ''}
                disabled={disabled}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                dir={inp.dir ?? qDir}
                placeholder={inp.placeholder ?? 'Type value...'}
                onChange={(e) =>
                  onChange({
                    ...answer,
                    multiInput: { ...currentMap, [inp.id]: e.target.value },
                  })
                }
                className="flex-1 min-h-[48px] rounded-xl bg-[#0B0F14] border border-[#24303F] focus:border-sky-400 focus:outline-none px-3.5 py-2.5 text-base text-white placeholder:text-slate-500 disabled:opacity-75"
              />
              {inp.unit && (
                <span className="text-xs font-bold text-slate-300 px-2.5 py-2 rounded-lg bg-[#0B0F14] border border-[#24303F] shrink-0">
                  {inp.unit}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (question.kind === 'multi_step') {
    const steps = question.steps ?? [];
    const currentMap = answer.multiStep ?? {};
    return (
      <div className="space-y-3 pt-1">
        {steps.map((st, sIdx) => (
          <div key={st.id} className="rounded-xl bg-[#0B0F14] border border-[#24303F] p-3 space-y-2">
            <div className="text-xs font-bold text-sky-300" dir={st.dir ?? qDir}>
              Step {sIdx + 1}: {st.label}
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {st.options.map((opt) => {
                const picked = currentMap[st.id] === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      onChange({
                        ...answer,
                        multiStep: { ...currentMap, [st.id]: opt },
                      })
                    }
                    dir={st.dir ?? qDir}
                    className={`w-full min-h-[44px] rounded-lg border px-3 py-2 text-sm font-semibold text-start transition ${
                      picked
                        ? pickedBorder
                        : 'bg-[#131A22] border-[#24303F] text-slate-200'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (question.kind === 'combo_choice_text') {
    const choiceOpts = question.choiceOptions ?? [];
    return (
      <div className="space-y-3 pt-1">
        <div className="space-y-2">
          {question.choiceLabel && (
            <div className="text-xs font-bold text-sky-300" dir={question.choiceDir ?? qDir}>
              {question.choiceLabel}
            </div>
          )}
          <div className="grid grid-cols-1 gap-1.5">
            {choiceOpts.map((opt) => {
              const picked = answer.choiceValue === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange({ ...answer, choiceValue: opt })}
                  dir={question.choiceDir ?? qDir}
                  className={`w-full min-h-[44px] rounded-xl border px-3.5 py-2 text-sm font-semibold text-start transition ${
                    picked ? pickedBorder : 'bg-[#0B0F14] border-[#24303F] text-slate-200'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          {question.textLabel && (
            <label
              className="block text-xs font-bold text-amber-300"
              dir={question.textDir ?? qDir}
            >
              {question.textLabel}
            </label>
          )}
          {question.textMultiline ? (
            <textarea
              rows={3}
              value={answer.text ?? ''}
              disabled={disabled}
              autoComplete="off"
              dir={question.textDir ?? qDir}
              placeholder={question.textPlaceholder ?? 'Write your answer...'}
              onChange={(e) => onChange({ ...answer, text: e.target.value })}
              className="w-full min-h-[92px] rounded-xl bg-[#0B0F14] border border-[#24303F] focus:border-sky-400 focus:outline-none px-3.5 py-2.5 text-base text-white placeholder:text-slate-500 leading-relaxed disabled:opacity-75"
            />
          ) : (
            <input
              type="text"
              inputMode="text"
              value={answer.text ?? ''}
              disabled={disabled}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              dir={question.textDir ?? qDir}
              placeholder={question.textPlaceholder ?? 'Type your answer...'}
              onChange={(e) => onChange({ ...answer, text: e.target.value })}
              className="w-full min-h-[48px] rounded-xl bg-[#0B0F14] border border-[#24303F] focus:border-sky-400 focus:outline-none px-3.5 py-2.5 text-base text-white placeholder:text-slate-500 disabled:opacity-75"
            />
          )}
        </div>
      </div>
    );
  }

  // 'order' — Tap-to-order chronological sequence
  const items = question.orderItems ?? [];
  const orderedIds = answer.orderedIds ?? [];
  const remaining = items.filter((it) => !orderedIds.includes(it.id));

  return (
    <div className="space-y-3 pt-1">
      {/* Selected Order Box */}
      <div className="rounded-xl bg-[#0B0F14] border border-[#24303F] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-sky-300">
            Selected Order ({orderedIds.length} / {items.length})
          </span>
          {!disabled && orderedIds.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChange({ ...answer, orderedIds: orderedIds.slice(0, -1) })}
                className="min-h-[32px] px-2.5 rounded-lg bg-[#131A22] border border-[#24303F] text-slate-200 text-[11px] font-bold inline-flex items-center gap-1"
              >
                <Undo2 className="w-3 h-3" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                onClick={() => onChange({ ...answer, orderedIds: [] })}
                className="min-h-[32px] px-2.5 rounded-lg bg-[#131A22] border border-[#24303F] text-amber-300 text-[11px] font-bold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Order</span>
              </button>
            </div>
          )}
        </div>

        {orderedIds.length === 0 ? (
          <div className="text-xs text-slate-400 py-1">
            Tap the events below in order from oldest (1) to newest ({items.length}).
          </div>
        ) : (
          <div className="space-y-1.5">
            {orderedIds.map((id, idx) => {
              const found = items.find((it) => it.id === id);
              return (
                <div
                  key={id}
                  dir={qDir}
                  className="rounded-lg bg-sky-500/15 border border-sky-500/40 px-3 py-2 text-xs font-semibold text-white flex items-center gap-2"
                >
                  <span className="w-5 h-5 rounded-full bg-sky-500 text-[#0B0F14] font-extrabold text-[11px] flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span>{found?.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Remaining Unpicked Events */}
      {remaining.length > 0 && (
        <div className="space-y-1.5">
          {remaining.map((it) => (
            <button
              key={it.id}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ ...answer, orderedIds: [...orderedIds, it.id] })}
              dir={qDir}
              className="w-full min-h-[46px] rounded-xl bg-[#0B0F14] border border-[#24303F] hover:border-sky-400 px-3.5 py-2.5 text-sm font-semibold text-slate-200 text-start transition"
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ==================== MAIN 4-PAGE SEQUENTIAL WIZARD ====================

interface Props {
  params: DropParams;
  lesson: WizardLessonBundle;
  onRecordVerified?: (attempts: number, passes: number) => void;
}

type PageNum = 1 | 2 | 3 | 4;

const PAGE_HELP: Record<PageNum, { titleEn: string; lines: string[] }> = {
  1: {
    titleEn: 'How to Use · Page 1 (Explain)',
    lines: [
      '1) شغّل التسجيل الصوتي واسمع الشرح بالمصري مع المصطلحات الإنجليزي زي الامتحان.',
      '2) بص على السبورة التفاعلية والألوان والأسهم عشان تثبّت الفكرة في دماغك.',
      '3) لما تفهم الفكرة (في دقيقتين)، اضغط Next Page تحت عشان تبدأ التدريب.',
    ],
  },
  2: {
    titleEn: 'How to Use · Page 2 (Practice)',
    lines: [
      '1) قدامك 5 أسئلة تدريب متنوعة على 5 أفكار امتحان مختلفة — لو وقفت اضغط Show Hint.',
      '2) اكتب إجابتك بكيبورد الموبايل العادي أو اختار الإجابة واضغط Check Answer.',
      '3) التطبيق هيقولك فوراً ليه صح أو ليه غلط، وبعدين اضغط Next Question لحد ما تخلص الـ 5 أسئلة.',
    ],
  },
  3: {
    titleEn: 'How to Use · Page 3 (Mini-Exam)',
    lines: [
      '1) دي 5 أسئلة مطابقة لأسئلة النماذج الاسترشادية الرسمية — مفيش تلميحات هنا.',
      '2) حل الأسئلة الـ 5 ورا بعض بـ Next Question، وفي السؤال الخامس اضغط Submit Exam.',
      '3) أول ما تضغط Submit Exam هتظهرلك درجتك والإجابة النموذجية لكل سؤال عشان تراجعها.',
    ],
  },
  4: {
    titleEn: 'How to Use · Page 4 (Done)',
    lines: [
      '1) عاش يا آسر! خلصت الشرح والتدريب والامتحان السريع للدرس ده.',
      '2) اضغط Finish & Return تحت عشان ترجع لتطبيق Super Aser ويتسجل الدرس وتتحسب الأسئلة في عداد النماذج.',
    ],
  },
};

export const GuidedMissionWizard: React.FC<Props> = ({ params, lesson, onRecordVerified }) => {
  const [page, setPage] = useState<PageNum>(1);
  const [helpOpen, setHelpOpen] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [qStallSec, setQStallSec] = useState(0);
  const isQuickStart = params.blockMin <= 2;
  const startedAtRef = useRef<number>(Date.now());
  const emittedRef = useRef<boolean>(false);
  const seenMarkedRef = useRef<boolean>(false);

  // Page 2: Practice (5 dynamic questions — per-question state so Previous/Next never loses work)
  const [pIdx, setPIdx] = useState(0);
  const [pAnswers, setPAnswers] = useState<Record<number, WizardAnswer>>({});
  const [pGrades, setPGrades] = useState<Record<number, WizardGradeOutput>>({});
  const [pShowHint, setPShowHint] = useState<Record<number, boolean>>({});
  const [everUsedHint, setEverUsedHint] = useState(false);

  // Page 3: Mini-Exam (5 official MOE-format questions — strict Exam Lock until Submit Exam!)
  const [eIdx, setEIdx] = useState(0);
  const [eAnswers, setEAnswers] = useState<Record<number, WizardAnswer>>({});
  const [eSubmitted, setESubmitted] = useState(false);

  const practiceList = useMemo(
    () => lesson.practice5.slice(0, isQuickStart ? 2 : 5),
    [lesson.practice5, isQuickStart],
  );
  const examList = useMemo(() => lesson.exam5.slice(0, 5), [lesson.exam5]);
  const currentPractice = practiceList[pIdx];
  const currentExam = examList[eIdx];

  // Calm 12-min focus timer + 180s per-question struggle ceiling (Stage 1/2 evidence)
  useEffect(() => {
    const t = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAtRef.current) / 1000));
      setQStallSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    setQStallSec(0);
  }, [page, pIdx, eIdx]);

  // Record chosen practice IDs in localStorage['sa_seen_p_<subject>'] once per session
  useEffect(() => {
    if (seenMarkedRef.current || practiceList.length === 0) return;
    seenMarkedRef.current = true;
    markSeenIds(
      lesson.subjectId,
      practiceList.map((q) => q.baseId ?? q.id),
    );
  }, [lesson.subjectId, practiceList]);

  const pPasses = useMemo(
    () => Object.values(pGrades).filter((g) => g.isCorrect).length,
    [pGrades],
  );
  const pCheckedCount = Object.keys(pGrades).length;

  const examGrades = useMemo<WizardGradeOutput[]>(() => {
    if (!eSubmitted) return [];
    return examList.map((q, i) => q.grade(eAnswers[i] ?? {}));
  }, [eSubmitted, examList, eAnswers]);

  const examScore = useMemo(
    () => examGrades.filter((g) => g.isCorrect).length,
    [examGrades],
  );

  const allExamAnswered = useMemo(
    () => examList.length > 0 && examList.every((q, i) => isAnswerComplete(q, eAnswers[i])),
    [examList, eAnswers],
  );

  // Scroll to top cleanly on every page or question change
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [page, pIdx, eIdx, eSubmitted]);

  const emitReceipt = (exit: DropEvent['exit']) => {
    if (emittedRef.current) return;
    emittedRef.current = true;
    const durationSec = Math.max(10, Math.round((Date.now() - startedAtRef.current) / 1000));
    const examAnsweredCount = examList.filter((q, i) => isAnswerComplete(q, eAnswers[i])).length;
    const totalAttempts = pCheckedCount + (eSubmitted ? examList.length : examAnsweredCount);
    const totalPasses = pPasses + (eSubmitted ? examScore : 0);
    const completed =
      page === 4 || eSubmitted || (isQuickStart ? totalAttempts >= 2 : totalAttempts >= 5);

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
      attempts: Math.max(totalAttempts, completed ? 5 : 0),
      passes: totalPasses,
      stalledCount: everUsedHint ? 1 : 0,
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

  const emitReceiptRef = useRef(emitReceipt);
  emitReceiptRef.current = emitReceipt;
  const pageRef = useRef(page);
  pageRef.current = page;
  const progressCountRef = useRef(0);
  progressCountRef.current = pCheckedCount + (eSubmitted ? 5 : 0);

  // Auto-save verified receipt as soon as Aser reaches Page 4 (so closing Safari never loses a finished round!)
  useEffect(() => {
    if (page === 4) {
      emitReceiptRef.current('done');
    }
  }, [page]);

  // Safety net: if Aser swipes back or closes iPhone Safari after answering questions without tapping Back to Hub
  useEffect(() => {
    const flushOnLeave = () => {
      if (progressCountRef.current > 0) {
        emitReceiptRef.current(pageRef.current === 4 ? 'done' : 'early');
      }
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushOnLeave();
    };
    window.addEventListener('pagehide', flushOnLeave);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', flushOnLeave);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const handleReturnToHub = (exit: DropEvent['exit']) => {
    emitReceipt(exit);
    window.location.assign(HUB_URL);
  };

  const stepLabels = isQuickStart
    ? ['1. Explain', '2. Practice (2)', '3. Exam (Opt)', '4. Done']
    : ['1. Explain', '2. Practice (5)', '3. Exam (5)', '4. Done'];
  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');
  const showStruggleNudge = page === 2 && !pGrades[pIdx] && qStallSec >= 180;
  const showBreakNudge = !isQuickStart && elapsedSec >= 720 && page < 4;
  const currentPGrade = pGrades[pIdx];
  const currentPAnswer = pAnswers[pIdx] ?? {};
  const currentPHintOpen = Boolean(pShowHint[pIdx]);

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
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-[#131A22] border border-[#24303F] text-slate-300">
                {mm}:{ss}
              </span>
              <span className="text-xs font-bold text-[#F5B700]">
                {lesson.subjectLabelEn} · {page}/4
              </span>
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="min-h-[36px] px-2.5 rounded-lg bg-[#131A22] border border-[#24303F] text-sky-300 text-xs font-semibold inline-flex items-center gap-1"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>How to Use?</span>
              </button>
            </div>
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

      {/* Page-Specific How to Use? Modal */}
      {helpOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-[400px] rounded-2xl bg-[#131A22] border border-[#24303F] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">{PAGE_HELP[page].titleEn}</h2>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="min-h-[38px] min-w-[38px] rounded-lg bg-[#0B0F14] border border-[#24303F] flex items-center justify-center text-slate-300"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-slate-200 leading-relaxed" dir="rtl">
              {PAGE_HELP[page].lines.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#F5B700] text-[#0B0F14] font-bold text-sm"
            >
              Got It
            </button>
          </div>
        </div>
      )}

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
                  <div className="text-xs text-slate-200 leading-relaxed">{lesson.keyRule}</div>
                </section>
              )}
            </>
          )}

          {/* ==================== PAGE 2: GUIDED PRACTICE (5 DYNAMIC QUESTIONS) ==================== */}
          {page === 2 && currentPractice && (
            <section className="rounded-2xl bg-[#131A22] border border-[#24303F] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-sky-400">
                    Practice · Question {pIdx + 1} of {practiceList.length}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/40 text-sky-200">
                    {currentPractice.formatBadge}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEverUsedHint(true);
                    setPShowHint((prev) => ({ ...prev, [pIdx]: !prev[pIdx] }));
                  }}
                  className="min-h-[38px] px-3 rounded-lg bg-[#0B0F14] border border-amber-500/50 text-[#F5B700] text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>{currentPHintOpen ? 'Hide Hint' : 'Show Hint'}</span>
                </button>
              </div>

              {/* 5-Question Practice Progress Strip */}
              <div className="grid grid-cols-5 gap-1.5">
                {practiceList.map((q, i) => {
                  const g = pGrades[i];
                  const active = i === pIdx;
                  return (
                    <div
                      key={q.id}
                      className={`min-h-[30px] rounded-lg text-[11px] font-bold border flex items-center justify-center ${
                        active
                          ? 'bg-sky-500 text-[#0B0F14] border-sky-400'
                          : g
                            ? g.isCorrect
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                              : 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                            : 'bg-[#0B0F14] text-slate-500 border-[#24303F]'
                      }`}
                    >
                      P{i + 1}
                    </div>
                  );
                })}
              </div>

              {currentPractice.visual && <div>{currentPractice.visual}</div>}

              {currentPractice.context && (
                <div
                  className="rounded-xl bg-[#0B0F14] border border-[#24303F] p-3 text-xs text-slate-300 leading-relaxed whitespace-pre-line"
                  dir={currentPractice.dir ?? 'rtl'}
                >
                  {currentPractice.context}
                </div>
              )}

              <div
                className="text-base font-bold text-white leading-relaxed"
                dir={currentPractice.dir ?? 'rtl'}
              >
                {currentPractice.prompt}
              </div>

              {/* On-demand Hint (hidden until Show Hint is clicked) */}
              {currentPHintOpen && currentPractice.hint && (
                <div
                  className="rounded-xl bg-amber-500/10 border border-amber-500/40 p-3 text-xs text-amber-200 leading-relaxed"
                  dir="rtl"
                >
                  <strong>تلميح:</strong> {currentPractice.hint}
                </div>
              )}

              {/* 12/3 Systematic Break Nudge (gentle, never forces exit) */}
              {showBreakNudge && (
                <div
                  className="rounded-xl bg-sky-500/10 border border-sky-500/40 px-3.5 py-2.5 text-xs text-sky-200 leading-relaxed"
                  dir="rtl"
                >
                  عدّى ١٢ دقيقة تركيز — لو حاسس بتعب خد راحة ٣ دقايق، أو كمّل لو مستمتع!
                </div>
              )}

              {/* 180s Struggle Ceiling Nudge (Stage 1/2 Cheap Intel rule) */}
              {showStruggleNudge && (
                <div
                  className="rounded-xl bg-amber-500/10 border border-amber-500/45 px-3.5 py-2.5 text-xs text-amber-200 leading-relaxed"
                  dir="rtl"
                >
                  السؤال ده معطّلك شوية — اضغط <strong>Show Hint</strong> فوق وخد المعلومة ببلاش (Cheap Intel) بدون أي خصم!
                </div>
              )}

              {/* Interactive Input / Choices (Native Mobile Keyboard Only) */}
              <QuestionInputBody
                question={currentPractice}
                answer={currentPAnswer}
                onChange={(next) => setPAnswers((prev) => ({ ...prev, [pIdx]: next }))}
                disabled={Boolean(currentPGrade)}
                revealMcqColors={Boolean(currentPGrade)}
                accent="sky"
              />

              {/* Check Answer Button */}
              {!currentPGrade && (
                <button
                  type="button"
                  disabled={!isAnswerComplete(currentPractice, currentPAnswer)}
                  onClick={() => {
                    const result = currentPractice.grade(currentPAnswer);
                    setPGrades((prev) => ({ ...prev, [pIdx]: result }));
                    recordQuestionCoverage(lesson.subjectId, [
                      { id: currentPractice.baseId ?? currentPractice.id, isCorrect: result.isCorrect },
                    ]);
                  }}
                  className="w-full min-h-[48px] rounded-xl bg-sky-500 disabled:bg-slate-700 disabled:text-slate-400 text-[#0B0F14] font-extrabold text-sm transition"
                >
                  Check Answer
                </button>
              )}

              {/* Immediate WHY Right / WHY Wrong Feedback */}
              {currentPGrade && (
                <div
                  dir="rtl"
                  className={`rounded-xl border p-3.5 space-y-2 text-xs leading-relaxed ${
                    currentPGrade.isCorrect
                      ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-200'
                      : 'bg-sky-500/10 border-sky-500/50 text-sky-100'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5 text-sm">
                    {currentPGrade.isCorrect ? (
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
                  <div>
                    {currentPGrade.isCorrect
                      ? (currentPGrade.whyRight ?? currentPGrade.explanation)
                      : (currentPGrade.whyWrong ?? currentPGrade.explanation)}
                  </div>
                  <div
                    className="rounded-lg bg-[#0B0F14]/80 border border-emerald-500/30 px-3 py-2 text-emerald-300 font-semibold"
                    dir={currentPractice.dir ?? 'rtl'}
                  >
                    <span className="text-slate-400 font-normal">Model answer: </span>
                    {currentPGrade.modelAnswerDisplay}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* ==================== PAGE 3: MINI-EXAM (5 OFFICIAL MOE QUESTIONS — LOCKED UNTIL Q5) ==================== */}
          {page === 3 && !eSubmitted && currentExam && (
            <section className="rounded-2xl bg-[#131A22] border border-[#24303F] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-[#F5B700] inline-flex items-center gap-1.5">
                    <ClipboardCheck className="w-4 h-4" />
                    <span>
                      Mini-Exam · Q{eIdx + 1} of {examList.length}
                    </span>
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-200">
                    {currentExam.formatBadge}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                  Answers after Q5
                </span>
              </div>

              {/* 5-Question Dot Bar */}
              <div className="grid grid-cols-5 gap-1.5">
                {examList.map((q, i) => {
                  const answered = isAnswerComplete(q, eAnswers[i]);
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

              {currentExam.visual && <div>{currentExam.visual}</div>}

              {currentExam.context && (
                <div
                  className="rounded-xl bg-[#0B0F14] border border-[#24303F] p-3 text-xs text-slate-300 leading-relaxed whitespace-pre-line"
                  dir={currentExam.dir ?? 'rtl'}
                >
                  {currentExam.context}
                </div>
              )}

              <div
                className="text-base font-bold text-white leading-relaxed"
                dir={currentExam.dir ?? 'rtl'}
              >
                {currentExam.prompt}
              </div>

              {/* Exam Lock: ZERO hints, ZERO right/wrong feedback until Submit Exam */}
              <QuestionInputBody
                question={currentExam}
                answer={eAnswers[eIdx] ?? {}}
                onChange={(next) => setEAnswers((prev) => ({ ...prev, [eIdx]: next }))}
                disabled={false}
                revealMcqColors={false}
                accent="amber"
              />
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
                const res = examGrades[i];
                const isCorrect = res?.isCorrect ?? false;
                return (
                  <div
                    key={q.id}
                    className={`rounded-2xl bg-[#131A22] border p-3.5 space-y-2 ${
                      isCorrect ? 'border-emerald-500/40' : 'border-amber-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-400">Question {i + 1}</span>
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#0B0F14] border border-[#24303F] text-slate-300">
                          {q.formatBadge}
                        </span>
                      </div>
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
                    <div
                      className={`text-xs ${isCorrect ? 'text-emerald-300' : 'text-amber-300'}`}
                      dir={q.dir ?? 'rtl'}
                    >
                      <span className="font-semibold">Your answer: </span>
                      {res?.userAnswerDisplay}
                    </div>
                    <div className="text-xs text-emerald-300 font-semibold" dir={q.dir ?? 'rtl'}>
                      <span>Official model answer: </span>
                      {res?.modelAnswerDisplay}
                    </div>
                    {(res?.explanation || res?.whyRight || res?.whyWrong) && (
                      <div className="text-xs text-slate-300 leading-relaxed" dir="rtl">
                        {res.explanation ?? (isCorrect ? res.whyRight : res.whyWrong)}
                      </div>
                    )}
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
                عاش يا آسر! خلصت الشرح + 5 أسئلة تدريب متنوعة + 5 أسئلة بنظام الامتحان الرسمي. اضغط
                الزرار عشان ترجع للوبي وتسجل الدرس.
              </p>
            </section>
          )}
        </div>
      </main>

      {/* Fixed Bottom Navigation — Strictly English-Only Buttons */}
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
                    setPIdx((i) => i - 1);
                  } else {
                    setPage(1);
                  }
                }}
                className="min-h-[52px] px-4 rounded-xl bg-[#131A22] border border-[#24303F] text-slate-200 font-bold text-xs"
              >
                Previous
              </button>
              {isQuickStart && pIdx + 1 >= practiceList.length && currentPGrade && (
                <button
                  type="button"
                  onClick={() => {
                    emitReceipt('done');
                    setPage(4);
                  }}
                  className="min-h-[52px] px-3.5 rounded-xl bg-emerald-500 text-[#0B0F14] font-extrabold text-xs whitespace-nowrap"
                >
                  Finish Quick Start ✓
                </button>
              )}
              <button
                type="button"
                disabled={!currentPGrade}
                onClick={() => {
                  if (pIdx + 1 < practiceList.length) {
                    setPIdx((i) => i + 1);
                  } else {
                    setPage(3);
                  }
                }}
                className="flex-1 min-h-[52px] rounded-xl bg-[#F5B700] disabled:bg-slate-800 disabled:text-slate-500 text-[#0B0F14] font-extrabold text-sm flex items-center justify-center gap-2"
              >
                <span>
                  {pIdx + 1 < practiceList.length
                    ? 'Next Question'
                    : isQuickStart
                      ? 'Optional Exam →'
                      : 'Next Page'}
                </span>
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
                  disabled={!isAnswerComplete(currentExam, eAnswers[eIdx])}
                  onClick={() => setEIdx((i) => i + 1)}
                  className="flex-1 min-h-[52px] rounded-xl bg-[#F5B700] disabled:bg-slate-800 disabled:text-slate-500 text-[#0B0F14] font-extrabold text-sm flex items-center justify-center gap-2"
                >
                  <span>Next Question</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!allExamAnswered}
                  onClick={() => {
                    const graded = examList.map((q, i) => ({
                      id: q.baseId ?? q.id,
                      isCorrect: q.grade(eAnswers[i] ?? {}).isCorrect,
                    }));
                    recordQuestionCoverage(lesson.subjectId, graded);
                    setESubmitted(true);
                  }}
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
