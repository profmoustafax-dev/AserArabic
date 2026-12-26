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
const PUNCT_REGEX = /[«»""''،؛؟.,:!()[\]{}\-–—/\\]/g;

/**
 * Semantic-lenient normalization for grammar / reading / expression meaning matching.
 * Folds hamzas, alef maqsura, and taa marbuta.
 */
export function normalizeArabic(raw: string): string {
  return raw
    .replace(DIACRITICS_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(PUNCT_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strict orthography normalization for dictation & spelling (A17 / Q27).
 * Strips ONLY tashkeel/tatweel & punctuation; preserves أ / إ / آ / ة / ه / ؤ / ئ / ء / ى / ي.
 */
export function normalizeArabicStrictOrthography(raw: string): string {
  return raw
    .replace(DIACRITICS_REGEX, '')
    .replace(PUNCT_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const normalizeArabicStrictHamza = normalizeArabicStrictOrthography;

export function roundHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

/**
 * Strips common proclitic Arabic prefixes (وال، فال، بال، كال، لل، ال، و، ف، ب، ك، ل)
 * when the remaining stem has at least 2 letters.
 */
export function stripArabicLightPrefix(word: string): string {
  if (!word) return '';
  const multiPrefixes = ['وال', 'فال', 'بال', 'كال', 'لل', 'ال'];
  for (const pre of multiPrefixes) {
    if (word.startsWith(pre) && word.length - pre.length >= 2) {
      return word.slice(pre.length);
    }
  }
  const singlePrefixes = ['و', 'ف', 'ب', 'ك', 'ل'];
  for (const pre of singlePrefixes) {
    if (word.startsWith(pre) && word.length - pre.length >= 3) {
      return word.slice(pre.length);
    }
  }
  return word;
}

function splitWords(normalized: string): string[] {
  return normalized ? normalized.split(' ').filter(Boolean) : [];
}

function wordsMatchSemantic(docWord: string, tokWord: string): boolean {
  if (docWord === tokWord) return true;
  // Short tokens (<= 2 chars like 'ان', 'اي', 'من', 'في', 'لا') require exact word match
  // so they never match inside unrelated words.
  if (tokWord.length <= 2) return false;

  const docStem = stripArabicLightPrefix(docWord);
  const tokStem = stripArabicLightPrefix(tokWord);
  if (docStem === tokStem) return true;
  if (docStem === tokWord || docWord === tokStem) return true;

  // Allow common attached pronoun/plural suffixes for stems >= 3 chars (e.g., اخلاقه ~ اخلاق)
  if (tokStem.length >= 3 && docStem.startsWith(tokStem)) {
    const rest = docStem.slice(tokStem.length);
    if (/^(ه|ها|هم|هن|كم|نا|ك|ي|ان|ين|ون|ات|ت|ا)$/.test(rest)) {
      return true;
    }
  }
  return false;
}

/**
 * Semantic token/phrase matcher with word boundaries and light Arabic prefix handling.
 */
export function containsSemanticToken(rawOrNormText: string, token: string): boolean {
  const normText = normalizeArabic(rawOrNormText);
  const normTok = normalizeArabic(token);
  if (!normText || !normTok) return false;

  const docWords = splitWords(normText);
  const tokWords = splitWords(normTok);
  if (tokWords.length === 0 || docWords.length < tokWords.length) return false;

  for (let i = 0; i <= docWords.length - tokWords.length; i++) {
    let allMatch = true;
    for (let j = 0; j < tokWords.length; j++) {
      if (!wordsMatchSemantic(docWords[i + j], tokWords[j])) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) return true;
  }
  return false;
}

/**
 * Strict orthography word/phrase matcher preserving hamzas, taa marbuta, and alef maqsura.
 */
export function containsStrictOrthographyToken(rawText: string, token: string): boolean {
  const strictText = normalizeArabicStrictOrthography(rawText);
  const strictTok = normalizeArabicStrictOrthography(token);
  if (!strictText || !strictTok) return false;

  const docWords = splitWords(strictText);
  const tokWords = splitWords(strictTok);
  if (tokWords.length === 0 || docWords.length < tokWords.length) return false;

  for (let i = 0; i <= docWords.length - tokWords.length; i++) {
    let allMatch = true;
    for (let j = 0; j < tokWords.length; j++) {
      const dw = docWords[i + j];
      const tw = tokWords[j];
      if (dw === tw) continue;
      // Allow only exact attached conjunction 'و'/'ف'/'ب'/'ل'/'ك' when token itself has no such prefix
      const prefixedMatch =
        tw.length >= 3 &&
        (dw === `و${tw}` || dw === `ف${tw}` || dw === `ب${tw}` || dw === `ك${tw}` || dw === `ل${tw}`);
      if (!prefixedMatch) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) return true;
  }
  return false;
}

function distributeStepWeights(totalMarks: number, count: number): number[] {
  if (count <= 0) return [];
  const halfStepsTotal = Math.round(totalMarks * 2);
  if (halfStepsTotal >= count) {
    const baseHalf = Math.floor(halfStepsTotal / count);
    let remainder = halfStepsTotal - baseHalf * count;
    const weights: number[] = [];
    for (let i = 0; i < count; i++) {
      const add = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder -= 1;
      weights.push((baseHalf + add) / 2);
    }
    return weights;
  }
  // Fallback if there are more items than 0.5-mark units: exact 2-decimal split summing to totalMarks
  const unit = Math.floor((totalMarks / count) * 100) / 100;
  const weights = Array.from({ length: count }, () => unit);
  const diff = Number((totalMarks - unit * count).toFixed(2));
  weights[weights.length - 1] = Number((weights[weights.length - 1] + diff).toFixed(2));
  return weights;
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

  const [w0, w1, w2] = distributeStepWeights(maxMarks, 3);

  const steps: StepBreakdown[] = [
    {
      labelAr: 'الوظيفة النحوية',
      earned: fnOk ? w0 : 0,
      max: w0,
      passed: fnOk,
      noteAr: fnOk ? spec.correctFunction : `الصحيح: ${spec.correctFunction}`,
    },
    {
      labelAr: 'الحالة الإعرابية',
      earned: caseOk ? w1 : 0,
      max: w1,
      passed: caseOk,
      noteAr: caseOk ? spec.correctCase : `الصحيح: ${spec.correctCase}`,
    },
    {
      labelAr: 'علامة الإعراب',
      earned: signOk ? w2 : 0,
      max: w2,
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
  const selStem = stripArabicLightPrefix(normSel);

  const tokenOk = Boolean(
    normSel &&
      spec.correctTokens.some((tok) => {
        const normTok = normalizeArabic(tok);
        const tokStem = stripArabicLightPrefix(normTok);
        return (
          normSel === normTok ||
          (selStem.length >= 2 && (selStem === tokStem || selStem === normTok || normSel === tokStem))
        );
      }),
  );

  const trapTriggered = Boolean(
    !tokenOk &&
      normSel &&
      spec.trapTokens?.some((tok) => {
        const normTok = normalizeArabic(tok);
        return normSel === normTok || stripArabicLightPrefix(normSel) === stripArabicLightPrefix(normTok);
      }),
  );

  const hasSecondary = Boolean(spec.secondaryQuestionAr && spec.correctSecondary);
  const secondaryOk = hasSecondary
    ? normalizeArabic(answer.secondaryAnswer || '') === normalizeArabic(spec.correctSecondary || '')
    : true;

  const steps: StepBreakdown[] = [];
  if (hasSecondary) {
    const [tokenMax, secMax] = distributeStepWeights(maxMarks, 2);
    steps.push({
      labelAr: 'استخراج الكلمة من الفقرة',
      earned: tokenOk ? tokenMax : 0,
      max: tokenMax,
      passed: tokenOk,
      noteAr: tokenOk ? answer.selectedToken : `الصحيح: ${spec.correctTokens[0]}`,
    });
    steps.push({
      labelAr: 'تحديد النوع / الوزن',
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
  const isStrict = Boolean(spec.strictOrthography);
  const norm = isStrict
    ? normalizeArabicStrictOrthography(rawInput || '')
    : normalizeArabic(rawInput || '');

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

  const strictHit = isStrict
    ? spec.acceptedAnswers.some((ans) => normalizeArabicStrictOrthography(ans) === norm)
    : spec.acceptedAnswers.some((ans) => normalizeArabic(ans) === norm);

  const matchedTokens = spec.keyTokensRequired.filter((tok) =>
    isStrict
      ? containsStrictOrthographyToken(rawInput, tok)
      : containsSemanticToken(rawInput, tok),
  );

  // Never let a forbiddenTrapToken collapse onto a required token!
  const hitTrap = Boolean(
    spec.forbiddenTrapTokens?.some((trap) => {
      if (isStrict) {
        return containsStrictOrthographyToken(rawInput, trap);
      }
      const trapLenient = normalizeArabic(trap);
      const collidesWithRequired = spec.keyTokensRequired.some(
        (req) => normalizeArabic(req) === trapLenient,
      );
      return collidesWithRequired
        ? containsStrictOrthographyToken(rawInput, trap)
        : containsSemanticToken(rawInput, trap);
    }),
  );

  const allTokensHit =
    spec.keyTokensRequired.length > 0 && matchedTokens.length === spec.keyTokensRequired.length;
  const passed = (strictHit || allTokensHit) && !hitTrap;

  let earnedMarks = 0;
  if (passed) {
    earnedMarks = maxMarks;
  } else if (hitTrap) {
    earnedMarks = 0;
  } else if (matchedTokens.length > 0) {
    earnedMarks = Math.max(
      0.5,
      roundHalf((matchedTokens.length / Math.max(1, spec.keyTokensRequired.length)) * maxMarks),
    );
    if (earnedMarks >= maxMarks) earnedMarks = Math.max(0.5, roundHalf(maxMarks - 0.5));
  }

  const steps: StepBreakdown[] = [
    {
      labelAr: isStrict ? 'الدقة الإملائية (الهمزات والتاء المربوطة)' : 'تطبيق القاعدة النحوية/الصرفية',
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

function gradeWrittenShortAnswer(
  rawText: string,
  maxMarks: number,
  acceptedKeywords: string[],
  acceptedKeywordGroups?: string[][],
  strictOrthography?: boolean,
  forbiddenTrapTokens?: string[],
): number {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return 0;

  if (strictOrthography) {
    const hitTrap = Boolean(
      forbiddenTrapTokens?.some((trap) => containsStrictOrthographyToken(trimmed, trap)),
    );
    if (hitTrap) return 0;

    if (acceptedKeywords.length === 0) return 0;
    const matched = acceptedKeywords.filter((kw) => containsStrictOrthographyToken(trimmed, kw));
    const ratio = matched.length / acceptedKeywords.length;
    if (ratio >= 0.75) return maxMarks;
    if (ratio >= 0.5) return Math.min(maxMarks, Math.max(0.5, roundHalf(maxMarks * 0.6)));
    if (matched.length >= 2) return Math.min(maxMarks, Math.max(0.5, roundHalf(maxMarks * 0.35)));
    return 0;
  }

  // Multi-part grouped keyword grading: skipping any part NEVER scores full marks!
  if (acceptedKeywordGroups && acceptedKeywordGroups.length > 0) {
    const satisfied = acceptedKeywordGroups.filter((group) =>
      group.some((kw) => containsSemanticToken(trimmed, kw)),
    ).length;
    if (satisfied === acceptedKeywordGroups.length) {
      return maxMarks;
    }
    if (satisfied > 0) {
      const partial = Math.max(0.5, roundHalf((satisfied / acceptedKeywordGroups.length) * maxMarks));
      return Math.min(Math.max(0.5, roundHalf(maxMarks - 0.5)), partial);
    }
    return 0;
  }

  const normWritten = normalizeArabic(trimmed);
  if (normWritten.length < 2) return 0;

  const matchedKeywords = acceptedKeywords.filter((kw) => containsSemanticToken(trimmed, kw));
  const ratio = acceptedKeywords.length > 0 ? matchedKeywords.length / acceptedKeywords.length : 0;

  if (acceptedKeywords.length === 1) {
    return matchedKeywords.length === 1 ? maxMarks : 0;
  }
  if (ratio >= 0.5 || matchedKeywords.length >= 2) {
    return maxMarks;
  }
  if (matchedKeywords.length === 1) {
    return Math.min(maxMarks, Math.max(0.5, roundHalf(maxMarks * 0.5)));
  }
  return 0;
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
  const writtenEarned = gradeWrittenShortAnswer(
    answer.writtenText || '',
    writtenMax,
    spec.acceptedKeywords,
    spec.acceptedKeywordGroups,
  );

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
      labelAr: 'الشرح / الفهم / موطن الجمال',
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
  const itemCount = spec.checklistItemsAr.length + 1;
  const weights = distributeStepWeights(maxMarks, itemCount);

  if (words.length === 0) {
    return {
      earnedMarks: 0,
      maxMarks,
      passed: false,
      trapTriggered: false,
      feedbackAr: 'اكتب النص الأول يا آسر عشان نراجعه على معايير التصحيح.',
      steps: [
        {
          labelAr: `الالتزام بالطول المناسب (${spec.minWords}+ كلمة)`,
          earned: 0,
          max: weights[0],
          passed: false,
        },
        ...spec.checklistItemsAr.map((item, idx) => ({
          labelAr: item.labelAr,
          earned: 0,
          max: weights[idx + 1],
          passed: false,
        })),
      ],
      modelAnswerAr: spec.modelAnswerAr,
    };
  }

  const lengthOk =
    words.length >= spec.minWords && (!spec.maxWords || words.length <= spec.maxWords + 25);

  const steps: StepBreakdown[] = [
    {
      labelAr: `الالتزام بالطول المناسب (${spec.minWords}+ كلمة)`,
      earned: lengthOk ? weights[0] : 0,
      max: weights[0],
      passed: lengthOk,
      noteAr: `كتبت ${words.length} كلمة`,
    },
    ...spec.checklistItemsAr.map((item, idx) => {
      const hit = item.keywords.some((kw) => containsSemanticToken(trimmed, kw));
      const itemMax = weights[idx + 1];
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
  mechanics: 'خامساً وسادساً: الخط والإملاء',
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
        const keywords = q.acceptedKeywords || [];
        const wordsCount = text.split(/\s+/).filter(Boolean).length;

        if (q.kind === 'essay') {
          const minW = q.minWords || 12;
          const matched = keywords.filter((kw) => containsSemanticToken(text, kw));
          const kwRatio = keywords.length > 0 ? matched.length / keywords.length : 0;
          if (wordsCount >= minW && kwRatio >= 0.5) {
            earned = q.marks;
          } else if (wordsCount >= Math.ceil(minW * 0.5) && matched.length >= 1) {
            earned = roundHalf(q.marks * 0.6);
          } else if (matched.length >= 1) {
            earned = Math.min(q.marks, Math.max(0.5, roundHalf(q.marks * 0.3)));
          }
        } else {
          earned = gradeWrittenShortAnswer(
            text,
            q.marks,
            keywords,
            q.acceptedKeywordGroups,
            q.strictOrthography,
            q.forbiddenTrapTokens,
          );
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
