// Super Aser shared contract v1.1. Identical file in all five study apps and the SuperAser Hub.
export type SubjectId = 'arabic' | 'social' | 'english' | 'math' | 'science';

export const APP_DIR: Record<SubjectId, string> = {
  arabic: 'AserArabic',
  social: 'AserSocial',
  english: 'AserEnglish',
  math: 'AserMath',
  science: 'AserScience',
};

/** Math uses state routing (no HashRouter): handled via parseDrop in AserMath/src/App.tsx. */
const ROUTE: Record<SubjectId, ((id: string) => string) | null> = {
  arabic: (id) => `#/mission/${id}`,
  english: (id) => `#/mission/${id}`,
  social: (id) => `#/archetype/${id}`,
  science: (id) => `#/archetype/${id}`,
  math: null,
};

export interface DropParams {
  dropId: string;
  archetypeId: string; // A01, G03, H02, E07, M13, S05 ...
  blockMin: number; // clamped to 2..25 (2 = Hot Drop comeback, 12 = standard drop)
  bridge: 'ar' | 'off';
  tone: 'direct' | 'calm';
}

export interface DropEvent {
  v: 1;
  id: string;
  dropId: string;
  subjectId: SubjectId;
  archetypeId: string;
  day: string; // YYYY-MM-DD, Africa/Cairo
  blocksCompleted: 0 | 1; // 1 only with verified retrieval (>=1 on 2m Hot Drop, >=2 on standard)
  attempts: number;
  passes: number;
  stalledCount: number;
  neededArabicBridge: boolean | null;
  delayedRecallPassed: boolean | null;
  durationSec: number; // foreground seconds only
  exit: 'done' | 'early' | 'recovered';
}

export const DROP_KEY = 'aser.drop.v1';
export const OUTBOX_KEY = 'aser.outbox.v1';
export const UI_PREFS_KEY = 'aser.uiPrefs.v1';

const ARCH = /^[AGHEMS]\d{2}$/;
const DROP = /^[A-Za-z0-9_-]{1,32}$/;

export function subjectFromPath(pathname: string): SubjectId | null {
  const dir = pathname.split('/').filter(Boolean)[0];
  return (Object.keys(APP_DIR) as SubjectId[]).find((s) => APP_DIR[s] === dir) ?? null;
}

/** Parameters live BEFORE the hash so existing HashRouter routes stay completely intact. */
export function parseDrop(search: string): DropParams | null {
  const q = new URLSearchParams(search);
  const dropId = q.get('drop') ?? '';
  const archetypeId = q.get('a') ?? '';
  if (q.get('sa') !== '1' || !DROP.test(dropId) || !ARCH.test(archetypeId)) return null;
  const min = Number(q.get('min') ?? 12);
  return {
    dropId,
    archetypeId,
    blockMin: Number.isFinite(min) ? Math.min(25, Math.max(2, Math.round(min))) : 12,
    bridge: q.get('bridge') === 'ar' ? 'ar' : 'off',
    tone: q.get('tone') === 'calm' ? 'calm' : 'direct',
  };
}

/** Fixed return target on purpose (no open-redirect surface). */
export function buildDropUrl(subject: SubjectId, p: DropParams): string {
  const q = new URLSearchParams({
    sa: '1',
    drop: p.dropId,
    a: p.archetypeId,
    min: String(p.blockMin),
    bridge: p.bridge,
    tone: p.tone,
  });
  return `/${APP_DIR[subject]}/?${q}${ROUTE[subject]?.(p.archetypeId) ?? ''}`;
}

export const HUB_URL = '/SuperAser/#/done';
