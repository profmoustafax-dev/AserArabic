import type { ArabicArchetype, ArchetypeProgress } from '../types/curriculum';

/**
 * ROI(a) = ((MaxMarks_a - EarnedMarks_a) * P(Appear_a)) / EstHoursToMastery_a
 */
export function computeRoiScore(
  maxMarks: number,
  earnedMarks: number,
  appearProbability: number,
  estHoursToMastery: number,
): number {
  const recoverable = Math.max(0, maxMarks - earnedMarks);
  const denom = Math.max(0.15, estHoursToMastery);
  return Number(((recoverable * appearProbability) / denom).toFixed(2));
}

export interface RankedArchetype {
  archetype: ArabicArchetype;
  securedMarks: number;
  recoverableMarks: number;
  roiScore: number;
  memorizationFlagged: boolean;
  parked: boolean;
}

export function rankArchetypesByRoi(
  archetypes: ArabicArchetype[],
  progressByArchetype: Record<string, ArchetypeProgress>,
  now = new Date(),
): RankedArchetype[] {
  return archetypes
    .map((archetype) => {
      const prog = progressByArchetype[archetype.id];
      const secured = prog ? Math.min(archetype.maxMarks, prog.securedMarks) : 0;
      const parked = Boolean(prog?.parkedUntilISO && new Date(prog.parkedUntilISO) > now);
      const roiScore = computeRoiScore(
        archetype.maxMarks,
        secured,
        archetype.appearProbability,
        archetype.estHoursToMastery,
      );
      return {
        archetype,
        securedMarks: secured,
        recoverableMarks: Math.max(0, Number((archetype.maxMarks - secured).toFixed(1))),
        roiScore,
        memorizationFlagged: Boolean(prog?.memorizationFlagged),
        parked,
      };
    })
    .sort((a, b) => {
      // Deprioritize parked items cleanly so Aser gets winnable missions today
      if (a.parked !== b.parked) return a.parked ? 1 : -1;
      if (b.roiScore !== a.roiScore) return b.roiScore - a.roiScore;
      return b.archetype.maxMarks - a.archetype.maxMarks;
    });
}

export function detectMemorizationIllusion(prog: ArchetypeProgress): boolean {
  if (prog.gmAttempts < 1 || prog.cloneAttempts < 1) return false;
  const gmAcc = prog.gmCorrect / prog.gmAttempts;
  const cloneAcc = prog.cloneCorrect / prog.cloneAttempts;
  const transferGap = gmAcc - cloneAcc;
  return gmAcc >= 0.8 && cloneAcc < 0.5 && transferGap >= 0.4;
}
