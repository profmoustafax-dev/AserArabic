import React, { useMemo } from 'react';
import { ARCHETYPES } from '../data/archetypes';
import { ArabicWhiteboard } from '../components/ArabicWhiteboard';
import { CairoAudioPlayer } from '../components/CairoAudioPlayer';
import {
  gradeCorrectTransform,
  gradeExpressionRubric,
  gradeExtractPassage,
  gradeIrabStepper,
  gradeReadingPoetry,
} from '../engine/grading';
import { parseDrop } from './contract';
import {
  GuidedMissionWizard,
  pickDiverseQuestions,
  shuffleArray,
  shuffleMcqOptions,
  type WizardAnswer,
  type WizardLessonBundle,
  type WizardQuestion,
} from './GuidedMissionWizard';
import type { ArabicArchetype, ArchetypeVariant } from '../types/curriculum';

function variantChallengeToQuestion(
  v: ArchetypeVariant,
  arch: ArabicArchetype,
  suffix: string,
): WizardQuestion {
  const c = v.challenge;
  const baseId = `${v.id}-ch`;

  if (c.type === 'irab_stepper') {
    const fnOpts = shuffleArray(c.functionOptions);
    const caseOpts = shuffleArray(c.caseOptions);
    const signOpts = shuffleArray(c.signOptions);
    const modelStr = `${c.correctFunction} ${c.correctCase} ${c.correctSign}`;

    return {
      id: `${baseId}-${suffix}`,
      baseId,
      formatBadge: 'Irab 3-Step',
      kind: 'multi_step',
      dir: 'rtl',
      context: c.sentenceAr,
      prompt: c.promptAr,
      hint: c.hintAr,
      steps: [
        { id: 'fn', label: 'الوظيفة النحوية', options: fnOpts, dir: 'rtl' },
        { id: 'case', label: 'الحالة الإعرابية', options: caseOpts, dir: 'rtl' },
        { id: 'sign', label: 'علامة الإعراب', options: signOpts, dir: 'rtl' },
      ],
      grade: (ans: WizardAnswer) => {
        const fn = ans.multiStep?.fn ?? '';
        const grammaticalCase = ans.multiStep?.case ?? '';
        const sign = ans.multiStep?.sign ?? '';
        const res = gradeIrabStepper(
          c,
          { fn, grammaticalCase, sign },
          arch.maxMarks,
          v.correctFeedbackAr,
          v.trapFeedbackAr,
        );
        return {
          isCorrect: res.passed,
          userAnswerDisplay: `${fn || '—'} · ${grammaticalCase || '—'} · ${sign || '—'}`,
          modelAnswerDisplay: res.modelAnswerAr ?? modelStr,
          whyRight: res.feedbackAr,
          whyWrong: res.feedbackAr,
          explanation: res.feedbackAr,
        };
      },
    };
  }

  if (c.type === 'correct_transform') {
    return {
      id: `${baseId}-${suffix}`,
      baseId,
      formatBadge: 'Correct / Transform',
      kind: 'text',
      dir: 'rtl',
      inputDir: 'rtl',
      context: `الجملة الأصلية:\n${c.originalSentenceAr}`,
      prompt: c.promptAr,
      placeholder: c.placeholderAr || 'اكتب الجملة المصوَّبة هنا...',
      hint: c.hintAr,
      grade: (ans: WizardAnswer) => {
        const raw = (ans.text ?? '').trim();
        const res = gradeCorrectTransform(
          c,
          raw,
          arch.maxMarks,
          v.correctFeedbackAr,
          v.trapFeedbackAr,
        );
        return {
          isCorrect: res.passed,
          userAnswerDisplay: raw || '—',
          modelAnswerDisplay: c.modelAnswerAr,
          whyRight: res.feedbackAr,
          whyWrong: res.feedbackAr,
          explanation: res.feedbackAr,
        };
      },
    };
  }

  if (c.type === 'extract_passage') {
    const hasSecondary = Boolean(
      c.secondaryQuestionAr && c.secondaryOptions && c.secondaryOptions.length >= 2 && c.correctSecondary,
    );
    if (hasSecondary) {
      const secOpts = shuffleArray(c.secondaryOptions!);
      return {
        id: `${baseId}-${suffix}`,
        baseId,
        formatBadge: 'Extract Passage',
        kind: 'combo_choice_text',
        dir: 'rtl',
        context: c.passageAr,
        prompt: c.promptAr,
        choiceLabel: c.secondaryQuestionAr,
        choiceOptions: secOpts,
        choiceDir: 'rtl',
        textLabel: 'اكتب الكلمة المستخرجة من الفقرة:',
        textPlaceholder: 'اكتب الكلمة من الفقرة...',
        textMultiline: false,
        textDir: 'rtl',
        hint: c.hintAr,
        grade: (ans: WizardAnswer) => {
          const raw = (ans.text ?? '').trim();
          const sec = ans.choiceValue ?? '';
          const res = gradeExtractPassage(
            c,
            { selectedToken: raw, secondaryAnswer: sec },
            arch.maxMarks,
            v.correctFeedbackAr,
            v.trapFeedbackAr,
          );
          return {
            isCorrect: res.passed,
            userAnswerDisplay: `${raw || '—'} (${sec || '—'})`,
            modelAnswerDisplay: res.modelAnswerAr ?? `${c.correctTokens[0]} — (${c.correctSecondary})`,
            whyRight: res.feedbackAr,
            whyWrong: res.feedbackAr,
            explanation: res.feedbackAr,
          };
        },
      };
    }

    return {
      id: `${baseId}-${suffix}`,
      baseId,
      formatBadge: 'Extract Passage',
      kind: 'text',
      dir: 'rtl',
      inputDir: 'rtl',
      context: c.passageAr,
      prompt: c.promptAr,
      placeholder: 'اكتب الكلمة المستخرجة من الفقرة...',
      hint: c.hintAr,
      grade: (ans: WizardAnswer) => {
        const raw = (ans.text ?? '').trim();
        const res = gradeExtractPassage(
          c,
          { selectedToken: raw },
          arch.maxMarks,
          v.correctFeedbackAr,
          v.trapFeedbackAr,
        );
        return {
          isCorrect: res.passed,
          userAnswerDisplay: raw || '—',
          modelAnswerDisplay: res.modelAnswerAr ?? c.correctTokens[0],
          whyRight: res.feedbackAr,
          whyWrong: res.feedbackAr,
          explanation: res.feedbackAr,
        };
      },
    };
  }

  if (c.type === 'reading_poetry') {
    const shuffledChoices = shuffleArray(c.mcqOptions);
    const correctMcqText = c.mcqOptions[c.correctMcqIndex];
    return {
      id: `${baseId}-${suffix}`,
      baseId,
      formatBadge: 'Reading & Poetry',
      kind: 'combo_choice_text',
      dir: 'rtl',
      context: `${c.excerptTitleAr}\n${c.excerptLinesAr.join('\n')}`,
      prompt: 'أجب عن الجزأين (الاختيار + السؤال المقالي):',
      choiceLabel: c.mcqPromptAr,
      choiceOptions: shuffledChoices,
      choiceDir: 'rtl',
      textLabel: c.writtenPromptAr,
      textPlaceholder: 'اكتب الشرح أو موطن الجمال بإيجاز...',
      textMultiline: true,
      textDir: 'rtl',
      hint: c.hintAr,
      grade: (ans: WizardAnswer) => {
        const pickedStr = ans.choiceValue ?? '';
        const origIdx = c.mcqOptions.indexOf(pickedStr);
        const writtenText = (ans.text ?? '').trim();
        const res = gradeReadingPoetry(
          c,
          { mcqIndex: origIdx >= 0 ? origIdx : null, writtenText },
          arch.maxMarks,
          v.correctFeedbackAr,
          v.trapFeedbackAr,
        );
        return {
          isCorrect: res.passed,
          userAnswerDisplay: `${pickedStr || '—'} | ${writtenText || '—'}`,
          modelAnswerDisplay: `${correctMcqText} | ${c.modelWrittenAr}`,
          whyRight: res.feedbackAr,
          whyWrong: res.feedbackAr,
          explanation: res.feedbackAr,
        };
      },
    };
  }

  // expression_rubric
  return {
    id: `${baseId}-${suffix}`,
    baseId,
    formatBadge: 'Expression Writing',
    kind: 'textarea',
    dir: 'rtl',
    inputDir: 'rtl',
    context: `${c.formatLabelAr} (اكتب ${c.minWords} كلمة على الأقل)`,
    prompt: c.promptAr,
    placeholder: 'اكتب التعبير المطلوب هنا...',
    hint: c.hintAr,
    grade: (ans: WizardAnswer) => {
      const text = (ans.text ?? '').trim();
      const res = gradeExpressionRubric(
        c,
        { text },
        arch.maxMarks,
        v.correctFeedbackAr,
        v.trapFeedbackAr,
      );
      return {
        isCorrect: res.passed,
        userAnswerDisplay: text || '—',
        modelAnswerDisplay: c.modelAnswerAr,
        whyRight: res.feedbackAr,
        whyWrong: res.feedbackAr,
        explanation: res.feedbackAr,
      };
    },
  };
}

function variantWhyWorksToQuestion(
  v: ArchetypeVariant,
  arch: ArabicArchetype,
  suffix: string,
): WizardQuestion {
  const { options, correctIndex } = shuffleMcqOptions(v.whyWorksOptionsAr, v.whyWorksCorrectIdx);
  const baseId = `${v.id}-why`;
  return {
    id: `${baseId}-${suffix}`,
    baseId,
    formatBadge: 'Why Rule MCQ',
    kind: 'mcq',
    dir: 'rtl',
    context:
      v.challenge.type === 'correct_transform'
        ? v.challenge.originalSentenceAr
        : v.challenge.type === 'irab_stepper'
          ? v.challenge.sentenceAr
          : v.challenge.type === 'extract_passage'
            ? v.challenge.passageAr
            : v.challenge.type === 'reading_poetry'
              ? v.challenge.excerptLinesAr.join('\n')
              : arch.whiteboard.sentenceHighlightAr ?? arch.titleAr,
    prompt: v.whyWorksQuestionAr,
    options,
    correctIndex,
    hint: v.challenge.hintAr,
    grade: (ans: WizardAnswer) => {
      const ok = ans.mcqIndex === correctIndex;
      const picked = typeof ans.mcqIndex === 'number' ? options[ans.mcqIndex] : '—';
      return {
        isCorrect: ok,
        userAnswerDisplay: picked,
        modelAnswerDisplay: options[correctIndex],
        whyRight: v.correctFeedbackAr,
        whyWrong: `${v.trapFeedbackAr} — الصحيح: ${options[correctIndex]}.`,
        explanation: v.correctFeedbackAr,
      };
    },
  };
}

export const GuidedMissionHost: React.FC = () => {
  const params = useMemo(() => parseDrop(window.location.search), []);

  const lesson = useMemo<WizardLessonBundle | null>(() => {
    if (!params) return null;
    const arch = ARCHETYPES.find((a) => a.id === params.archetypeId) ?? ARCHETYPES[0];

    // Build comprehensive candidate pools across target archetype + peers for 5 distinct MOE formats
    const ownCandidates: WizardQuestion[] = [];
    for (const v of arch.variants) {
      ownCandidates.push(variantChallengeToQuestion(v, arch, 'own'));
      ownCandidates.push(variantWhyWorksToQuestion(v, arch, 'own'));
    }

    const peerArchs = ARCHETYPES.filter((a) => a.id !== arch.id && a.branch === arch.branch).concat(
      ARCHETYPES.filter((a) => a.id !== arch.id && a.branch !== arch.branch),
    );
    const peerCandidates: WizardQuestion[] = [];
    for (const peer of peerArchs) {
      for (const v of peer.variants) {
        peerCandidates.push(variantChallengeToQuestion(v, peer, 'peer'));
        peerCandidates.push(variantWhyWorksToQuestion(v, peer, 'peer'));
      }
    }

    // Practice (5): Anchor with 1-2 from current archetype + fill to 5 distinct MOE formats
    const pAnchor = pickDiverseQuestions(ownCandidates, 'arabic', 2);
    const pExclude = new Set(pAnchor.map((q) => q.baseId ?? q.id));
    const pFormats = new Set(pAnchor.map((q) => q.formatBadge));
    const pRest = pickDiverseQuestions(
      peerCandidates,
      'arabic',
      5 - pAnchor.length,
      pExclude,
      pFormats,
    );
    const practice5 = [...pAnchor, ...pRest].slice(0, 5);

    // Exam (5): Strictly non-overlapping with Practice, mixing Irab, Correct/Transform, Extract, Reading/Poetry, WhyWorks
    const examExclude = new Set(practice5.map((q) => q.baseId ?? q.id));
    const ownExamPool = arch.variants.flatMap((v) => [
      variantChallengeToQuestion(v, arch, 'ex'),
      variantWhyWorksToQuestion(v, arch, 'ex'),
    ]);
    const peerExamPool = peerArchs.flatMap((peer) =>
      peer.variants.flatMap((v) => [
        variantChallengeToQuestion(v, peer, 'ex'),
        variantWhyWorksToQuestion(v, peer, 'ex'),
      ]),
    );
    const eAnchor = pickDiverseQuestions(ownExamPool, 'arabic', 2, examExclude);
    const eExclude2 = new Set([...examExclude, ...eAnchor.map((q) => q.baseId ?? q.id)]);
    const eFormats = new Set(eAnchor.map((q) => q.formatBadge));
    const eRest = pickDiverseQuestions(peerExamPool, 'arabic', 5 - eAnchor.length, eExclude2, eFormats);
    const exam5 = [...eAnchor, ...eRest].slice(0, 5);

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
      practice5,
      exam5,
    };
  }, [params]);

  if (!params || !lesson) return null;
  return <GuidedMissionWizard params={params} lesson={lesson} />;
};
