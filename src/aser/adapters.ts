// Read-only views over each study app's existing localStorage (same origin). Never writes to them.
import type { SubjectId } from './contract';

export interface ItemStat {
  attempts: number | null; // null: app keeps no integer counter (English)
  passes: number | null; // null: infer from fails === 0
  fails: number; // consecutive fails
  stamp: string; // changes on every recorded attempt
  delayed: boolean | null; // passed again >= 48h later
  touched: boolean;
  independentPass: boolean; // at least one unseen/unsupported pass
}

const KEY: Record<SubjectId, string> = {
  arabic: 'aser-arabic-prep3-v1',
  social: 'aser-social-prep3-v1',
  english: 'aser-english-prep3-v1',
  math: 'aser_math_prep3_state_v1',
  science: 'aser-science-prep3-v1',
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

function table(subject: SubjectId): Record<string, Raw> {
  try {
    const d = JSON.parse(localStorage.getItem(KEY[subject]) ?? 'null');
    if (!d) return {};
    if (subject === 'math') return d.archetypes ?? {};
    return (
      (subject === 'english' || subject === 'science'
        ? d.state?.progress
        : d.state?.progressByArchetype) ?? {}
    );
  } catch {
    return {};
  }
}

function toStat(subject: SubjectId, r: Raw): ItemStat {
  switch (subject) {
    case 'arabic': {
      const n = num(r.gmAttempts) + num(r.cloneAttempts);
      return {
        attempts: n,
        passes: num(r.gmCorrect) + num(r.cloneCorrect),
        fails: num(r.consecutiveFailures),
        stamp: String(n),
        delayed: !!r.delayedCheckPassed,
        touched: n > 0,
        independentPass: num(r.independentClonePasses) > 0,
      };
    }
    case 'social':
      return {
        attempts: num(r.attempts),
        passes: null,
        fails: num(r.consecutiveMisses),
        stamp: String(r.lastStudiedAt ?? ''),
        delayed: null,
        touched: num(r.attempts) > 0,
        independentPass: num(r.passedIndependentClones) > 0,
      };
    case 'english':
      return {
        attempts: null,
        passes: null,
        fails: num(r.consecutiveFails),
        stamp: String(r.lastPracticedAt ?? ''),
        delayed: null,
        touched: !!r.lastPracticedAt,
        independentPass: num(r.unseenPassStreak) > 0,
      };
    case 'math': {
      const m = r.memorization ?? {};
      const n = num(m.gmAttempts) + num(m.cloneAttempts);
      return {
        attempts: n,
        passes: null,
        fails: num(r.consecutiveFails),
        stamp: String(r.lastAttemptAt ?? ''),
        delayed: !!m.delayedRetrievalPassed,
        touched: n > 0,
        independentPass: num(m.clonePassed) > 0,
      };
    }
    case 'science':
      return {
        attempts: num(r.attempts),
        passes: num(r.correctCount),
        fails: num(r.consecutiveMisses),
        stamp: String(num(r.attempts)),
        delayed: null,
        touched: num(r.attempts) > 0,
        independentPass: num(r.correctCount) > 0,
      };
  }
}

export function readSubject(subject: SubjectId): Record<string, ItemStat> {
  const out: Record<string, ItemStat> = {};
  for (const [id, r] of Object.entries(table(subject))) out[id] = toStat(subject, r);
  return out;
}

/** New verified attempts and passes between two snapshots. */
export function diff(before: Record<string, ItemStat>, after: Record<string, ItemStat>) {
  let attempts = 0;
  let passes = 0;
  let delayed: boolean | null = null;
  for (const [id, a] of Object.entries(after)) {
    const b = before[id];
    const d =
      a.attempts !== null
        ? Math.max(0, a.attempts - (b?.attempts ?? 0))
        : a.stamp && a.stamp !== (b?.stamp ?? '')
          ? 1
          : 0;
    attempts += d;
    if (d > 0) {
      passes +=
        a.passes !== null ? Math.max(0, a.passes - (b?.passes ?? 0)) : a.fails === 0 ? d : 0;
    }
    if (a.delayed !== null) delayed = delayed === true || (a.delayed && !b?.delayed);
  }
  return { attempts, passes, delayed };
}
