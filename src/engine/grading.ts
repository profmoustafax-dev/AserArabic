import type {
  ArabicBranch,
  CorrectTransformSpec,
  ExpressionRubricSpec,
  ExtractPassageSpec,
  GradeResult,
  IrabStepperSpec,
  MirrorAnswerEntry,
  MirrorExamGradeReport,
  MirrorQuestionGrade,
  ReadingPoetrySpec,
  SealedMirrorExam,
  StepBreakdown,
} from '../types/curriculum';
import { ARCHETYPE_MAP } from '../data/archetypes';
import { computeRoiScore } from './roi';

const DIACRITICS_REGEX = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

export function normalizeArabic(raw: string): string {
  return raw
    .replace(DIACRITICS_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[«»""''،؛؟.,:!()[\]{}\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeArabicStrictHamza(raw: string): string {
  return raw
    .replace(DIACRITICS_REGEX, '')
    .replace(/[«»""''،؛؟.,:!()[\]{}\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function roundHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

export function gradeIrabStepper(
  spec: IrabStepperSpec,
  answer: { fn: string; grammaticalCase: string; sign: string },
  maxMarks: number,
  correctAr?: string,
  trapAr?: string,
): GradeResult {
  const fnOk = normalizeArabic(answer.fn) === normalizeArabic(spec.correctFunction);
  const caseOk = normalizeArabic(answer.grammaticalCase) === normalizeArabic(spec.correctCase);
  const signOk = normalizeArabic(answer.sign) === normalizeArabic(spec.correctSign);

  const stepWeight = roundHalf(maxMarks / 3);
  const firstTwo = stepWeight;
  const thirdWeight = Math.max(0.5, roundHalf(maxMarks - firstTwo * 2));

  const steps: StepBreakdown[] = [
    {
      labelAr: 'الوظيفة النحوية',
      earned: fnOk ? firstTwo : 0,
      max: firstTwo,
      passed: fnOk,
      noteAr: fnOk ? spec.correctFunction : `الصحيح: ${spec.correctFunction}`,
    },
    {
      labelAr: 'الحالة الإعرابية',
      earned: caseOk ? firstTwo : 0,
      max: firstTwo,
      passed: caseOk,
      noteAr: caseOk ? spec.correctCase : `الصحيح: ${spec.correctCase}`,
    },
    {
      labelAr: 'علامة الإعراب',
      earned: signOk ? thirdWeight : 0,
      max: thirdWeight,
      passed: signOk,
      noteAr: signOk ? spec.correctSign : `الصحيح: ${spec.correctSign}`,
    },
  ];

  const earnedMarks = Math.min(maxMarks, roundHalf(steps.reduce((s, st) => s + st.earned, 0)));
  const passed = fnOk && caseOk && signOk;
  const trapTriggered = Boolean(
    (!fnOk && spec.trapFunction && normalizeArabic(answer.fn) === normalizeArabic(spec.trapFunction)) ||
      (!signOk && spec.trapSign && normalizeArabic(answer.sign) === normalizeArabic(spec.trapSign)),
  );

  let feedbackAr: string;
  if (passed) {
    feedbackAr =
      correctAr ||
      `تمام يا آسر، قفلت الإعراب كامل (${earnedMarks}/${maxMarks}): ${spec.correctFunction} ${spec.correctCase} ${spec.correctSign}.`;
  } else if (earnedMarks > 0) {
    feedbackAr = `خدت ${earnedMarks} من ${maxMarks} على الخطوات الصح. ${
      trapTriggered && trapAr ? trapAr : `ركّز في الجزء اللي وقع وعدّل الاختيار الناقص: ${spec.hintAr}`
    }`;
  } else {
    feedbackAr =
      trapTriggered && trapAr
        ? trapAr
        : `لسه موصلتش للدرجة هنا (0/${maxMarks}). بص على نوع الكلمة وموقعها في الجملة: ${spec.hintAr}`;
  }

  return {
    earnedMarks,
    maxMarks,
    passed,
    trapTriggered,
    feedbackAr,
    steps,
    modelAnswerAr: `${spec.correctFunction} ${spec.correctCase} وعلامته ${spec.correctSign}`,
  };
}

export function gradeExtractPassage(
  spec: ExtractPassageSpec,
  answer: { selectedToken: string; secondaryAnswer?: string },
  maxMarks: number,
  correctAr?: string,
  trapAr?: string,
): GradeResult {
  const normSel = normalizeArabic(answer.selectedToken || '');
  const tokenOk = Boolean(
    normSel && spec.correctTokens.some((tok) => normalizeArabic(tok) === normSel),
  );
  const trapTriggered = Boolean(
    normSel && spec.trapTokens?.some((tok) => normalizeArabic(tok) === normSel),
  );

  const hasSecondary = Boolean(spec.secondaryQuestionAr && spec.correctSecondary);
  const secondaryOk = hasSecondary
    ? normalizeArabic(answer.secondaryAnswer || '') === normalizeArabic(spec.correctSecondary || '')
    : true;

  const steps: StepBreakdown[] = [];
  if (hasSecondary) {
    const tokenMax = roundHalf(maxMarks * 0.5);
    const secMax = roundHalf(maxMarks - tokenMax);
    steps.push({
      labelAr: 'استخراج الكلمة من الفقرة',
      earned: tokenOk ? tokenMax : 0,
      max: tokenMax,
      passed: tokenOk,
      noteAr: tokenOk ? answer.selectedToken : `الصحيح: ${spec.correctTokens[0]}`,
    });
    steps.push({
      labelAr: 'تحديد النوع / الحكم',
      earned: secondaryOk ? secMax : 0,
      max: secMax,
      passed: secondaryOk,
      noteAr: secondaryOk ? spec.correctSecondary : `الصحيح: ${spec.correctSecondary}`,
    });
  } else {
    steps.push({
      labelAr: 'الاستخراج من الفقرة',
      earned: tokenOk ? maxMarks : 0,
      max: maxMarks,
      passed: tokenOk,
      noteAr: tokenOk ? answer.selectedToken : `الصحيح: ${spec.correctTokens[0]}`,
    });
  }

  const earnedMarks = Math.min(maxMarks, roundHalf(steps.reduce((s, st) => s + st.earned, 0)));
  const passed = tokenOk && secondaryOk;

  let feedbackAr: string;
  if (passed) {
    feedbackAr =
      correctAr || `مظبوط يا آسر، الاستخراج صح والدرجة كاملة (${earnedMarks}/${maxMarks}).`;
  } else if (earnedMarks > 0) {
    feedbackAr = `خدت ${earnedMarks} من ${maxMarks} على خطوة صح. راجع الجزء الناقص: ${spec.hintAr}`;
  } else {
    feedbackAr =
      trapTriggered && trapAr
        ? trapAr
        : `الاختيار ده مش المطلوب (0/${maxMarks}). ارجع للفقرة وطبّق القاعدة: ${spec.hintAr}`;
  }

  return {
    earnedMarks,
    maxMarks,
    passed,
    trapTriggered,
    feedbackAr,
    steps,
    modelAnswerAr: hasSecondary
      ? `${spec.correctTokens[0]} — (${spec.correctSecondary})`
      : spec.correctTokens[0],
  };
}

export function gradeCorrectTransform(
  spec: CorrectTransformSpec,
  rawInput: string,
  maxMarks: number,
  correctAr?: string,
  trapAr?: string,
): GradeResult {
  const norm = normalizeArabic(rawInput || '');
  if (!norm) {
    return {
      earnedMarks: 0,
      maxMarks,
      passed: false,
      trapTriggered: false,
      feedbackAr: `اكتب الجملة المصوَّبة الأول يا آسر عشان نصححها سوا.`,
      steps: [{ labelAr: 'صياغة الجملة بعد التصويب', earned: 0, max: maxMarks, passed: false }],
      modelAnswerAr: spec.modelAnswerAr,
    };
  }

  const strictHit = spec.acceptedAnswers.some((ans) => normalizeArabic(ans) === norm);
  const matchedTokens = spec.keyTokensRequired.filter((tok) => norm.includes(normalizeArabic(tok)));
  const hitTrap = Boolean(
    spec.forbiddenTrapTokens?.some((trap) => norm.includes(normalizeArabic(trap))),
  );

  const allTokensHit =
    spec.keyTokensRequired.length > 0 && matchedTokens.length === spec.keyTokensRequired.length;
  const passed = (strictHit || allTokensHit) && !hitTrap;

  let earnedMarks = 0;
  if (passed) {
    earnedMarks = maxMarks;
  } else if (matchedTokens.length > 0 && !hitTrap) {
    earnedMarks = Math.max(0.5, roundHalf((matchedTokens.length / spec.keyTokensRequired.length) * maxMarks));
    if (earnedMarks >= maxMarks) earnedMarks = Math.max(0.5, roundHalf(maxMarks - 0.5));
  }

  const steps: StepBreakdown[] = [
    {
      labelAr: 'تطبيق القاعدة النحوية/الإملائية',
      earned: earnedMarks,
      max: maxMarks,
      passed,
      noteAr: passed ? 'صياغة سليمة' : `الإجابة النموذجية: ${spec.modelAnswerAr}`,
    },
  ];

  const feedbackAr = passed
    ? correctAr || `مظبوط يا آسر، تصويب سليم وخدت الدرجة كاملة (${earnedMarks}/${maxMarks}).`
    : hitTrap && trapAr
      ? `خدت ${earnedMarks}/${maxMarks}. ${trapAr}`
      : `خدت ${earnedMarks}/${maxMarks}. قارن إجابتك بالقاعدة: ${spec.hintAr}`;

  return {
    earnedMarks,
    maxMarks,
    passed,
    trapTriggered: hitTrap,
    feedbackAr,
    steps,
    modelAnswerAr: spec.modelAnswerAr,
    goldPhrasingAr: spec.modelAnswerAr,
  };
}

export function gradeReadingPoetry(
  spec: ReadingPoetrySpec,
  answer: { mcqIndex: number | null; writtenText: string },
  maxMarks: number,
  correctAr?: string,
  trapAr?: string,
): GradeResult {
  const mcqMax = roundHalf(maxMarks * 0.4) || 0.5;
  const writtenMax = roundHalf(maxMarks - mcqMax);

  const mcqOk = answer.mcqIndex === spec.correctMcqIndex;
  const normWritten = normalizeArabic(answer.writtenText || '');
  const matchedKeywords = spec.acceptedKeywords.filter((kw) =>
    normWritten.includes(normalizeArabic(kw)),
  );
  const ratio =
    spec.acceptedKeywords.length > 0 ? matchedKeywords.length / spec.acceptedKeywords.length : 0;

  let writtenEarned = 0;
  if (normWritten.length >= 6) {
    if (ratio >= 0.5 || matchedKeywords.length >= 2) {
      writtenEarned = writtenMax;
    } else if (matchedKeywords.length === 1) {
      writtenEarned = Math.min(writtenMax, Math.max(0.5, roundHalf(writtenMax * 0.5)));
    }
  }

  const mcqEarned = mcqOk ? mcqMax : 0;
  const earnedMarks = Math.min(maxMarks, roundHalf(mcqEarned + writtenEarned));
  const passed = mcqOk && writtenEarned >= writtenMax;

  const steps: StepBreakdown[] = [
    {
      labelAr: 'سؤال المعنى / الاختيار',
      earned: mcqEarned,
      max: mcqMax,
      passed: mcqOk,
      noteAr: mcqOk ? 'إجابة صحيحة' : `الصحيح: ${spec.mcqOptions[spec.correctMcqIndex]}`,
    },
    {
      labelAr: 'الشرح / موطن الجمال',
      earned: writtenEarned,
      max: writtenMax,
      passed: writtenEarned >= writtenMax,
      noteAr:
        writtenEarned >= writtenMax
          ? 'الفكرة الأساسية موجودة'
          : `النقاط المطلوبة: ${spec.acceptedKeywords.slice(0, 3).join(' · ')}`,
    },
  ];

  const feedbackAr = passed
    ? correctAr || `تمام يا آسر، جبت المعنى والشرح/الجمال كامل (${earnedMarks}/${maxMarks}).`
    : earnedMarks > 0
      ? `خدت ${earnedMarks} من ${maxMarks} — جزء صح وجزء ناقص. ${spec.hintAr}`
      : trapAr || `لسه محتاجة تعديل (0/${maxMarks}). ${spec.hintAr}`;

  return {
    earnedMarks,
    maxMarks,
    passed,
    trapTriggered: !mcqOk && answer.mcqIndex !== null,
    feedbackAr,
    steps,
    modelAnswerAr: spec.modelWrittenAr,
    goldPhrasingAr: spec.modelWrittenAr,
  };
}

export function gradeExpressionRubric(
  spec: ExpressionRubricSpec,
  answer: { text: string },
  maxMarks: number,
  correctAr?: string,
  trapAr?: string,
): GradeResult {
  const trimmed = (answer.text || '').trim();
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const norm = normalizeArabic(trimmed);

  if (words.length === 0) {
    return {
      earnedMarks: 0,
      maxMarks,
      passed: false,
      trapTriggered: false,
      feedbackAr: 'اكتب النص الأول يا آسر عشان نراجعه على معايير التصحيح.',
      steps: spec.checklistItemsAr.map((item) => ({
        labelAr: item.labelAr,
        earned: 0,
        max: roundHalf(maxMarks / Math.max(1, spec.checklistItemsAr.length)),
        passed: false,
      })),
      modelAnswerAr: spec.modelAnswerAr,
    };
  }

  const lengthOk =
    words.length >= spec.minWords && (!spec.maxWords || words.length <= spec.maxWords + 12);

  const itemCount = spec.checklistItemsAr.length + 1;
  const baseUnit = maxMarks / itemCount;

  const steps: StepBreakdown[] = [
    {
      labelAr: `الالتزام بالطول المناسب (${spec.minWords}+ كلمة)`,
      earned: lengthOk ? roundHalf(baseUnit) : 0,
      max: roundHalf(baseUnit),
      passed: lengthOk,
      noteAr: `كتبت ${words.length} كلمة`,
    },
    ...spec.checklistItemsAr.map((item) => {
      const hit = item.keywords.some((kw) => norm.includes(normalizeArabic(kw)));
      const itemMax = roundHalf(baseUnit);
      return {
        labelAr: item.labelAr,
        earned: hit ? itemMax : 0,
        max: itemMax,
        passed: hit,
        noteAr: hit ? 'متحقق' : `أضف ما يشير إلى: ${item.keywords[0]}`,
      };
    }),
  ];

  const rawEarned = steps.reduce((s, st) => s + st.earned, 0);
  const allPassed = steps.every((st) => st.passed);
  const earnedMarks = allPassed ? maxMarks : Math.min(maxMarks, roundHalf(rawEarned));
  const passed = earnedMarks >= roundHalf(maxMarks * 0.75);

  const feedbackAr = passed
    ? correctAr || `صياغة منظمة يا آسر (${earnedMarks}/${maxMarks}) ومطابقة لشروط الورقة الامتحانية.`
    : trapAr || `خدت ${earnedMarks}/${maxMarks}. كمّل العناصر اللي لسه فاضية في القائمة وراجع الصياغة النموذجية.`;

  return {
    earnedMarks,
    maxMarks,
    passed,
    trapTriggered: !lengthOk,
    feedbackAr,
    steps,
    modelAnswerAr: spec.modelAnswerAr,
    goldPhrasingAr: spec.modelAnswerAr,
  };
}

const BRANCH_LABELS: Record<ArabicBranch, string> = {
  expression: 'أولاً: التعبير',
  reading: 'ثانياً: القراءة',
  texts: 'ثالثاً: النصوص الأدبية',
  nahw: 'رابعاً: النحو',
  mechanics: 'خامساً: الخط والإملاء',
};

export function gradeSealedMirrorExam(
  exam: SealedMirrorExam,
  answers: Record<number, MirrorAnswerEntry>,
): MirrorExamGradeReport {
  const sectionScores: Record<ArabicBranch, { labelAr: string; earned: number; max: number }> = {
    expression: { labelAr: BRANCH_LABELS.expression, earned: 0, max: 0 },
    reading: { labelAr: BRANCH_LABELS.reading, earned: 0, max: 0 },
    texts: { labelAr: BRANCH_LABELS.texts, earned: 0, max: 0 },
    nahw: { labelAr: BRANCH_LABELS.nahw, earned: 0, max: 0 },
    mechanics: { labelAr: BRANCH_LABELS.mechanics, earned: 0, max: 0 },
  };

  const questionGrades: MirrorQuestionGrade[] = [];
  const missedByArchetype: Record<string, { missed: number; max: number }> = {};
  let answeredCount = 0;

  for (const q of exam.questions) {
    sectionScores[q.sectionKey].max = roundHalf(sectionScores[q.sectionKey].max + q.marks);
    const entry = answers[q.number];
    let answered = false;
    let earned = 0;

    if (q.kind === 'mcq') {
      if (entry && typeof entry.mcqIndex === 'number') {
        answered = true;
        if (entry.mcqIndex === q.correctOptionIndex) {
          earned = q.marks;
        }
      }
    } else {
      const text = (entry?.text || '').trim();
      if (text.length > 0) {
        answered = true;
        const norm = normalizeArabic(text);
        const keywords = q.acceptedKeywords || [];
        const matched = keywords.filter((kw) => norm.includes(normalizeArabic(kw)));
        const wordsCount = text.split(/\s+/).filter(Boolean).length;

        if (q.kind === 'essay') {
          const minW = q.minWords || 12;
          const kwRatio = keywords.length > 0 ? matched.length / keywords.length : 0;
          if (wordsCount >= minW && kwRatio >= 0.5) {
            earned = q.marks;
          } else if (wordsCount >= Math.ceil(minW * 0.5) && matched.length >= 1) {
            earned = roundHalf(q.marks * 0.6);
          } else if (matched.length >= 1) {
            earned = Math.min(q.marks, Math.max(0.5, roundHalf(q.marks * 0.3)));
          }
        } else {
          if (keywords.length > 0) {
            const ratio = matched.length / keywords.length;
            if (ratio >= 0.5 || matched.length >= 2) {
              earned = q.marks;
            } else if (matched.length === 1) {
              earned = Math.min(q.marks, Math.max(0.5, roundHalf(q.marks * 0.5)));
            }
          }
        }
      }
    }

    if (answered) answeredCount += 1;
    earned = Math.min(q.marks, roundHalf(earned));
    sectionScores[q.sectionKey].earned = roundHalf(sectionScores[q.sectionKey].earned + earned);

    questionGrades.push({
      questionNumber: q.number,
      archetypeId: q.archetypeId,
      sectionKey: q.sectionKey,
      earned,
      max: q.marks,
      answered,
      modelAnswerAr: q.modelAnswerAr,
    });

    const missed = roundHalf(q.marks - earned);
    if (!missedByArchetype[q.archetypeId]) {
      missedByArchetype[q.archetypeId] = { missed: 0, max: 0 };
    }
    missedByArchetype[q.archetypeId].missed = roundHalf(
      missedByArchetype[q.archetypeId].missed + missed,
    );
    missedByArchetype[q.archetypeId].max = roundHalf(
      missedByArchetype[q.archetypeId].max + q.marks,
    );
  }

  const totalEarned = roundHalf(questionGrades.reduce((s, g) => s + g.earned, 0));
  const totalMarks = roundHalf(exam.questions.reduce((s, q) => s + q.marks, 0));
  const percent = totalMarks > 0 ? Math.round((totalEarned / totalMarks) * 100) : 0;

  const roiQueue = Object.entries(missedByArchetype)
    .filter(([, stats]) => stats.missed > 0)
    .map(([archetypeId, stats]) => {
      const arch = ARCHETYPE_MAP[archetypeId];
      const appearProb = arch?.appearProbability ?? 0.9;
      const estHours = arch?.estHoursToMastery ?? 0.5;
      const roiScore = computeRoiScore(stats.max, stats.max - stats.missed, appearProb, estHours);
      return {
        archetypeId,
        titleAr: arch?.titleAr ?? archetypeId,
        branchAr: arch?.branchAr ?? 'اللغة العربية',
        missedMarks: stats.missed,
        maxMarks: stats.max,
        roiScore,
        estHours,
      };
    })
    .sort((a, b) => b.roiScore - a.roiScore);

  return {
    examId: exam.id,
    examTitleAr: exam.titleAr,
    submittedAtISO: new Date().toISOString(),
    earnedMarks: totalEarned,
    totalMarks,
    percent,
    answeredCount,
    totalQuestions: exam.questions.length,
    sectionScores,
    questionGrades,
    roiQueue,
  };
}
