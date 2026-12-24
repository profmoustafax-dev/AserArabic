import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, CalendarCheck2, Compass, FileCheck2, MessageSquareText, ShieldCheck } from 'lucide-react';
import { useCoachContext } from '../context/CoachContext';

const NAV_ITEMS = [
  { to: '/', label: 'Cockpit', icon: Compass },
  { to: '/mock', label: 'Mock', icon: FileCheck2 },
  { to: '/mirror', label: 'Mirror Exam', icon: ShieldCheck },
  { to: '/archive', label: 'Archive', icon: BookOpen },
] as const;

export const TopBar: React.FC = () => {
  const location = useLocation();
  const { setAskTutorOpen, setMyPlanOpen, screenCtx } = useCoachContext();

  useEffect(() => {
    setAskTutorOpen(false);
    setMyPlanOpen(false);
  }, [location.pathname, setAskTutorOpen, setMyPlanOpen]);

  const isActive = (to: string) => {
    if (to === '/') return location.pathname === '/';
    return location.pathname.startsWith(to);
  };

  return (
    <>
      <header className="sticky top-0 z-30 h-14 bg-[#0F172A]/95 backdrop-blur-md border-b border-slate-800">
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-5 flex items-center justify-between gap-3 sm:gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <Link
            to="/"
            className="text-base sm:text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            Aser Arabic
          </Link>

          {/* Zone 2: Clean single-line text nav links (Desktop) */}
          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium"
            aria-label="Primary navigation"
          >
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  isActive(item.to)
                    ? 'text-sky-300 border-sky-400'
                    : 'text-slate-400 border-transparent hover:text-slate-100'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Zone 3: Permanently Pinned Dual AI Assistants (Ask Tutor + My Plan) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMyPlanOpen(true)}
              className="min-h-[40px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="Open My Plan"
            >
              <CalendarCheck2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>My Plan</span>
            </button>

            <button
              type="button"
              onClick={() => setAskTutorOpen(true)}
              className="min-h-[40px] px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={screenCtx.isSealedExam ? 'Ask Tutor (UI Help Only)' : 'Open Ask Tutor'}
            >
              <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
              <span>Ask Tutor</span>
            </button>
          </div>
        </div>
      </header>

      {/* Compact Mobile Bottom Navigation Bar (54px height -> combined with 56px header = 110px <= 15% of 844px) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-[#0F172A]/95 backdrop-blur-md border-t border-slate-800 grid grid-cols-4"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active ? 'text-sky-300' : 'text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="whitespace-nowrap">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
};
