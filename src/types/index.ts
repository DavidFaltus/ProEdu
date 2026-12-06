import { Timestamp } from 'firebase/firestore';

export type UserRole = 'student' | 'free' | 'premium' | 'course' | 'teacher';

export type Difficulty = 'Začátečník' | 'Středně pokročilý' | 'Pokročilý' | 'Lehká' | 'Střední' | 'Těžká';

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: Timestamp;
  focusAreas?: string[];
  photoURL?: string;
  streak?: number;
  lastPracticeDate?: Timestamp;
  gardenPlants?: number;
  avatarEmoji?: string;
  avatarBgColor?: string;
  focusSessionsHistory?: any[];
  lastViewedActivityAt?: Timestamp;
  // --- Ekonomika žolíků a monetizace ---
  jokers?: number;
  lastJokerResetDate?: string; // Formát YYYY-MM-DD
  dailyVideosWatched?: number;
  lastStreakPracticeDate?: string; // Formát YYYY-MM-DD pro streak
  lastDailyGrantDate?: string; // Formát YYYY-MM-DD pro denní příděl +5 žolíků
  referralCode?: string; // Kód doporučení
  referredBy?: string; // UID uživatele, který tohoto studenta pozval
  referralsCount?: number; // Počet úspěšně pozvaných přátel (max 5)
  surveyCompleted?: boolean; // Zda byl vyplněn dotazník "Odkud jste o nás slyšeli ?"
  surveyAnswer?: string; // Vybraná odpověď z dotazníku
  surveyAnswerCustom?: string; // Doplňující text při volbě "Jiné"
  surveySchool?: string; // Škola, na kterou student chodí
  surveyGrade?: string; // Ročník, do kterého student chodí
  enrolledCourseIds?: string[]; // Seznam ID kurzů, do kterých je student zapsán
  courseId?: string; // ID primárního kurzu (pokud má role === 'course')
  // --- Správa předplatného (Comgate & iÚčto) ---
  subscriptionStatus?: SubscriptionStatus;
  subscriptionPeriodEnd?: string; // ISO datum konce aktuálního fakturačního období
  subscriptionCancelledAt?: string | null; // ISO datum žádosti o zrušení
  subscriptionCancelReason?: string | null; // Důvod zrušení předplatného
  preferredPaymentMethod?: PaymentMethod; // Preferovaná platební metoda ('comgate')
  billingDetails?: BillingDetails; // Uložené fakturační údaje pro iÚčto
  emailVerified?: boolean; // Zda byl e-mail ověřen 6místným kódem
  hasRecurringPaymentMethod?: boolean; // Bezpečný příznak uložené platební metody pro opakované platby
  initRecurringTransId?: string; // Legacy interní Comgate transId (již se nevrací z session-bootstrap)
  recurringCancelled?: boolean; // Zda byla zrušena opakovaná platba
  recurringCancelledAt?: string | null; // ISO datum zrušení opakované platby
  premiumSince?: string;
  subscriptionExpiredAt?: string | null;
  iuctoCustomerId?: number | null; // ID odběratele v iÚčtu (spravuje pouze server)
  lastRecurringAttemptDate?: string; // YYYY-MM-DD posledního automatického stržení
  lastRecurringOrderId?: string | null; // ID poslední založené opakované objednávky
  lastRecurringPaymentFailed?: boolean; // Příznak PAST_DUE při selhání opakovaného stržení z karty
  lastRecurringFailureReason?: string | null; // Důvod zamítnutí opakované platby
  lastRecurringFailedAt?: string | null; // ISO datum posledního neúspěšného pokusu o stržení
  subscriptionGraceUntil?: string; // ISO datum konce 3denní ochranné lhůty při expiraci
  subscriptionExpiresAt?: string | null; // Legacy alias konce předplatného
}

export type QuestionType = 'choice' | 'open' | 'self_check'; // Výběr ze 4 možností | Volná odpověď | Self check (vlastní porovnání)

export interface PracticeQuestion {
  id: string;
  subjectId: string; // e.g. 'Matematika' | 'Čeština'
  topicId: string;
  subtopicId: string;
  type: QuestionType;
  question: string;
  options?: string[]; // 4 možnosti při výběru
  correctAnswer?: string; // Vynecháno před vyhodnocením na serveru; doplněno po odeslání odpovědi
  hint?: string;
  explanation?: string;
  difficulty?: 'Lehká' | 'Střední' | 'Těžká';
  order?: number;
  createdAt?: any;
  createdBy?: string;
  imageUrl?: string;
  svgContent?: string;
  solutionImageUrl?: string;
  solutionSvgContent?: string;
  caseSensitive?: boolean;
}

export interface StudyStep {
  title: string;
  content: string;
  imageUrl?: string;
  svgContent?: string;
  materialId?: string;
  fileUrl?: string;
  pdfUrl?: string;
  fileType?: string;
  originalName?: string;
  testQuestion?: string;
  testOptions?: string[];
  correctAnswer?: string;
  tutorTip?: string;
}

export interface SampleProblem {
  problem: string;
  options?: string[];
  correctAnswer?: string;
  explanation?: string;
  theoryImages?: Record<string, string>;
}

export interface PracticeConfig {
  easyCount?: number;
  mediumCount?: number;
  hardCount?: number;
  totalCount?: number;
}

export interface PracticeSubtopic {
  id: string;
  topicId: string;
  subjectId: string;
  title: string;
  description?: string;
  order?: number;
  isHidden?: boolean;
  hasStudyMaterial?: boolean;
  hasStudyContent?: boolean;
  isDemo?: boolean;
  svgUrl?: string | null; // např. '/api/materials/{id}/file' nebo externí link
  svgContent?: string | null; // Uložený kód SVG z konvertovaného PDF nebo SVG souboru
  materialId?: string | null;
  pairedMaterialId?: string | null;
  fileUrl?: string | null;
  pdfUrl?: string | null;
  downloadUrl?: string | null;
  thumbnailUrl?: string | null;
  fileType?: string | null;
  originalName?: string | null;
  studyTheory?: string;
  sampleProblem?: SampleProblem;
  studySteps?: StudyStep[];
  studyTips?: string; // Tip lektora & časté chyby
  questionCount?: number;
  practiceConfig?: PracticeConfig;
  createdAt?: any;
  createdBy?: string;
}

export interface PracticeTopic {
  id: string;
  subjectId: string;
  title: string;
  description?: string;
  shortDescription?: string;
  order?: number;
  isHidden?: boolean;
  subtopicCount?: number;
  createdAt?: any;
  createdBy?: string;
}

export interface PracticeSubject {
  id: string;
  title: string;
  description: string;
  icon?: string;
  gradient?: string;
  order?: number;
}

export interface PracticeAttemptAnswer {
  questionId: string;
  questionText: string;
  userAnswer: string;
  correctAnswer?: string;
  isCorrect: boolean;
  explanation?: string;
  timeSpentMs?: number;
  errorCode?: string;
  options?: string[];
  selfScore?: number;
}

export interface PracticeAttempt {
  id: string;
  studentId: string;
  subtopicId: string;
  topicId: string;
  subjectId: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  answers: Record<string, string>;
  detailedAnswers?: PracticeAttemptAnswer[];
  durationSeconds?: number;
  completedAt: any;
}

export interface ActivePracticeAnswerItem {
  userAnswer: string;
  selectedOptionIndex?: number;
  isCorrect: boolean;
  usedHint: boolean;
  isSubmitted: boolean;
  tutorFeedback?: string;
  selfScore?: number;
  selfEvaluation?: 'correct' | 'partial' | 'wrong';
  solutionRevealed?: boolean;
  correctAnswer?: string;
  explanation?: string;
  solutionImageUrl?: string | null;
  solutionSvgContent?: string | null;
}

export interface ActivePracticeSession {
  id?: string;
  studentId: string;
  subtopicId: string;
  topicId: string;
  subjectId: string;
  questionIds: string[];
  currentIndex: number;
  answersMap: Record<string, ActivePracticeAnswerItem>;
  answersByQuestionId?: Record<string, ActivePracticeAnswerItem>;
  openInputs?: Record<string, string>;
  showHintMap?: Record<string, boolean>;
  bookmarkedIndices?: number[];
  answeredCount: number;
  totalCount: number;
  updatedAt: any;
}

export type LiveLessonStatus = 'scheduled' | 'live' | 'completed' | 'cancelled';
export type VideoProvider = 'google_meet' | 'jitsi' | 'custom';
export type TargetAudience = 'all' | 'individual';

export interface LiveLesson {
  id?: string;
  title: string;
  description?: string;
  subject?: string;
  teacherId: string;
  teacherName: string;
  provider: VideoProvider;
  meetUrl: string;
  scheduledAt: Timestamp;
  durationMinutes: number;
  status: LiveLessonStatus;
  targetAudience: TargetAudience;
  studentIds?: string[];
  createdAt: Timestamp;
  updatedAt?: Timestamp;
}

export interface Course {
  id: string;
  title: string;
  description: string;
  subject?: string; // 'MA + ČJ' | 'Matematika' | 'Český jazyk'
  price?: number | string; // Číselná cena v Kč (např. 3990), zachována zpětná kompatibilita se stringem
  difficulty?: string; // e.g. 'Střední pokročilost (Cermat 9. třída)'
  schedule?: string; // e.g. 'Čtvrtek 17:00 - 18:30 (1x týdně, 90 min)'
  instructorName?: string; // e.g. 'Mgr. Jan Novák'
  startDate?: string; // e.g. '2026-10-01'
  endDate?: string; // e.g. '2027-04-10'
  syllabus?: string[]; // Seznam témat / osnova kurzu
  badge?: string; // e.g. 'Doporučeno • Nejoblíbenější'
  color?: string; // 'blue' | 'purple' | 'orange' | 'green' | 'rose'
  meetUrl?: string; // Google Meet odkaz
  teacherId?: string;
  studentIds?: string[];
  studentCount?: number;
  createdAt?: any;
  updatedAt?: any;
}

export type PaymentMethod = 'comgate';
export type OrderStatus = 'pending' | 'paid' | 'cancelled' | 'refunded';
export type SubscriptionStatus = 'active' | 'cancelled_at_period_end' | 'inactive' | 'expired';
export type IuctoSyncStatus = 'pending' | 'synced' | 'failed' | 'skipped_sandbox' | 'refunded';

export interface BillingAddress {
  street: string;
  city: string;
  zip: string;
  country?: string;
}

export interface BillingDetails extends BillingAddress {
  clientName: string;
  invoiceEmail: string;
  ico?: string;
  dic?: string;
}

export interface Order {
  id?: string;
  userId: string;
  userEmail: string;
  clientName: string;
  billingAddress: BillingAddress;
  invoiceEmail: string;
  ico?: string;
  dic?: string;
  amount: number;
  currency: string;
  planId: string;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  termsAccepted: boolean;
  newsletterConsent: boolean;
  variableSymbol: string;
  spaydString?: string;
  comgateTransId?: string;
  comgateRedirectUrl?: string;
  initRecurringTransId?: string | null;
  isInitialRecurring?: boolean;
  isRecurringRenewal?: boolean;
  isSandbox?: boolean;
  iuctoInvoiceId?: string;
  iuctoInvoiceNumber?: string;
  iuctoPaymentId?: string;
  iuctoCreditNoteId?: string;
  iuctoCreditNoteNumber?: string;
  iuctoCreditNoteShareUrl?: string;
  iuctoSyncStatus?: IuctoSyncStatus;
  iuctoError?: string | null;
  iuctoSyncedAt?: string;
  iuctoPdfUrl?: string;
  paidAt?: any;
  refundedAt?: any;
  createdAt: any;
  updatedAt?: any;
}

export type TodoType =
  | 'practice'
  | 'test'
  | 'material'
  | 'custom'
  | 'course_lesson'
  | 'course_material'
  | 'course_practice';

export interface TodoItem {
  id: string;
  studentId: string;
  title: string;
  type: TodoType;
  completed: boolean;
  addedBy: string;
  createdAt: any;
  dueDate?: any;
  completedAt?: any;
  assignedTestId?: string;
  referenceId?: string;
  subjectId?: string;
  topicId?: string;
  planId?: string;
  repetitionIndex?: number;
  totalRepetitions?: number;
}

export type ScheduleIntervalMode = 'daily' | 'custom_interval' | 'weekdays';
export type ScheduleSequencingMode = 'blocks' | 'interleaved';
export type ScheduleCollisionStrategy = 'merge' | 'append_after';

export interface ScheduleSubtopicSelection {
  subtopicId: string;
  subtopicTitle: string;
  topicId: string;
  topicTitle?: string;
  subjectId: string;
  repetitions: number;
}

export interface ScheduleConfig {
  selections: ScheduleSubtopicSelection[];
  intervalMode: ScheduleIntervalMode;
  customIntervalDays: number; // e.g., 2 = every other day
  selectedWeekdays: number[]; // 0 = Sun, 1 = Mon, ..., 6 = Sat
  sequencingMode: ScheduleSequencingMode;
  dailyQuota: number; // exercises per scheduled day (1..5)
  startDate: Date;
  preferredHour: number; // default 16
  collisionStrategy: ScheduleCollisionStrategy;
}

export interface GeneratedScheduleItem {
  subtopicId: string;
  subtopicTitle: string;
  topicId: string;
  subjectId: string;
  title: string;
  dueDate: Date;
  repetitionIndex: number;
  totalRepetitions: number;
}

export type MaterialStatus = 'processing' | 'ready' | 'error';

export type MaterialType = 'worksheet' | 'summary' | 'cheatsheet';

export type MaterialGrade = '5' | '7' | '9' | 'all';

export interface LinkedSubtopicSummary {
  id: string;
  title: string;
  topicId: string;
  subjectId: string;
  stepsCount: number;
  questionCount: number;
}

export interface MaterialQuotaSummary {
  limit: number;
  used: number;
  remaining: number;
  unlockedMaterialIds: string[];
  courseExemptMaterialIds: string[];
  periodKey: string;
  periodEndsAt: string | null;
  unlimited: boolean;
}

export interface StudyProgressRecord {
  subtopicId: string;
  completedSteps: number[];
  verifiedAnswers: Record<number, string>;
  totalSteps?: number;
  updatedAt?: any;
}

export interface ExistingMaterialItem {
  id: string;
  title: string;
  subject: string;
  topic: string;
  topicId?: string | null;
  materialType?: MaterialType;
  grade?: MaterialGrade;
  hasExplicitGrade?: boolean;
  order?: number | null;
  isFreeSample?: boolean;
  isExamPrep?: boolean;
  canDownload?: boolean;
  linkedSubtopic?: LinkedSubtopicSummary | null;
  subtopicId?: string | null;
  svgUrl?: string | null;
  thumbnailUrl?: string | null;
  fileUrl?: string | null;
  pdfUrl?: string | null;
  downloadUrl?: string | null;
  svgContent?: string | null;
  studyTheory?: string;
  hasStudyMaterial: boolean;
  status?: MaterialStatus;
  errorMessage?: string;
  pageCount?: number;
  originalName?: string;
  fileType?: string;
  fileSize?: number;
  hiddenFromLibrary?: boolean;
  locked?: boolean;
  createdAt?: any;
  updatedAt?: any;
  createdBy?: string;
}

export * from './bugReport';
export * from './cermat';


