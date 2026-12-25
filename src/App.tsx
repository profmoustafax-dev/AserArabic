import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { parseDrop } from './aser/contract';
import { GuidedMissionHost } from './aser/GuidedMissionHost';
import { AskTutorDrawer } from './components/AskTutorDrawer';
import { installMobileAudioUnlock } from './components/CairoAudioPlayer';
import { fetchOrBuildDailyPlan, MyPlanDrawer } from './components/MyPlanDrawer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { TopBar } from './components/TopBar';
import { CoachProvider } from './context/CoachContext';
import { ArchetypeMissionView } from './views/ArchetypeMissionView';
import { ArchiveLibraryView } from './views/ArchiveLibraryView';
import { CockpitView } from './views/CockpitView';
import { ScaffoldedMockView } from './views/ScaffoldedMockView';
import { SealedMirrorView } from './views/SealedMirrorView';
import { ToolUnlockView } from './views/ToolUnlockView';

export default function App() {
  useEffect(() => {
    installMobileAudioUnlock();
    if (!parseDrop(window.location.search)) {
      void fetchOrBuildDailyPlan();
    }
  }, []);

  if (parseDrop(window.location.search)) {
    return <GuidedMissionHost />;
  }

  return (
    <HashRouter>
      <CoachProvider>
        <div className="min-h-screen bg-[#0F172A] text-slate-100">
          <OfflineIndicator />
          <TopBar />
          <main className="max-w-6xl mx-auto px-3 sm:px-5 pt-5 pb-20 md:pb-10">
            <Routes>
              <Route path="/" element={<CockpitView />} />
              <Route path="/mission/:archetypeId" element={<ArchetypeMissionView />} />
              <Route path="/rescue/:toolId" element={<ToolUnlockView />} />
              <Route path="/archive" element={<ArchiveLibraryView />} />
              <Route path="/mock" element={<ScaffoldedMockView />} />
              <Route path="/mirror" element={<SealedMirrorView />} />
              <Route path="/mirror/:examId" element={<SealedMirrorView />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <AskTutorDrawer />
          <MyPlanDrawer />
        </div>
      </CoachProvider>
    </HashRouter>
  );
}
