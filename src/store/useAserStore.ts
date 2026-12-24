import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ARCHETYPE_MAP, ARCHETYPES } from '../data/archetypes';
import { detectMemorizationIllusion } from '../engine/roi';
import type { ArchetypeProgress, MirrorExamGradeReport } from '../types/curriculum';

export interface RescueCheckpoint {
  archetypeId: string;
  variantIndex: number;
  toolId: string;
  draftNote?: string;
}

export interface DailyPlanMission {
  archetypeId: string;
  titleAr: string;
  reasonAr: string;
  estMinutes: number;
  targetMarks: number;
}

export interface DailyStudyPlan {
  generatedAtISO: string;
  headlineAr: string;
  strategyAr: string;
  missions: DailyPlanMission[];
  source: 'gemini-helium' | 'offline-roi';
}

interface AserState {
  progressByArchetype: Record<string, ArchetypeProgress>;
  completedTools: Record<string, boolean>;
  mirrorHistory: MirrorExamGradeReport[];
  rescueCheckpoint: RescueCheckpoint | null;
  studyCue: string;
  audioSpeed: 1 | 1.15 | 1.25 | 1.5;
  dailyPlan: DailyStudyPlan | null;
  paperCheckDoneDates: string[];

  recordVariantAttempt: (params: {
    archetypeId: string;
    isGuidingModel: boolean;
    passed: boolean;
    earnedMarks: number;
    maxMarks: number;
    independent: boolean;
  }) => { triggerToolRescue: boolean; triggerParkForTomorrow: boolean };

  completeToolUnlock: (toolId: string) => void;
  setRescueCheckpoint: (cp: RescueCheckpoint | null) => void;
  recordMirrorAttempt: (report: MirrorExamGradeReport) => void;
  setStudyCue: (cue: string) => void;
  setAudioSpeed: (speed: 1 | 1.15 | 1.25 | 1.5) => void;
  setDailyPlan: (plan: DailyStudyPlan) => void;
  markPaperPracticeToday: () => void;
  getTotalSecuredMarks: () => number;
}

function createInitialProgress(archetypeId: string): ArchetypeProgress {
  return {
    archetypeId,
    securedMarks: 0,
    fadeLevel: 3,
    consecutiveFailures: 0,
    gmAttempts: 0,
    gmCorrect: 0,
    cloneAttempts: 0,
    cloneCorrect: 0,
    independentClonePasses: 0,
    delayedCheckPassed: false,
    memorizationFlagged: false,
    competency: {
      conceptualPrereq: 0.4,
      proceduralExecution: 0.3,
      examArabicPhrasing: 0.4,
    },
  };
}

function buildInitialProgressMap(): Record<string, ArchetypeProgress> {
  const map: Record<string, ArchetypeProgress> = {};
  for (const a of ARCHETYPES) {
    map[a.id] = createInitialProgress(a.id);
  }
  return map;
}

export const useAserStore = create<AserState>()(
  persist(
    (set, get) => ({
      progressByArchetype: buildInitialProgressMap(),
      completedTools: {},
      mirrorHistory: [],
      rescueCheckpoint: null,
      studyCue: 'بعد المغرب — مهمة واحدة (20 دقيقة)',
      audioSpeed: 1.15,
      dailyPlan: null,
      paperCheckDoneDates: [],

      recordVariantAttempt: ({
        archetypeId,
        isGuidingModel,
        passed,
        earnedMarks,
        maxMarks,
        independent,
      }) => {
        const arch = ARCHETYPE_MAP[archetypeId];
        const prev = get().progressByArchetype[archetypeId] || createInitialProgress(archetypeId);
        const next: ArchetypeProgress = {
          ...prev,
          competency: { ...prev.competency },
        };

        if (isGuidingModel) {
          next.gmAttempts += 1;
          if (passed) next.gmCorrect += 1;
        } else {
          next.cloneAttempts += 1;
          if (passed) next.cloneCorrect += 1;
        }

        let triggerToolRescue = false;
        let triggerParkForTomorrow = false;

        if (passed) {
          next.consecutiveFailures = 0;
          next.parkedUntilISO = undefined;
          if (next.fadeLevel > 0) {
            next.fadeLevel = (next.fadeLevel - 1) as 3 | 2 | 1 | 0;
          }
          if (!isGuidingModel && independent) {
            next.independentClonePasses += 1;
            const nowISO = new Date().toISOString();
            if (prev.lastPassedAtISO) {
              const hoursDiff =
                (Date.now() - new Date(prev.lastPassedAtISO).getTime()) / (1000 * 60 * 60);
              if (hoursDiff >= 48) {
                next.delayedCheckPassed = true;
              }
            }
            next.lastPassedAtISO = nowISO;
          }
          next.competency.proceduralExecution = Math.min(1, next.competency.proceduralExecution + 0.25);
          next.competency.examArabicPhrasing = Math.min(1, next.competency.examArabicPhrasing + 0.2);

          // Memorization check: release hold after 2 independent unseen clone passes
          if (next.memorizationFlagged && next.independentClonePasses >= 2) {
            next.memorizationFlagged = false;
          }

          if (!next.memorizationFlagged && arch) {
            const creditCap = independent ? arch.maxMarks : Math.min(arch.maxMarks, arch.maxMarks * 0.75);
            const scaled = maxMarks > 0 ? (earnedMarks / maxMarks) * arch.maxMarks : earnedMarks;
            next.securedMarks = Math.min(
              creditCap,
              Math.max(next.securedMarks, Math.round(scaled * 2) / 2),
            );
          }

          // FIRe downward trickle-down credit to prerequisite tool
          if (!isGuidingModel && independent && arch?.prerequisiteToolId) {
            set((s) => ({
              completedTools: { ...s.completedTools, [arch.prerequisiteToolId]: true },
            }));
          }
        } else {
          next.consecutiveFailures += 1;
          if (next.consecutiveFailures === 2) {
            triggerToolRescue = true;
            next.fadeLevel = Math.min(3, next.fadeLevel + 1) as 3 | 2 | 1 | 0;
          } else if (next.consecutiveFailures >= 3) {
            triggerParkForTomorrow = true;
            const tomorrow = new Date(Date.now() + 18 * 60 * 60 * 1000).toISOString();
            next.parkedUntilISO = tomorrow;
          }
          if (detectMemorizationIllusion(next)) {
            next.memorizationFlagged = true;
          }
        }

        set((state) => ({
          progressByArchetype: {
            ...state.progressByArchetype,
            [archetypeId]: next,
          },
        }));

        return { triggerToolRescue, triggerParkForTomorrow };
      },

      completeToolUnlock: (toolId) => {
        set((state) => {
          const updated = { ...state.progressByArchetype };
          for (const a of ARCHETYPES) {
            if (a.prerequisiteToolId === toolId && updated[a.id]) {
              updated[a.id] = {
                ...updated[a.id],
                consecutiveFailures: 0,
                competency: {
                  ...updated[a.id].competency,
                  conceptualPrereq: Math.min(1, updated[a.id].competency.conceptualPrereq + 0.4),
                },
              };
            }
          }
          return {
            completedTools: { ...state.completedTools, [toolId]: true },
            progressByArchetype: updated,
          };
        });
      },

      setRescueCheckpoint: (cp) => set({ rescueCheckpoint: cp }),

      recordMirrorAttempt: (report) => {
        set((state) => ({
          mirrorHistory: [report, ...state.mirrorHistory].slice(0, 20),
        }));
      },

      setStudyCue: (cue) => set({ studyCue: cue }),
      setAudioSpeed: (speed) => set({ audioSpeed: speed }),
      setDailyPlan: (plan) => set({ dailyPlan: plan }),

      markPaperPracticeToday: () => {
        const today = new Date().toISOString().slice(0, 10);
        set((state) =>
          state.paperCheckDoneDates.includes(today)
            ? state
            : { paperCheckDoneDates: [today, ...state.paperCheckDoneDates].slice(0, 30) },
        );
      },

      getTotalSecuredMarks: () => {
        const prog = get().progressByArchetype;
        let total = 0;
        for (const a of ARCHETYPES) {
          total += Math.min(a.maxMarks, prog[a.id]?.securedMarks ?? 0);
        }
        return Math.round(total * 2) / 2;
      },
    }),
    {
      name: 'aser-arabic-prep3-v1',
    },
  ),
);
