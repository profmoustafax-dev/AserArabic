import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Loader2, RefreshCw, X } from 'lucide-react';
import { useCoachContext } from '../context/CoachContext';
import { ARCHETYPES } from '../data/archetypes';
import { rankArchetypesByRoi } from '../engine/roi';
import { apiUrl, getDaysToExam } from '../lib/apiConfig';
import { useAserStore, type DailyStudyPlan } from '../store/useAserStore';

export function buildDeterministicOfflinePlan(): DailyStudyPlan {
  const state = useAserStore.getState();
  const ranked = rankArchetypesByRoi(ARCHETYPES, state.progressByArchetype);
  const top3 = ranked.filter((r) => r.recoverableMarks > 0).slice(0, 3);
  const chosen = top3.length > 0 ? top3 : ranked.slice(0, 3);
  const days = getDaysToExam();
  const secured = state.getTotalSecuredMarks();

  return {
    generatedAtISO: new Date().toISOString(),
    headlineAr: `خطة اليوم (${days} يوم على الامتحان · ${secured}/40 مضمون)`,
    strategyAr:
      'بدأنا بأعلى 3 أنماط في عائد الدرجات للساعة (ROI) في النحو والنصوص والإملاء عشان نرفع درجتك المضمونة بأسرع وقت قبل الامتحان المقفول.',
    missions: chosen.map((item) => ({
      archetypeId: item.archetype.id,
      titleAr: `${item.archetype.branchAr}: ${item.archetype.titleAr}`,
      reasonAr: `تقدر تضمن هنا +${item.recoverableMarks} درجة في حوالي ${Math.round(item.archetype.estHoursToMastery * 60)} دقيقة (ROI: ${item.roiScore} درجة/ساعة).`,
      estMinutes: Math.max(15, Math.round(item.archetype.estHoursToMastery * 60)),
      targetMarks: item.recoverableMarks || item.archetype.maxMarks,
    })),
    source: 'offline-roi',
  };
}

export async function fetchOrBuildDailyPlan(forceRefresh = false): Promise<DailyStudyPlan> {
  const store = useAserStore.getState();
  if (!forceRefresh && store.dailyPlan) {
    const ageHours =
      (Date.now() - new Date(store.dailyPlan.generatedAtISO).getTime()) / (1000 * 60 * 60);
    if (ageHours < 6) {
      return store.dailyPlan;
    }
  }

  const ranked = rankArchetypesByRoi(ARCHETYPES, store.progressByArchetype);
  const daysRemaining = getDaysToExam();
  const securedMarks = store.getTotalSecuredMarks();

  try {
    const mappedArchetypes = ranked.map((r) => ({
      id: r.archetype.id,
      title: `${r.archetype.branchAr}: ${r.archetype.titleAr}`,
      titleAr: r.archetype.titleAr,
      branchAr: r.archetype.branchAr,
      maxMarks: r.archetype.maxMarks,
      securedMarks: r.securedMarks,
      roiScore: r.roiScore,
      attempts:
        (store.progressByArchetype[r.archetype.id]?.gmAttempts ?? 0) +
        (store.progressByArchetype[r.archetype.id]?.cloneAttempts ?? 0),
      flagged: r.memorizationFlagged,
    }));
    const weakArchetypes = mappedArchetypes.filter((a) => a.attempts > 0 && a.securedMarks < a.maxMarks).slice(0, 8);
    const unstudiedArchetypes = mappedArchetypes.filter((a) => a.attempts === 0).slice(0, 10);

    const resp = await fetch(apiUrl('/api/coach'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestKind: 'daily_plan',
        mode: 'daily_plan',
        subjectId: 'arabic-prep3',
        studentAlias: 'Aser',
        daysLeft: daysRemaining,
        daysRemaining,
        securedMarks,
        totalMarks: 40,
        weakArchetypes,
        unstudiedArchetypes,
        archetypes: mappedArchetypes,
      }),
    });

    if (resp.ok) {
      const data = (await resp.json()) as {
        headlineAr?: string;
        strategyAr?: string;
        summaryAr?: string;
        missions?: Array<Record<string, unknown>>;
        plan?: { greeting?: string; mentorNote?: string; summaryAr?: string; missions?: Array<Record<string, unknown>> };
      };
      const rawMissions = Array.isArray(data.missions) && data.missions.length > 0
        ? data.missions
        : Array.isArray(data.plan?.missions)
          ? data.plan!.missions!
          : [];
      const resolvedHeadline = (data.headlineAr || data.plan?.greeting || '').trim();
      if (resolvedHeadline && rawMissions.length > 0) {
        const normalizedMissions: DailyStudyPlan['missions'] = rawMissions.slice(0, 3).map((m) => {
          const aid = String(m.archetypeId || m.id || 'A01');
          const found = ARCHETYPES.find((a) => a.id === aid);
          const mins = Number(m.estMinutes ?? m.durationMin ?? m.estimatedMinutes ?? 15);
          const marks = Number(m.targetMarks ?? m.marksGain ?? m.expectedMarks ?? found?.maxMarks ?? 3);
          return {
            archetypeId: aid,
            titleAr: String(m.titleAr || m.title || m.titleEn || (found ? `${found.branchAr}: ${found.titleAr}` : aid)),
            reasonAr: String(m.reasonAr || m.reason || 'أولوية عالية في عائد الدرجات للساعة.'),
            estMinutes: Number.isFinite(mins) ? mins : 15,
            targetMarks: Number.isFinite(marks) ? marks : 3,
          };
        });
        const plan: DailyStudyPlan = {
          generatedAtISO: new Date().toISOString(),
          headlineAr: resolvedHeadline,
          strategyAr: (data.strategyAr || data.summaryAr || data.plan?.summaryAr || data.plan?.mentorNote || '').trim(),
          missions: normalizedMissions,
          source: 'gemini-helium',
        };
        store.setDailyPlan(plan);
        return plan;
      }
    }
  } catch {
    // Fallback to deterministic ROI plan below
  }

  const offlinePlan = buildDeterministicOfflinePlan();
  store.setDailyPlan(offlinePlan);
  return offlinePlan;
}

export const MyPlanDrawer: React.FC = () => {
  const navigate = useNavigate();
  const { myPlanOpen, setMyPlanOpen } = useCoachContext();
  const dailyPlan = useAserStore((s) => s.dailyPlan);
  const [refreshing, setRefreshing] = useState(false);

  if (!myPlanOpen) return null;

  const activePlan = dailyPlan || buildDeterministicOfflinePlan();

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchOrBuildDailyPlan(true);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="My Study Plan"
    >
      <div className="w-full max-w-md bg-[#0F172A] border-l border-slate-800 h-full flex flex-col">
        <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-100">My Plan</h2>
            <p className="text-xs text-slate-400">
              {activePlan.source === 'gemini-helium'
                ? 'Adaptive AI Plan · ROI-Prioritized'
                : 'ROI-Prioritized Plan · Local Engine'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              className="min-h-[40px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-sky-300 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {refreshing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Refresh Plan</span>
            </button>
            <button
              type="button"
              onClick={() => setMyPlanOpen(false)}
              className="min-h-[40px] min-w-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 inline-flex items-center justify-center text-slate-200 cursor-pointer"
              aria-label="Close My Plan"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="rounded-xl bg-[#1E293B] border border-slate-700 p-4 text-right space-y-1.5" dir="rtl">
            <h3 className="font-ar text-base font-bold text-slate-100">{activePlan.headlineAr}</h3>
            <p className="font-ar text-sm text-slate-300 leading-relaxed">{activePlan.strategyAr}</p>
          </div>

          <div className="space-y-3">
            {activePlan.missions.map((m, idx) => (
              <div
                key={`${m.archetypeId}-${idx}`}
                className="rounded-xl bg-[#1E293B] border border-slate-700/80 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span className="font-mono-num">
                    Mission {idx + 1} · {m.archetypeId} · ~{m.estMinutes} min
                  </span>
                  <span className="font-mono-num font-semibold text-emerald-400">
                    +{m.targetMarks} m
                  </span>
                </div>
                <div className="text-right space-y-1" dir="rtl">
                  <h4 className="font-ar text-sm font-bold text-slate-100">{m.titleAr}</h4>
                  <p className="font-ar text-xs text-slate-300 leading-relaxed">{m.reasonAr}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMyPlanOpen(false);
                    navigate(`/mission/${m.archetypeId}`);
                  }}
                  className="w-full min-h-[44px] rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Start Mission</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
