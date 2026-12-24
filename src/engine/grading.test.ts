import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCHETYPES, ARCHETYPE_MAP } from '../data/archetypes';
import { SEALED_MIRRORS } from '../data/sealedMirrors';
import {
  gradeCorrectTransform,
  gradeExpressionRubric,
  gradeExtractPassage,
  gradeIrabStepper,
  gradeReadingPoetry,
  gradeSealedMirrorExam,
  normalizeArabic,
} from './grading';
import { computeRoiScore, detectMemorizationIllusion, rankArchetypesByRoi } from './roi';
import type {
  CorrectTransformSpec,
  ExpressionRubricSpec,
  ExtractPassageSpec,
  IrabStepperSpec,
  ReadingPoetrySpec,
} from '../types/curriculum';

test('all 18 archetypes sum strictly to 40.0 certificate marks and exclude Models 13-15', () => {
  assert.equal(ARCHETYPES.length, 18);
  const sum = Number(ARCHETYPES.reduce((acc, a) => acc + a.maxMarks, 0).toFixed(2));
  assert.equal(sum, 40.0);

  for (const a of ARCHETYPES) {
    assert.ok(!/Model(s)?\s+1[345]\b/.test(a.sourceModels), `${a.id} must not leak sealed models`);
    assert.ok(a.variants.length >= 2, `${a.id} must include both GM and unseen clone`);
    assert.ok(a.variants.some((v) => !v.isGuidingModel), `${a.id} must have an unseen clone`);
  }
});

test('all 3 Sealed Mirror Exams (Models 13, 14, 15) sum strictly to 40.0 marks across 27 questions', () => {
  assert.equal(SEALED_MIRRORS.length, 3);
  for (const exam of SEALED_MIRRORS) {
    assert.equal(exam.totalMarks, 40);
    assert.equal(exam.durationMinutes, 150);
    assert.equal(exam.questions.length, 27);
    const total = Number(exam.questions.reduce((s, q) => s + q.marks, 0).toFixed(2));
    assert.equal(total, 40.0, `${exam.id} question marks must sum strictly to 40.0`);
  }
});

test('blank Sealed Mirror Exam submission strictly scores 0 / 40 (0%)', () => {
  for (const exam of SEALED_MIRRORS) {
    const report = gradeSealedMirrorExam(exam, {});
    assert.equal(report.earnedMarks, 0, `${exam.id} blank earnedMarks must be 0`);
    assert.equal(report.totalMarks, 40);
    assert.equal(report.percent, 0);
    assert.equal(report.answeredCount, 0);
    assert.ok(report.roiQueue.length > 0, 'blank submit should populate ROI debrief queue');
  }
});

test('Arabic normalizer strips diacritics and normalizes alef/taa marbuta', () => {
  assert.equal(normalizeArabic('يا طَالِباً لِلْعِلْمِ، أَخْلِصْ!'), 'يا طالبا للعلم اخلص');
  assert.equal(normalizeArabic('المدرسة'), normalizeArabic('المدرسه'));
});

test('IrabStepper gives 0.5-mark partial credit and detects trap function', () => {
  const spec = ARCHETYPE_MAP.A01.variants[0].challenge as IrabStepperSpec;
  const full = gradeIrabStepper(
    spec,
    {
      fn: spec.correctFunction,
      grammaticalCase: spec.correctCase,
      sign: spec.correctSign,
    },
    2.5,
  );
  assert.equal(full.passed, true);
  assert.equal(full.earnedMarks, 2.5);

  const partial = gradeIrabStepper(
    spec,
    {
      fn: 'منادى مضاف',
      grammaticalCase: spec.correctCase,
      sign: spec.correctSign,
    },
    2.5,
  );
  assert.equal(partial.passed, false);
  assert.equal(partial.trapTriggered, true);
  assert.ok(partial.earnedMarks > 0 && partial.earnedMarks < 2.5);
});

test('ExtractPassage, CorrectTransform, ReadingPoetry, and ExpressionRubric grade deterministically', () => {
  const extSpec = ARCHETYPE_MAP.A02.variants[0].challenge as ExtractPassageSpec;
  const extOk = gradeExtractPassage(
    extSpec,
    { selectedToken: 'انتماؤهم', secondaryAnswer: 'مرفوع وعلامة رفعه الضمة' },
    2.0,
  );
  assert.equal(extOk.passed, true);
  assert.equal(extOk.earnedMarks, 2.0);

  const corrSpec = ARCHETYPE_MAP.A05.variants[0].challenge as CorrectTransformSpec;
  const corrOk = gradeCorrectTransform(corrSpec, 'أعجبني المصريون ولاؤهم لوطنهم', 1.5);
  assert.equal(corrOk.passed, true);
  assert.equal(corrOk.earnedMarks, 1.5);

  const readSpec = ARCHETYPE_MAP.A09.variants[0].challenge as ReadingPoetrySpec;
  const readOk = gradeReadingPoetry(
    readSpec,
    { mcqIndex: 0, writtenText: 'أسلوب أمر غرضه الدعاء وعلاقتها تعليل وتوكيد' },
    2.5,
  );
  assert.equal(readOk.passed, true);
  assert.equal(readOk.earnedMarks, 2.5);

  const exprSpec = ARCHETYPE_MAP.A14.variants[0].challenge as ExpressionRubricSpec;
  const exprBlank = gradeExpressionRubric(exprSpec, { text: '' }, 2.0);
  assert.equal(exprBlank.earnedMarks, 0);
  const exprOk = gradeExpressionRubric(
    exprSpec,
    {
      text: 'اسم المرسل إليه: صديقي العنوان: القاهرة ألف مبروك تفوقك ونجاحك الباهر اسم المرسل: زميلك العنوان: القاهرة',
    },
    2.0,
  );
  assert.equal(exprOk.passed, true);
  assert.equal(exprOk.earnedMarks, 2.0);
});

test('ROI ranking and Memorization Illusion detector work cleanly', () => {
  const roiHigh = computeRoiScore(3.0, 0, 0.99, 0.35);
  const roiLow = computeRoiScore(1.5, 1.0, 0.85, 0.4);
  assert.ok(roiHigh > roiLow);

  const ranked = rankArchetypesByRoi(ARCHETYPES, {});
  assert.equal(ranked.length, 18);
  assert.ok(ranked[0].roiScore >= ranked[ranked.length - 1].roiScore);

  assert.equal(
    detectMemorizationIllusion({
      archetypeId: 'A01',
      securedMarks: 0,
      fadeLevel: 2,
      consecutiveFailures: 1,
      gmAttempts: 2,
      gmCorrect: 2,
      cloneAttempts: 2,
      cloneCorrect: 0,
      independentClonePasses: 0,
      delayedCheckPassed: false,
      memorizationFlagged: false,
      competency: { conceptualPrereq: 0.5, proceduralExecution: 0.5, examArabicPhrasing: 0.5 },
    }),
    true,
  );
});
