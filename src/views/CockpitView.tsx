import React, { useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, FileCheck2, ShieldCheck, Wrench } from 'lucide-react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { OfflineAudioCard } from '../components/OfflineAudioCard';
import { useCoachContext } from '../context/CoachContext';
import { ARCHETYPES } from '../data/archetypes';
import { rankArchetypesByRoi } from '../engine/roi';
import { getDaysToExam, SUBJECT_CONFIG } from '../lib/apiConfig';
import { useAserStore } from '../store/useAserStore';
import type { ArabicBranch } from '../types/curriculum';

const BRANCH_META: Array<{ key: ArabicBranch; labelAr: string; labelEn: string; max: number }> = [
  { key: 'nahw', labelAr: 'النحو', labelEn: 'Grammar', max: 10 },
  { key: 'texts', labelAr: 'النصوص الأدبية', labelEn: 'Literary Texts', max: 10 },
  { key: 'reading', labelAr: 'القراءة والقصة', labelEn: 'Reading & Novel', max: 8 },
  { key: 'expression', labelAr: 'التعبير', labelEn: 'Composition', max: 7 },
  { key: 'mechanics', labelAr: 'الخط والإملاء', labelEn: 'Calligraphy & Spelling', max: 5 },
];

const STUDY_CUES = [
  'بعد المغرب — مهمة واحدة (20 دقيقة)',
  'بعد العشاء — مهمة نحو + سؤال مقالي',
  'بعد العصر — 25 دقيقة قبل المراجعة',
];

export const CockpitView: React.FC = () => {
  const navigate = useNavigate();
  const { setScreenCtx } = useCoachContext();
  const progressByArchetype = useAserStore((s) => s.progressByArchetype);
  const mirrorHistory = useAserStore((s) => s.mirrorHistory);
  const studyCue = useAserStore((s) => s.studyCue);
  const setStudyCue = useAserStore((s) => s.setStudyCue);
  const paperCheckDoneDates = useAserStore((s) => s.paperCheckDoneDates);
  const markPaperPracticeToday = useAserStore((s) => s.markPaperPracticeToday);

  useEffect(() => {
    setScreenCtx({
      currentScreen: 'Exam Cockpit',
      visibleControls: [
        'Mark-Rescue Tracker',
        'Top 2 Tactical Missions',
        'Scaffolded Mock',
        'Sealed Mirror Exam',
        'Archive',
        'My Plan',
        'Ask Tutor',
      ],
      isSealedExam: false,
    });
  }, [setScreenCtx]);

  const ranked = useMemo(
    () => rankArchetypesByRoi(ARCHETYPES, progressByArchetype),
    [progressByArchetype],
  );

  // Strict Anti-Overload Lock: at most 2 high-ROI tactical missions on Home Cockpit
  const topTwoMissions = useMemo(() => {
    const recoverable = ranked.filter((r) => r.recoverableMarks > 0 && !r.parked);
    return (recoverable.length >= 2 ? recoverable : ranked).slice(0, 2);
  }, [ranked]);

  const branchTotals = useMemo(() => {
    const totals: Record<ArabicBranch, number> = {
      nahw: 0,
      reading: 0,
      texts: 0,
      expression: 0,
      mechanics: 0,
    };
    for (const a of ARCHETYPES) {
      const sec = Math.min(a.maxMarks, progressByArchetype[a.id]?.securedMarks ?? 0);
      totals[a.branch] = Math.round((totals[a.branch] + sec) * 2) / 2;
    }
    return totals;
  }, [progressByArchetype]);

  const totalSecured = useMemo(
    () => Math.round(Object.values(branchTotals).reduce((s, v) => s + v, 0) * 2) / 2,
    [branchTotals],
  );

  const pct = Math.round((totalSecured / SUBJECT_CONFIG.totalMarks) * 100);
  const daysLeft = getDaysToExam();
  const todayKey = new Date().toISOString().slice(0, 10);
  const paperDoneToday = paperCheckDoneDates.includes(todayKey);
  const latestMirror = mirrorHistory[0] || null;

  return (
    <div className="space-y-8">
      {/* Primary Hero: Mark-Rescue Tracker */}
      <section className="rounded-2xl bg-[#1E293B] border border-slate-700/80 p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-400">
              Egypt Prep 3 Certificate · Term 1 · Sat, 16 Jan 2027 · {daysLeft} days left · 150 min
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100 [text-wrap:balance]">
              Arabic Mark-Rescue Cockpit
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Written mastery across Grammar, Literary Texts, Reading, Composition, and Mechanics.
              Verified on unseen exam clones before marks lock.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <PWAInstallButton />
            <div className="text-left sm:text-right">
              <div className="font-mono-num text-3xl sm:text-4xl font-bold text-emerald-400">
                {totalSecured} <span className="text-lg text-slate-400">/ {SUBJECT_CONFIG.totalMarks}</span>
              </div>
              <p className="text-xs text-slate-400 tabular-nums">
                {pct}% Certificate Marks Secured
              </p>
            </div>
          </div>
        </div>

        {/* Clean overall progress bar */}
        <div className="h-2.5 w-full rounded-full bg-slate-900 overflow-hidden border border-slate-800">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${Math.min(100, pct)}%` }}
          />
        </div>

        {/* 5 Official Branches Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
          {BRANCH_META.map((b) => {
            const val = branchTotals[b.key];
            const bPct = Math.round((val / b.max) * 100);
            return (
              <div
                key={b.key}
                className="rounded-xl bg-slate-900/75 border border-slate-800 p-3.5 space-y-2"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span dir="rtl" className="font-ar text-xs sm:text-sm font-bold text-slate-100 leading-tight">
                    {b.labelAr}
                  </span>
                  <span className="font-mono-num text-xs font-semibold text-sky-300 shrink-0">
                    {val}/{b.max}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 truncate">{b.labelEn}</p>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-sky-400"
                    style={{ width: `${Math.min(100, bPct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Top 2 High-ROI Tactical Missions (Anti-Overload Lock: Strictly Max 2) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-100">
              Today&apos;s Top 2 High-ROI Missions
            </h2>
            <p className="text-xs text-slate-400">
              Pick one 15–25 minute mission ranked by Marks Recoverable / Hour · Full 18-archetype
              blueprint lives in Archive
            </p>
          </div>
          <Link
            to="/archive"
            className="text-xs font-semibold text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>Browse All 18 Archetypes</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          {topTwoMissions.map((item, idx) => (
            <article
              key={item.archetype.id}
              className="rounded-2xl bg-[#1E293B] border border-slate-700/80 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span className="font-mono-num">
                    Priority {idx + 1} · {item.archetype.code} · {item.archetype.authority}
                  </span>
                  <span className="font-mono-num font-semibold text-emerald-400">
                    +{item.recoverableMarks} m · ROI {item.roiScore}/hr
                  </span>
                </div>

                <div className="text-right space-y-1" dir="rtl">
                  <h3 className="font-ar text-lg font-bold text-slate-100">
                    {item.archetype.titleAr}
                  </h3>
                  <p className="text-xs text-slate-400 font-sans text-right" dir="ltr">
                    {item.archetype.titleEn} · {item.archetype.sourceModels} · ~
                    {Math.round(item.archetype.estHoursToMastery * 60)} min
                  </p>
                </div>

                {item.memorizationFlagged && (
                  <p className="text-xs text-amber-300">
                    Transfer Hold active — pass 2 unseen clones independently to lock marks.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => navigate(`/mission/${item.archetype.id}`)}
                  className="flex-1 min-h-[48px] px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Start Mission</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/rescue/${item.archetype.prerequisiteToolId}`)}
                  className="min-h-[48px] px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5 text-amber-400" />
                  <span>90s Tool Unlock</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Exam Readiness & Daily Habit Row */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl bg-[#1E293B] border border-slate-700/80 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <FileCheck2 className="w-4 h-4 text-sky-400" />
              <span>Layer 3 · Scaffolded Mock</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              6 representative multi-step items across all 5 branches with priced −0.5m checkpoint
              unlocks and Cairo feedback.
            </p>
          </div>
          <Link
            to="/mock"
            className="min-h-[44px] px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-100 inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>Open Scaffolded Mock</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="rounded-xl bg-[#1E293B] border border-slate-700/80 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Layer 4 · Sealed Mirror (13–15)</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              {latestMirror
                ? `Last Mirror: ${latestMirror.earnedMarks} / ${latestMirror.totalMarks} (${latestMirror.percent}%) — verify unseen transfer.`
                : 'Held-out Models 13, 14, and 15 (40 marks · 150 min). Zero hints, zero audio, full ROI debrief.'}
            </p>
          </div>
          <Link
            to="/mirror"
            className="min-h-[44px] px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-100 inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>Enter Mirror Lobby</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="rounded-xl bg-[#1E293B] border border-slate-700/80 p-5 flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <BookOpen className="w-4 h-4 text-amber-400" />
              <span>Paper Drill & Daily Cue</span>
            </div>
            <p className="text-xs text-slate-400">
              Write 1 full Arabic answer on real paper daily to stay booklet-ready.
            </p>
          </div>

          <div className="space-y-2">
            <select
              aria-label="Daily study cue"
              dir="rtl"
              value={studyCue}
              onChange={(e) => setStudyCue(e.target.value)}
              className="w-full min-h-[40px] rounded-lg bg-slate-900 border border-slate-700 px-3 font-ar text-xs text-slate-200 focus:border-sky-400 focus:outline-none"
            >
              {STUDY_CUES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={markPaperPracticeToday}
              disabled={paperDoneToday}
              className={`w-full min-h-[40px] px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                paperDoneToday
                  ? 'bg-emerald-950/50 border border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{paperDoneToday ? 'Paper Drill Logged Today' : 'Log Today’s Paper Drill'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Permanent IndexedDB Offline Audio Download for iPhone / PWA */}
      <OfflineAudioCard />
    </div>
  );
};
