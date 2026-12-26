export type ArabicBranch = 'nahw' | 'reading' | 'texts' | 'expression' | 'mechanics';

export type RubricAuthority = 'official' | 'practice-estimate';

export type WhiteboardBoxTone = 'sky' | 'red' | 'emerald' | 'amber';

export interface WhiteboardBox {
  id: string;
  labelAr: string;
  contentAr: string;
  subnoteAr?: string;
  tone: WhiteboardBoxTone;
  arrowToNext?: string;
}

export interface WhiteboardDiagramSpec {
  titleAr: string;
  subtitleAr: string;
  sentenceHighlightAr?: string;
  boxes: WhiteboardBox[];
  ruleSummaryAr: string;
}

export type WidgetType =
  | 'irab_stepper'
  | 'extract_passage'
  | 'correct_transform'
  | 'reading_poetry'
  | 'expression_rubric';

export interface IrabStepperSpec {
  type: 'irab_stepper';
  sentenceAr: string;
  targetWordAr: string;
  promptAr: string;
  functionOptions: string[];
  correctFunction: string;
  caseOptions: string[];
  correctCase: string;
  signOptions: string[];
  correctSign: string;
  trapFunction?: string;
  trapSign?: string;
  hintAr: string;
}

export interface ExtractPassageSpec {
  type: 'extract_passage';
  passageAr: string;
  promptAr: string;
  tokens: string[];
  correctTokens: string[];
  trapTokens?: string[];
  secondaryQuestionAr?: string;
  secondaryOptions?: string[];
  correctSecondary?: string;
  hintAr: string;
}

export interface CorrectTransformSpec {
  type: 'correct_transform';
  promptAr: string;
  originalSentenceAr: string;
  placeholderAr: string;
  acceptedAnswers: string[];
  keyTokensRequired: string[];
  forbiddenTrapTokens?: string[];
  strictOrthography?: boolean;
  modelAnswerAr: string;
  hintAr: string;
}

export interface ReadingPoetrySpec {
  type: 'reading_poetry';
  excerptTitleAr: string;
  excerptLinesAr: string[];
  mcqPromptAr: string;
  mcqOptions: string[];
  correctMcqIndex: number;
  writtenPromptAr: string;
  acceptedKeywords: string[];
  acceptedKeywordGroups?: string[][];
  modelWrittenAr: string;
  hintAr: string;
}

export interface ExpressionRubricSpec {
  type: 'expression_rubric';
  formatLabelAr: string;
  promptAr: string;
  minWords: number;
  maxWords?: number;
  checklistItemsAr: Array<{ id: string; labelAr: string; keywords: string[] }>;
  modelAnswerAr: string;
  hintAr: string;
}

export type ChallengeSpec =
  | IrabStepperSpec
  | ExtractPassageSpec
  | CorrectTransformSpec
  | ReadingPoetrySpec
  | ExpressionRubricSpec;

export interface ArchetypeVariant {
  id: string;
  isGuidingModel: boolean;
  sourceLabel: string;
  challenge: ChallengeSpec;
  trapFeedbackAr: string;
  correctFeedbackAr: string;
  whyWorksQuestionAr: string;
  whyWorksOptionsAr: string[];
  whyWorksCorrectIdx: number;
}

export interface ArabicArchetype {
  id: string;
  code: string;
  branch: ArabicBranch;
  branchAr: string;
  titleAr: string;
  titleEn: string;
  maxMarks: number;
  appearProbability: number;
  estHoursToMastery: number;
  authority: RubricAuthority;
  sourceModels: string;
  prerequisiteToolId: string;
  encompassedPrereqs: string[];
  audioFileRelPath: string;
  audioScriptAr: string;
  whiteboard: WhiteboardDiagramSpec;
  variants: ArchetypeVariant[];
}

export interface ToolUnlockMicroCheck {
  id: string;
  promptAr: string;
  options: string[];
  correctIndex: number;
  explanationAr: string;
}

export interface ToolUnlock {
  id: string;
  titleAr: string;
  titleEn: string;
  examMarkLinkAr: string;
  contrastTitleAr: string;
  wrongExampleAr: string;
  rightExampleAr: string;
  audioFileRelPath: string;
  audioScriptAr: string;
  whiteboard: WhiteboardDiagramSpec;
  microChecks: ToolUnlockMicroCheck[];
}

export interface StepBreakdown {
  labelAr: string;
  earned: number;
  max: number;
  passed: boolean;
  noteAr?: string;
}

export interface GradeResult {
  earnedMarks: number;
  maxMarks: number;
  passed: boolean;
  trapTriggered: boolean;
  feedbackAr: string;
  steps: StepBreakdown[];
  modelAnswerAr?: string;
  goldPhrasingAr?: string;
}

export type MirrorQuestionKind = 'mcq' | 'short' | 'essay';

export interface SealedMirrorQuestion {
  number: number;
  sectionKey: ArabicBranch;
  sectionTitleAr: string;
  archetypeId: string;
  kind: MirrorQuestionKind;
  contextTitleAr?: string;
  contextTextAr?: string;
  promptAr: string;
  marks: number;
  options?: string[];
  correctOptionIndex?: number;
  acceptedKeywords?: string[];
  acceptedKeywordGroups?: string[][];
  strictOrthography?: boolean;
  forbiddenTrapTokens?: string[];
  minWords?: number;
  modelAnswerAr: string;
}

export interface SealedMirrorExam {
  id: string;
  modelNumber: number;
  titleAr: string;
  titleEn: string;
  durationMinutes: number;
  totalMarks: number;
  authority: RubricAuthority;
  questions: SealedMirrorQuestion[];
}

export interface MirrorAnswerEntry {
  mcqIndex?: number;
  text?: string;
}

export interface MirrorQuestionGrade {
  questionNumber: number;
  archetypeId: string;
  sectionKey: ArabicBranch;
  earned: number;
  max: number;
  answered: boolean;
  modelAnswerAr: string;
}

export interface RoiRecommendation {
  archetypeId: string;
  titleAr: string;
  branchAr: string;
  missedMarks: number;
  maxMarks: number;
  roiScore: number;
  estHours: number;
}

export interface MirrorExamGradeReport {
  examId: string;
  examTitleAr: string;
  submittedAtISO: string;
  earnedMarks: number;
  totalMarks: number;
  percent: number;
  answeredCount: number;
  totalQuestions: number;
  sectionScores: Record<ArabicBranch, { labelAr: string; earned: number; max: number }>;
  questionGrades: MirrorQuestionGrade[];
  roiQueue: RoiRecommendation[];
}

export interface ArchetypeProgress {
  archetypeId: string;
  securedMarks: number;
  fadeLevel: 3 | 2 | 1 | 0;
  consecutiveFailures: number;
  parkedUntilISO?: string;
  gmAttempts: number;
  gmCorrect: number;
  cloneAttempts: number;
  cloneCorrect: number;
  independentClonePasses: number;
  lastPassedAtISO?: string;
  delayedCheckPassed: boolean;
  memorizationFlagged: boolean;
  competency: {
    conceptualPrereq: number;
    proceduralExecution: number;
    examArabicPhrasing: number;
  };
}
