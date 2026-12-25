import React, { useMemo } from 'react';
import { ARCHETYPES } from '../data/archetypes';
import { ArabicWhiteboard } from '../components/ArabicWhiteboard';
import { CairoAudioPlayer } from '../components/CairoAudioPlayer';
import { parseDrop } from './contract';
import {
  GuidedMissionWizard,
  type WizardExamQuestion,
  type WizardLessonBundle,
  type WizardPracticeQuestion,
} from './GuidedMissionWizard';
import type { ArabicArchetype, ArchetypeVariant } from '../types/curriculum';

function variantToPractice(v: ArchetypeVariant, arch: ArabicArchetype): WizardPracticeQuestion {
  const c = v.challenge;
  if (c.type === 'irab_stepper') {
    const idx = Math.max(0, c.functionOptions.indexOf(c.correctFunction));
    return {
      id: v.id,
      context: c.sentenceAr,
      prompt: `ما الإعراب الصحيح لكلمة «${c.targetWordAr}»؟`,
      options: c.functionOptions,
      correctIndex: idx,
      hint: c.hintAr,
      whyRight: v.correctFeedbackAr,
      whyWrong: `${v.trapFeedbackAr} — الإجابة الصحيحة: ${c.correctFunction} (${c.correctCase} ${c.correctSign}).`,
      dir: 'rtl',
    };
  }
  if (c.type === 'reading_poetry') {
    return {
      id: v.id,
      context: `${c.excerptTitleAr}\n${c.excerptLinesAr.join(' / ')}`,
      prompt: c.mcqPromptAr,
      options: c.mcqOptions,
      correctIndex: c.correctMcqIndex,
      hint: c.hintAr,
      whyRight: v.correctFeedbackAr,
      whyWrong: `${v.trapFeedbackAr} — الإجابة الصحيحة: ${c.mcqOptions[c.correctMcqIndex]}.`,
      dir: 'rtl',
    };
  }
  if (c.type === 'extract_passage' && c.secondaryOptions && c.secondaryOptions.length >= 2 && c.correctSecondary) {
    const idx = Math.max(0, c.secondaryOptions.indexOf(c.correctSecondary));
    return {
      id: v.id,
      context: c.passageAr,
      prompt: c.secondaryQuestionAr ?? c.promptAr,
      options: c.secondaryOptions,
      correctIndex: idx,
      hint: c.hintAr,
      whyRight: v.correctFeedbackAr,
      whyWrong: `${v.trapFeedbackAr} — الإجابة الصحيحة: ${c.correctSecondary}.`,
      dir: 'rtl',
    };
  }
  // Universal high-value whyWorks concept question present on every variant
  return {
    id: `${v.id}-why`,
    context: c.type === 'correct_transform' ? c.originalSentenceAr : arch.whiteboard.sentenceHighlightAr,
    prompt: v.whyWorksQuestionAr,
    options: v.whyWorksOptionsAr,
    correctIndex: v.whyWorksCorrectIdx,
    hint: c.hintAr,
    whyRight: v.correctFeedbackAr,
    whyWrong: `${v.trapFeedbackAr} — الإجابة الصحيحة: ${v.whyWorksOptionsAr[v.whyWorksCorrectIdx]}.`,
    dir: 'rtl',
  };
}

function variantToExam(v: ArchetypeVariant, arch: ArabicArchetype, useWhy: boolean): WizardExamQuestion {
  if (useWhy) {
    return {
      id: `${v.id}-ex-why`,
      context: arch.titleAr,
      prompt: v.whyWorksQuestionAr,
      options: v.whyWorksOptionsAr,
      correctIndex: v.whyWorksCorrectIdx,
      explanation: v.correctFeedbackAr,
      dir: 'rtl',
    };
  }
  const p = variantToPractice(v, arch);
  return {
    id: `${v.id}-ex`,
    context: p.context,
    prompt: p.prompt,
    options: p.options,
    correctIndex: p.correctIndex,
    explanation: p.whyRight,
    dir: 'rtl',
  };
}

export const GuidedMissionHost: React.FC = () => {
  const params = useMemo(() => parseDrop(window.location.search), []);

  const lesson = useMemo<WizardLessonBundle | null>(() => {
    if (!params) return null;
    const arch = ARCHETYPES.find((a) => a.id === params.archetypeId) ?? ARCHETYPES[0];
    const p1 = variantToPractice(arch.variants[0], arch);
    const p2 = arch.variants[1]
      ? variantToPractice(arch.variants[1], arch)
      : {
          id: `${arch.id}-p2`,
          context: arch.whiteboard.sentenceHighlightAr,
          prompt: arch.variants[0].whyWorksQuestionAr,
          options: arch.variants[0].whyWorksOptionsAr,
          correctIndex: arch.variants[0].whyWorksCorrectIdx,
          hint: arch.whiteboard.ruleSummaryAr,
          whyRight: arch.variants[0].correctFeedbackAr,
          whyWrong: arch.variants[0].trapFeedbackAr,
          dir: 'rtl' as const,
        };

    // Build 5 unique exam-style questions from this lesson + same branch
    const examPool: WizardExamQuestion[] = [];
    for (const v of arch.variants) {
      examPool.push(variantToExam(v, arch, true));
    }
    const peers = ARCHETYPES.filter((a) => a.id !== arch.id && a.branch === arch.branch).concat(
      ARCHETYPES.filter((a) => a.id !== arch.id && a.branch !== arch.branch),
    );
    for (const peer of peers) {
      if (examPool.length >= 5) break;
      if (peer.variants[0]) examPool.push(variantToExam(peer.variants[0], peer, false));
    }

    return {
      subjectId: 'arabic',
      subjectLabelEn: 'Arabic',
      archetypeId: arch.id,
      title: arch.titleAr,
      titleDir: 'rtl',
      keyRule: arch.whiteboard.ruleSummaryAr,
      keyRuleDir: 'rtl',
      whiteboard: <ArabicWhiteboard spec={arch.whiteboard} />,
      audioPlayer: (
        <CairoAudioPlayer
          id={arch.id}
          titleEn="Listen to Cairo Explanation"
          staticRelPath={arch.audioFileRelPath}
          scriptAr={arch.audioScriptAr}
        />
      ),
      practice2: [p1, p2],
      exam5: examPool.slice(0, 5),
    };
  }, [params]);

  if (!params || !lesson) return null;
  return <GuidedMissionWizard params={params} lesson={lesson} />;
};
