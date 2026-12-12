/**
 * Data model for CERMAT-style didactic tests (Český jazyk a literatura & Matematika).
 *
 * Covers all 7 official CERMAT task formats, shared parent contexts (reading passages,
 * tables, diagrams), user answers, evaluation results, persisted user attempts, and
 * math formula reference sheets.
 */

export type CermatSubject = 'cj' | 'ma';

export type CermatTestMode = 'exam' | 'training';

export type CermatQuestionType =
  | 'single_choice'
  | 'true_false_group'
  | 'matching'
  | 'ordering'
  | 'short_text_input'
  | 'open_math_step_by_step'
  | 'geometry_construction';

export type CermatOptionKey = 'A' | 'B' | 'C' | 'D' | 'E';

export interface CermatFootnote {
  marker: string;
  text: string;
}

/**
 * Shared parent context (e.g. "VÝCHOZÍ TEXT K ÚLOHÁM 1–5", shared table, or diagram)
 * referenced by one or more questions via `parentContextId`.
 */
export interface CermatParentContext {
  id: string;
  label: string;
  title?: string;
  /** Sanitized HTML content supporting paragraph markers like (1), (2), <strong>, <u>, tables. */
  htmlContent?: string;
  footnotes?: CermatFootnote[];
  /** Inline SVG markup (must be `<style>`-free and sanitized before rendering). */
  svgMarkup?: string;
  imageUrl?: string;
  imageCaption?: string;
  isIllustrativeImage?: boolean;
  questionNumbers: number[];
}

export interface CermatQuestionBase {
  id: string;
  number: number;
  displayNumber: string;
  parentContextId?: string;
  /** Supports KaTeX ($...$, $$...$$) and sanitized HTML. */
  prompt: string;
  /** Inline SVG markup (must be `<style>`-free and sanitized before rendering). */
  svgMarkup?: string;
  imageUrl?: string;
  imageCaption?: string;
  isIllustrativeImage?: boolean;
  maxPoints: number;
  topic?: string;
  /** Optional hint displayed ONLY in Training mode when the student explicitly clicks "Zobrazit nápovědu". Never exported to printouts. */
  hint?: string;
  solutionSteps: string[];
  solutionSummary?: string;
}

export interface CermatSingleChoiceOption {
  key: CermatOptionKey;
  text: string;
}

/** Type 1: Classic multiple-choice question with a single correct option (A–E). */
export interface CermatSingleChoiceQuestion extends CermatQuestionBase {
  type: 'single_choice';
  options: CermatSingleChoiceOption[];
  correctKey: CermatOptionKey;
}

export interface CermatTrueFalseStatement {
  id: string;
  subNumber: string;
  text: string;
  correct: boolean;
}

export interface CermatTrueFalseScoringRules {
  /** Maps count of correctly answered statements to earned points (e.g. { 4: 2, 3: 1 } or { 3: 4, 2: 2, 1: 1 }). */
  pointsByCorrectCount: Record<number, number>;
}

/** Type 2: Group of ANO / NE statements with CERMAT threshold scoring. */
export interface CermatTrueFalseGroupQuestion extends CermatQuestionBase {
  type: 'true_false_group';
  statements: CermatTrueFalseStatement[];
  scoringRules: CermatTrueFalseScoringRules;
}

export interface CermatMatchingChoice {
  key: string;
  text: string;
}

export interface CermatMatchingItem {
  id: string;
  subNumber: string;
  prompt: string;
  correctChoiceKey: string;
}

/** Type 3: Matching sub-items to labeled choices (A–E or A–F). */
export interface CermatMatchingQuestion extends CermatQuestionBase {
  type: 'matching';
  choices: CermatMatchingChoice[];
  items: CermatMatchingItem[];
  allowDuplicateChoices: boolean;
  /** Points per correctly matched item (defaults to 1). */
  pointsPerCorrect?: number;
}

export interface CermatOrderingBlock {
  key: string;
  text: string;
}

export interface CermatOrderingScoringRules {
  fullPoints: number;
  /** Optional partial scoring by count of correctly placed adjacent pairs. */
  adjacentPairPoints?: Record<number, number>;
}

/** Type 4: Reordering text or logic blocks (typically 6 blocks A–F) into the right sequence. */
export interface CermatOrderingQuestion extends CermatQuestionBase {
  type: 'ordering';
  blocks: CermatOrderingBlock[];
  correctOrder: string[];
  scoringRules?: CermatOrderingScoringRules;
}

export interface CermatShortTextField {
  id: string;
  subNumber?: string;
  label?: string;
  prefix?: string;
  suffix?: string;
  placeholder?: string;
  acceptedAnswers: string[];
  caseSensitive?: boolean;
  evaluationMode: 'text' | 'math';
}

export interface CermatShortTextScoringRules {
  pointsPerCorrect?: number;
  penaltyPerExtra?: number;
  penaltyPerMissing?: number;
  pointsByCorrectCount?: Record<number, number>;
}

/** Type 5: Short text or math input with one or more fields (ordered or unordered set). */
export interface CermatShortTextInputQuestion extends CermatQuestionBase {
  type: 'short_text_input';
  fields: CermatShortTextField[];
  unorderedSet?: boolean;
  scoringRules?: CermatShortTextScoringRules;
  showMathToolbar?: boolean;
}

export interface CermatOpenMathResultField {
  id: string;
  label: string;
  acceptedAnswers: string[];
  unit?: string;
  evaluationMode?: 'math' | 'text';
}

export interface CermatOpenMathIntermediateCheck {
  id: string;
  label: string;
  acceptedAnswers: string[];
  points: number;
}

export interface CermatOpenMathScoringRules {
  pointsPerResultField?: number;
  allRequiredForFullPoints?: boolean;
}

/** Type 6: Open mathematical problem with structured result fields, optional intermediate checks, and scratchpad notes. */
export interface CermatOpenMathStepByStepQuestion extends CermatQuestionBase {
  type: 'open_math_step_by_step';
  resultFields: CermatOpenMathResultField[];
  intermediateChecks?: CermatOpenMathIntermediateCheck[];
  allowNotesWorkspace?: boolean;
  scoringRules?: CermatOpenMathScoringRules;
}

export interface CermatGeometryControlSubquestion {
  prompt: string;
  inputType: 'single_choice' | 'number';
  options?: { key: string; text: string }[];
  correctKey?: string;
  acceptedAnswers?: string[];
  points: number;
}

export interface CermatGeometryRubricItem {
  id: string;
  criterion: string;
  points: number;
}

/** Type 7: Paper-and-compass geometry construction with printable diagram, optional auto-graded control subquestion, and self-assessment rubric. */
export interface CermatGeometryConstructionQuestion extends CermatQuestionBase {
  type: 'geometry_construction';
  instructions?: string;
  printableDiagramSvg?: string;
  solutionDiagramSvg?: string;
  controlSubquestion?: CermatGeometryControlSubquestion;
  selfAssessmentRubric: CermatGeometryRubricItem[];
}

export type CermatQuestion =
  | CermatSingleChoiceQuestion
  | CermatTrueFalseGroupQuestion
  | CermatMatchingQuestion
  | CermatOrderingQuestion
  | CermatShortTextInputQuestion
  | CermatOpenMathStepByStepQuestion
  | CermatGeometryConstructionQuestion;

export interface CermatTest {
  id: string;
  slug: string;
  title: string;
  subject: CermatSubject;
  year: number;
  termLabel: string;
  /** Official CERMAT task count (ČJ: 30, MA: 16). */
  officialQuestionCount: number;
  /** Official maximum score (typically 50). */
  maxPoints: number;
  /** Official duration in minutes (ČJ: 60, MA: 70). */
  timeLimitMinutes: number;
  description: string;
  isPublic: boolean;
  isHidden?: boolean;
  /** Test přístupný výhradně přes tajný odkaz (nezobrazuje se v katalogu /testy). */
  isLinkOnly?: boolean;
  /** Náhodný tajný token pro sdílený odkaz (vidí pouze učitel v administraci). */
  shareToken?: string;
  /** Skryje po odevzdání studentům výsledky, skóre i řešení (učitel vše vidí v administraci). */
  hideResultsForStudents?: boolean;
  /** Klientský příznak z katalogového API: uživatel nemá Premium přístup k otevření testu. */
  locked?: boolean;
  /** Počet úloh v testu vrácený v zamčeném náhledu (kde je pole questions záměrně prázdné). */
  questionCount?: number;
  parentContexts: CermatParentContext[];
  questions: CermatQuestion[];
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type CermatTestAccessStatus = 'ok' | 'locked' | 'auth_required' | 'not_found' | 'error';

export interface CermatTestAccessMeta {
  id: string;
  title: string;
  subject: CermatSubject;
  year: number;
  termLabel: string;
}

export interface CermatTestLoadResult {
  test: CermatTest | null;
  status: CermatTestAccessStatus;
  error?: string;
  testMeta?: CermatTestAccessMeta;
}

export interface CermatSingleChoiceAnswer {
  type: 'single_choice';
  selectedKey: string | null;
}

export interface CermatTrueFalseGroupAnswer {
  type: 'true_false_group';
  values: Record<string, boolean | null>;
}

export interface CermatMatchingAnswer {
  type: 'matching';
  matches: Record<string, string | null>;
}

export interface CermatOrderingAnswer {
  type: 'ordering';
  order: string[];
}

export interface CermatShortTextInputAnswer {
  type: 'short_text_input';
  values: Record<string, string>;
}

export interface CermatOpenMathStepByStepAnswer {
  type: 'open_math_step_by_step';
  results: Record<string, string>;
  intermediate?: Record<string, string>;
  notes?: string;
}

export interface CermatGeometryConstructionAnswer {
  type: 'geometry_construction';
  controlAnswer?: string;
  completedOnPaper?: boolean;
}

export type CermatUserAnswer =
  | CermatSingleChoiceAnswer
  | CermatTrueFalseGroupAnswer
  | CermatMatchingAnswer
  | CermatOrderingAnswer
  | CermatShortTextInputAnswer
  | CermatOpenMathStepByStepAnswer
  | CermatGeometryConstructionAnswer;

/** Maps geometry rubric criterion ID to whether the student achieved it. */
export type CermatSelfAssessment = Record<string, boolean>;

export type CermatQuestionStatus =
  | 'correct'
  | 'partial'
  | 'incorrect'
  | 'unanswered'
  | 'pending_self_assessment';

export interface CermatSubResult {
  isCorrect: boolean;
  userValue?: string;
  expectedValue?: string;
}

export interface CermatQuestionEvaluation {
  questionId: string;
  type: CermatQuestionType;
  earnedPoints: number;
  maxPoints: number;
  status: CermatQuestionStatus;
  subResults?: Record<string, CermatSubResult>;
  feedback?: string;
  requiresSelfAssessment?: boolean;
  autoPoints?: number;
  selfAssessedPoints?: number;
  /** Původní automaticky přidělené body před ruční úpravou učitelem. */
  autoEarnedPoints?: number;
  /** Ručně upravené body učitelem v administraci. */
  teacherAdjustedPoints?: number;
  /** Volitelná poznámka učitele k této konkrétní úloze. */
  teacherNote?: string;
}

export interface CermatTestEvaluation {
  testId: string;
  totalEarnedPoints: number;
  maxPoints: number;
  percentage: number;
  questionResults: Record<string, CermatQuestionEvaluation>;
  answeredCount: number;
  totalQuestions: number;
  hasPendingSelfAssessment: boolean;
}

export type CermatAttemptStatus = 'in_progress' | 'submitted';

export interface CermatUserAttempt {
  id: string;
  /** `'guest'` for unauthenticated localStorage attempts; Firebase Auth UID in Firestore. */
  uid: string;
  testId: string;
  subject: CermatSubject;
  mode: CermatTestMode;
  status: CermatAttemptStatus;
  answers: Record<string, CermatUserAnswer>;
  flaggedQuestionIds: string[];
  selfAssessments: Record<string, CermatSelfAssessment>;
  /** Question IDs checked immediately in training mode. */
  checkedQuestionIds?: string[];
  remainingSeconds: number;
  elapsedSeconds: number;
  score: number;
  maxScore: number;
  percentage: number;
  questionResults?: Record<string, CermatQuestionEvaluation>;
  /** True, pokud byl pokus odevzdán u testu se skrytými výsledky pro studenty. */
  resultsHidden?: boolean;
  /** Celková zpětná vazba / poznámka učitele k odevzdanému testu. */
  teacherFeedback?: string;
  teacherReviewedAt?: string;
  teacherReviewedBy?: string;
  teacherReviewedByName?: string;
  startedAt: string;
  updatedAt: string;
  submittedAt?: string;
  createdAt: string;
}

export interface AdminCermatAttemptSummary extends CermatUserAttempt {
  studentName: string;
  studentEmail: string;
  studentRole: string;
  testTitle: string;
  testTermLabel?: string;
  testHideResultsForStudents?: boolean;
}

export interface CermatFormulaItem {
  label: string;
  formula: string;
  note?: string;
}

export interface CermatFormulaSection {
  id: string;
  title: string;
  subtitle?: string;
  items: CermatFormulaItem[];
}
