import React, { createContext, useContext, useState } from 'react';

export interface ActiveScreenContext {
  currentScreen: string;
  currentArchetypeId?: string;
  currentArchetypeTitleAr?: string;
  currentAudioScript?: string;
  visibleControls: string[];
  isSealedExam: boolean;
}

interface CoachContextValue {
  screenCtx: ActiveScreenContext;
  setScreenCtx: (ctx: ActiveScreenContext) => void;
  askTutorOpen: boolean;
  setAskTutorOpen: (open: boolean) => void;
  myPlanOpen: boolean;
  setMyPlanOpen: (open: boolean) => void;
}

const DEFAULT_CTX: ActiveScreenContext = {
  currentScreen: 'Exam Cockpit',
  visibleControls: ['Mark-Rescue Tracker', 'Start Mission', 'Scaffolded Mock', 'Mirror Exam', 'Archive'],
  isSealedExam: false,
};

const CoachContext = createContext<CoachContextValue | null>(null);

export const CoachProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [screenCtx, setScreenCtx] = useState<ActiveScreenContext>(DEFAULT_CTX);
  const [askTutorOpen, setAskTutorOpen] = useState(false);
  const [myPlanOpen, setMyPlanOpen] = useState(false);

  return (
    <CoachContext.Provider
      value={{
        screenCtx,
        setScreenCtx,
        askTutorOpen,
        setAskTutorOpen,
        myPlanOpen,
        setMyPlanOpen,
      }}
    >
      {children}
    </CoachContext.Provider>
  );
};

export function useCoachContext(): CoachContextValue {
  const ctx = useContext(CoachContext);
  if (!ctx) {
    throw new Error('useCoachContext must be used inside CoachProvider');
  }
  return ctx;
}
