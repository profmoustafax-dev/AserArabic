import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Wrench } from 'lucide-react';
import { useCoachContext } from '../context/CoachContext';
import { ARCHETYPES } from '../data/archetypes';
import { rankArchetypesByRoi } from '../engine/roi';
import { useAserStore } from '../store/useAserStore';
import type { ArabicBranch } from '../types/curriculum';

const BRANCH_TABS: Array<{ id: 'all' | ArabicBranch; label: string }> = [
  { id: 'all', label: 'All (18)' },
  { id: 'nahw', label: 'النحو (10m)' },
  { id: 'reading', label: 'القراءة (8m)' },
  { id: 'texts', label: 'النصوص (10m)' },
  { id: 'expression', label: 'التعبير (7m)' },
  { id: 'mechanics', label: 'الخط والإملاء (5m)' },
];

export const ArchiveLibraryView: React.FC = () => {
  const { setScreenCtx } = useCoachContext();
  const progressByArchetype = useAserStore((s) => s.progressByArchetype);
  const [branchFilter, setBranchFilter] = useState<'all' | ArabicBranch>('all');

  useEffect(() => {
    setScreenCtx({
      currentScreen: 'Blueprint Archive (Models 1–12)',
      visibleControls: ['Branch Filters', 'Start Mission', 'Tool Unlock'],
      isSealedExam: false,
    });
  }, [setScreenCtx]);

  const ranked = useMemo(
    () => rankArchetypesByRoi(ARCHETYPES, progressByArchetype),
    [progressByArchetype],
  );

  const visible = useMemo(
    () =>
      branchFilter === 'all'
        ? ranked
        : ranked.filter((item) => item.archetype.branch === branchFilter),
    [ranked, branchFilter],
  );

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <p className="text-xs text-slate-400">
          Synthesized strictly from Guiding Models 1–12 · Models 13–15 remain sealed in Mirror Exam
        </p>
        <h1 className="text-2xl font-bold text-slate-100">Full 40-Mark Arabic Blueprint</h1>
      </div>

      {/* Interactive Branch Filter Segmented Controls */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-slate-900 border border-slate-800">
        {BRANCH_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setBranchFilter(tab.id)}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              branchFilter === tab.id
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visible.map(({ archetype, securedMarks, roiScore, memorizationFlagged }) => (
          <article
            key={archetype.id}
            className="rounded-xl bg-[#1E293B] border border-slate-700/80 p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="font-mono-num">
                  {archetype.code} · {archetype.authority} · {archetype.sourceModels}
                </span>
                <span className="font-mono-num font-semibold text-sky-300">
                  {securedMarks}/{archetype.maxMarks} m · ROI {roiScore}
                </span>
              </div>

              <div className="text-right space-y-1" dir="rtl">
                <h2 className="font-ar text-base font-bold text-slate-100">{archetype.titleAr}</h2>
                <p className="text-xs text-slate-400 font-sans" dir="ltr">
                  {archetype.titleEn}
                </p>
              </div>

              {memorizationFlagged && (
                <p className="text-xs text-amber-300">
                  Transfer Hold — complete 2 unseen clones independently.
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
              <Link
                to={`/mission/${archetype.id}`}
                className="flex-1 min-h-[44px] px-3.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>Open Mission</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                to={`/rescue/${archetype.prerequisiteToolId}`}
                className="min-h-[44px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Wrench className="w-3.5 h-3.5 text-amber-400" />
                <span>{archetype.prerequisiteToolId}</span>
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
