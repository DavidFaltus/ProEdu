import { collection, getDocs, query, orderBy, limit, where } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { UserProfile, PracticeSubtopic } from '../types';
import { getSubtopics } from './practiceService';

export type NormalizedPracticeSubject = 'Matematika' | 'Čeština';

export interface StudentPracticeAttempt {
  id: string;
  studentId: string;
  subtopicId: string;
  subtopicTitle: string;
  subject: NormalizedPracticeSubject;
  score: number;
  totalQuestions: number;
  percentage: number;
  createdAt: Date;
}

export type StudentTestAttempt = StudentPracticeAttempt;

export interface ActivePracticeSummary {
  id: string;
  studentId: string;
  subtopicId: string;
  subtopicTitle: string;
  subject: NormalizedPracticeSubject;
  answeredCount: number;
  correctCount: number;
  totalCount: number;
  updatedAt: Date;
}

export interface StudentProgressItem {
  uid: string;
  name: string;
  email: string;
  role: string;
  photoURL?: string;
  avatarEmoji?: string;
  avatarBgColor?: string;
  createdAt?: Date;
  enrolledCourseIds?: string[];
  courseId?: string;
  totalAttempts: number;
  averagePercentage: number;
  totalQuestions: number;
  totalScore: number;
  lastPracticeAt: Date | null;
  lastActivityAt: Date | null;
  isActive: boolean;
  mathAttemptsCount: number;
  czechAttemptsCount: number;
  attempts: StudentPracticeAttempt[];
  activeSessions: ActivePracticeSummary[];
  inProgressQuestionsCount: number;
}

export type StudentProgressSummary = StudentProgressItem;

function stripDiacriticsLower(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Normalizuje název předmětu do jednotného formátu 'Matematika' | 'Čeština'.
 */
export function normalizePracticeSubject(
  raw?: string,
  fallbackTitle?: string
): NormalizedPracticeSubject {
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const ascii = stripDiacriticsLower(raw);
    if (
      ascii === 'cj' ||
      ascii === 'cjl' ||
      ascii.includes('cest') ||
      ascii.includes('cesk') ||
      ascii.includes('czech') ||
      ascii.includes('jazyk')
    ) {
      return 'Čeština';
    }
    if (
      ascii === 'm' ||
      ascii === 'ma' ||
      ascii === 'mat' ||
      ascii.includes('mat')
    ) {
      return 'Matematika';
    }
  }

  if (typeof fallbackTitle === 'string' && fallbackTitle.trim().length > 0) {
    const fallbackAscii = stripDiacriticsLower(fallbackTitle);
    if (
      fallbackAscii.includes('cest') ||
      fallbackAscii.includes('cesk') ||
      fallbackAscii.includes('czech') ||
      fallbackAscii.includes('pravopis')
    ) {
      return 'Čeština';
    }
    if (fallbackAscii.includes('mat')) {
      return 'Matematika';
    }
  }

  return 'Čeština';
}

/**
 * Bezpečně převede Firestore Timestamp / serializovaný timestamp / ISO string / Date na Date.
 */
export function parseFirestoreDate(value: any): Date | null {
  if (!value) return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (typeof value?.toDate === 'function') {
    try {
      const converted = value.toDate();
      return converted instanceof Date && !Number.isNaN(converted.getTime()) ? converted : null;
    } catch {
      return null;
    }
  }

  if (typeof value?.seconds === 'number' && Number.isFinite(value.seconds)) {
    return new Date(value.seconds * 1000);
  }

  if (typeof value?._seconds === 'number' && Number.isFinite(value._seconds)) {
    return new Date(value._seconds * 1000);
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  return null;
}

export function parseTestAttempt(
  docId: string,
  data: any,
  subtopicsMap: Map<string, PracticeSubtopic>
): StudentPracticeAttempt | null {
  if (!data || typeof data !== 'object') return null;

  try {
    let subtopicId =
      (typeof data.subtopicId === 'string' && data.subtopicId.trim()) ||
      (typeof data.topic === 'string' && data.topic.trim()) ||
      '';
    let score: number | undefined = isFiniteNumber(data.score) ? data.score : undefined;
    let totalQuestions: number | undefined = isFiniteNumber(data.totalQuestions)
      ? data.totalQuestions
      : undefined;
    let percentage: number | undefined = isFiniteNumber(data.percentage)
      ? data.percentage
      : undefined;
    let subjectRaw =
      (typeof data.subjectId === 'string' && data.subjectId.trim()) ||
      (typeof data.subject === 'string' && data.subject.trim()) ||
      '';

    if (typeof data.description === 'string' && data.description.trim().length > 0) {
      try {
        const parsed = JSON.parse(data.description);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.subtopicId === 'string' && parsed.subtopicId.trim()) {
            subtopicId = parsed.subtopicId.trim();
          }
          if (isFiniteNumber(parsed.score) && (score === undefined || (score === 0 && parsed.score > 0))) {
            score = parsed.score;
          }
          if (
            isFiniteNumber(parsed.totalQuestions) &&
            (totalQuestions === undefined || (totalQuestions === 0 && parsed.totalQuestions > 0))
          ) {
            totalQuestions = parsed.totalQuestions;
          }
          if (
            isFiniteNumber(parsed.percentage) &&
            (percentage === undefined || (percentage === 0 && parsed.percentage > 0))
          ) {
            percentage = parsed.percentage;
          }
          if (!subjectRaw && typeof parsed.subjectId === 'string' && parsed.subjectId.trim()) {
            subjectRaw = parsed.subjectId.trim();
          }
          if (!subjectRaw && typeof parsed.subject === 'string' && parsed.subject.trim()) {
            subjectRaw = parsed.subject.trim();
          }
        }
      } catch {
        // description was not a JSON string
      }
    }

    if (
      (totalQuestions === undefined || totalQuestions === 0) &&
      Array.isArray(data.questions) &&
      data.questions.length > 0
    ) {
      const validQuestions = data.questions.filter((q: any) => q && typeof q === 'object');
      if (validQuestions.length > 0) {
        totalQuestions = validQuestions.length;
        if (score === undefined || score === 0) {
          score = validQuestions.reduce((sum: number, q: any) => {
            if (isFiniteNumber(q.selfScore)) return sum + q.selfScore;
            const isCorrect = q.isCorrect !== undefined ? Boolean(q.isCorrect) : Boolean(q.correct);
            return sum + (isCorrect ? 1 : 0);
          }, 0);
        }
      }
    }

    const finalScore = Math.max(0, score ?? 0);
    const finalTotalQuestions = Math.max(0, totalQuestions ?? 0) || finalScore;
    const computedPercentage =
      finalTotalQuestions > 0 ? Math.round((finalScore / finalTotalQuestions) * 100) : 0;
    const finalPercentage =
      percentage !== undefined && (percentage > 0 || finalScore === 0)
        ? Math.round(percentage)
        : computedPercentage;

    const subtopic = subtopicId ? subtopicsMap.get(subtopicId) : undefined;
    const titleFallback =
      typeof data.title === 'string'
        ? data.title.replace(/^Procvičování\s*\(\d+%\)/, '').trim()
        : '';
    const subtopicTitle = subtopic?.title || titleFallback || subtopicId || 'Procvičování';
    const resolvedSubject = normalizePracticeSubject(
      subjectRaw || subtopic?.subjectId,
      subtopicTitle
    );

    const studentId =
      (typeof data.studentId === 'string' && data.studentId.trim()) ||
      (typeof data.userId === 'string' && data.userId.trim()) ||
      (typeof data.createdBy === 'string' && data.createdBy.trim()) ||
      '';

    const createdAt =
      parseFirestoreDate(data.createdAt) ??
      parseFirestoreDate(data.completedAt) ??
      parseFirestoreDate(data.updatedAt) ??
      new Date();

    return {
      id: docId,
      studentId,
      subtopicId,
      subtopicTitle,
      subject: resolvedSubject,
      score: Math.round(finalScore * 10) / 10,
      totalQuestions: finalTotalQuestions,
      percentage: Math.min(100, Math.max(0, finalPercentage)),
      createdAt
    };
  } catch (err) {
    console.warn('Error parsing test attempt doc:', docId, err);
    return null;
  }
}

export function parseActivePracticeSession(
  docId: string,
  data: any,
  subtopicsMap: Map<string, PracticeSubtopic>
): ActivePracticeSummary | null {
  if (!data || typeof data !== 'object') return null;

  try {
    const studentId =
      (typeof data.studentId === 'string' && data.studentId.trim()) ||
      (typeof data.userId === 'string' && data.userId.trim()) ||
      (typeof data.createdBy === 'string' && data.createdBy.trim()) ||
      '';
    if (!studentId) return null;

    const subtopicId = typeof data.subtopicId === 'string' ? data.subtopicId.trim() : '';

    let mapAnsweredCount = 0;
    let rawCorrectCount = 0;

    if (data.answersMap && typeof data.answersMap === 'object' && !Array.isArray(data.answersMap)) {
      const entries = Object.values(data.answersMap).filter(
        (item): item is Record<string, any> => Boolean(item && typeof item === 'object')
      );
      const submittedEntries = entries.filter(
        (item) =>
          item.isSubmitted === true ||
          (item.isSubmitted === undefined &&
            (typeof item.isCorrect === 'boolean' || isFiniteNumber(item.selfScore)))
      );
      mapAnsweredCount = submittedEntries.length;
      rawCorrectCount = submittedEntries.reduce((sum, item) => {
        if (isFiniteNumber(item.selfScore)) return sum + item.selfScore;
        return sum + (item.isCorrect ? 1 : 0);
      }, 0);
    }

    const fallbackAnsweredCount = isFiniteNumber(data.answeredCount)
      ? Math.max(0, Math.floor(data.answeredCount))
      : 0;
    const answeredCount = mapAnsweredCount > 0 ? mapAnsweredCount : fallbackAnsweredCount;

    // Přeskočíme prázdné rozpracované relace bez jediné zodpovězené otázky
    if (answeredCount <= 0) return null;

    const numericTotalCount = isFiniteNumber(data.totalCount)
      ? Math.max(0, Math.floor(data.totalCount))
      : 0;
    const questionIdsLength = Array.isArray(data.questionIds) ? data.questionIds.length : 0;
    const totalCount = Math.max(answeredCount, numericTotalCount, questionIdsLength);

    const subtopic = subtopicId ? subtopicsMap.get(subtopicId) : undefined;
    const subtopicTitle =
      subtopic?.title ||
      (typeof data.subtopicTitle === 'string' && data.subtopicTitle.trim()) ||
      subtopicId ||
      'Procvičování';
    const subjectRaw =
      (typeof data.subjectId === 'string' && data.subjectId.trim()) ||
      (typeof data.subject === 'string' && data.subject.trim()) ||
      subtopic?.subjectId;
    const subject = normalizePracticeSubject(subjectRaw, subtopicTitle);

    const updatedAt =
      parseFirestoreDate(data.updatedAt) ??
      parseFirestoreDate(data.createdAt) ??
      new Date();

    return {
      id: docId,
      studentId,
      subtopicId,
      subtopicTitle,
      subject,
      answeredCount,
      correctCount: Math.round(rawCorrectCount * 10) / 10,
      totalCount,
      updatedAt
    };
  } catch (err) {
    console.warn('Error parsing active practice session doc:', docId, err);
    return null;
  }
}

export function buildStudentProgressMetrics(
  attemptsInput: StudentPracticeAttempt[],
  activeSessionsInput: ActivePracticeSummary[]
): Pick<
  StudentProgressItem,
  | 'totalAttempts'
  | 'averagePercentage'
  | 'totalQuestions'
  | 'totalScore'
  | 'lastPracticeAt'
  | 'lastActivityAt'
  | 'isActive'
  | 'mathAttemptsCount'
  | 'czechAttemptsCount'
  | 'attempts'
  | 'activeSessions'
  | 'inProgressQuestionsCount'
> {
  const attempts = [...attemptsInput].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const activeSessions = [...activeSessionsInput].sort(
    (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()
  );

  const totalAttempts = attempts.length;
  const totalScore = Math.round(attempts.reduce((acc, a) => acc + a.score, 0) * 10) / 10;
  const totalQuestions = attempts.reduce((acc, a) => acc + a.totalQuestions, 0);
  const averagePercentage =
    totalAttempts > 0
      ? Math.round(attempts.reduce((acc, a) => acc + a.percentage, 0) / totalAttempts)
      : 0;

  const mathAttemptsCount = attempts.filter(
    (a) => normalizePracticeSubject(a.subject, a.subtopicTitle) === 'Matematika'
  ).length;
  const czechAttemptsCount = attempts.filter(
    (a) => normalizePracticeSubject(a.subject, a.subtopicTitle) === 'Čeština'
  ).length;

  const inProgressQuestionsCount = activeSessions.reduce((acc, s) => acc + s.answeredCount, 0);
  const lastPracticeAt = attempts.length > 0 ? attempts[0].createdAt : null;
  const latestActiveAt = activeSessions.length > 0 ? activeSessions[0].updatedAt : null;

  let lastActivityAt: Date | null = lastPracticeAt;
  if (latestActiveAt && (!lastActivityAt || latestActiveAt.getTime() > lastActivityAt.getTime())) {
    lastActivityAt = latestActiveAt;
  }

  const isActive = totalAttempts > 0 || inProgressQuestionsCount > 0;

  return {
    totalAttempts,
    averagePercentage,
    totalQuestions,
    totalScore,
    lastPracticeAt,
    lastActivityAt,
    isActive,
    mathAttemptsCount,
    czechAttemptsCount,
    attempts,
    activeSessions,
    inProgressQuestionsCount
  };
}

let studentsProgressCache: { data: StudentProgressItem[] | null; expiresAt: number } = {
  data: null,
  expiresAt: 0,
};

export function invalidateStudentsProgressCache(): void {
  studentsProgressCache.data = null;
  studentsProgressCache.expiresAt = 0;
}

/**
 * Načte studenty a k nim přiřadí jejich historii, statistiky i rozpracovaná procvičování (s 60s cache).
 */
export async function getStudentsProgressList(options?: {
  maxStudents?: number;
  maxTests?: number;
  maxActiveSessions?: number;
  forceRefresh?: boolean;
}): Promise<StudentProgressItem[]> {
  try {
    const now = Date.now();
    if (!options?.forceRefresh && studentsProgressCache.data && studentsProgressCache.expiresAt > now) {
      return studentsProgressCache.data;
    }

    const maxStudents = options?.maxStudents ? Math.max(25, options.maxStudents) : 2000;
    const maxTests = options?.maxTests ? Math.max(100, options.maxTests) : 2500;
    const maxActiveSessions = options?.maxActiveSessions
      ? Math.max(100, options.maxActiveSessions)
      : 2000;

    // 1. Paralelně načteme uživatele, podtémata, dokončené testy i rozpracovaná procvičování
    const [usersSnap, subtopicsList, testsSnap, activeSessionsSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(maxStudents))),
      getSubtopics(),
      getDocs(query(collection(db, 'tests'), orderBy('createdAt', 'desc'), limit(maxTests))).catch(
        async () => {
          // Fallback pokud není vytvořen index na createdAt
          return getDocs(query(collection(db, 'tests'), limit(maxTests)));
        }
      ),
      getDocs(query(collection(db, 'activePracticeSessions'), limit(maxActiveSessions))).catch(
        (err) => {
          console.warn('Could not load activePracticeSessions for teacher overview:', err);
          return null;
        }
      )
    ]);

    // Namapujeme podtémata pro rychlý lookup
    const subtopicsMap = new Map<string, PracticeSubtopic>();
    subtopicsList.forEach(s => subtopicsMap.set(s.id, s));

    // 2. Naparsujeme všechny dokončené pokusy o procvičování
    const attemptsByStudent = new Map<string, StudentPracticeAttempt[]>();

    testsSnap.docs.forEach(docSnap => {
      const data = docSnap.data();
      const attempt = parseTestAttempt(docSnap.id, data, subtopicsMap);
      if (!attempt || !attempt.studentId) return;

      const current = attemptsByStudent.get(attempt.studentId) || [];
      current.push(attempt);
      attemptsByStudent.set(attempt.studentId, current);
    });

    // 2b. Naparsujeme rozpracovaná procvičování
    const activeSessionsByStudent = new Map<string, ActivePracticeSummary[]>();

    if (activeSessionsSnap) {
      activeSessionsSnap.docs.forEach(docSnap => {
        const data = docSnap.data();
        const summary = parseActivePracticeSession(docSnap.id, data, subtopicsMap);
        if (!summary || !summary.studentId) return;

        const current = activeSessionsByStudent.get(summary.studentId) || [];
        current.push(summary);
        activeSessionsByStudent.set(summary.studentId, current);
      });
    }

    // 3. Zpracujeme studenty (role != 'teacher')
    const students: StudentProgressItem[] = [];

    usersSnap.docs.forEach(docSnap => {
      const userData = docSnap.data() as UserProfile;
      // Filtrujeme pouze studenty (vynecháme učitele)
      if (userData.role === 'teacher') return;

      const studentId = docSnap.id;
      const studentAttempts = attemptsByStudent.get(studentId) || [];
      const studentActiveSessions = activeSessionsByStudent.get(studentId) || [];

      const metrics = buildStudentProgressMetrics(studentAttempts, studentActiveSessions);
      const studentCreatedAt = parseFirestoreDate(userData.createdAt) ?? undefined;

      students.push({
        uid: studentId,
        name: userData.name || 'Student bez jména',
        email: userData.email || '',
        role: userData.role || 'free',
        photoURL: userData.photoURL,
        avatarEmoji: userData.avatarEmoji,
        avatarBgColor: userData.avatarBgColor,
        createdAt: studentCreatedAt,
        enrolledCourseIds: userData.enrolledCourseIds || [],
        courseId: userData.courseId,
        ...metrics
      });
    });

    // Seřadíme studenty: nejprve ti s nejnovější aktivitou (dokončenou i rozpracovanou), poté abecedně
    students.sort((a, b) => {
      if (a.lastActivityAt && b.lastActivityAt) {
        return b.lastActivityAt.getTime() - a.lastActivityAt.getTime();
      }
      if (a.lastActivityAt) return -1;
      if (b.lastActivityAt) return 1;
      return a.name.localeCompare(b.name, 'cs');
    });

    studentsProgressCache = {
      data: students,
      expiresAt: Date.now() + 60 * 1000,
    };

    return students;
  } catch (error) {
    console.error('Error fetching students progress list:', error);
    throw error;
  }
}

/**
 * Načte kompletní historii dokončených testů a rozpracovaných cvičení pro konkrétního studenta
 * bez globálního limitu a bez vyloučení dokumentů chybějících pole `createdAt`.
 */
export async function getStudentDetailedProgress(studentId: string): Promise<{
  attempts: StudentTestAttempt[];
  activeSessions: ActivePracticeSummary[];
}> {
  if (!studentId) {
    return { attempts: [], activeSessions: [] };
  }

  const [subtopicsList, testsSnap, activeSessionsSnap] = await Promise.all([
    getSubtopics(),
    getDocs(query(collection(db, 'tests'), where('studentId', '==', studentId))),
    getDocs(query(collection(db, 'activePracticeSessions'), where('studentId', '==', studentId))).catch(
      (err) => {
        console.warn('Could not load student activePracticeSessions:', studentId, err);
        return null;
      }
    )
  ]);

  const subtopicsMap = new Map<string, PracticeSubtopic>();
  subtopicsList.forEach(s => subtopicsMap.set(s.id, s));

  const attempts: StudentTestAttempt[] = [];
  testsSnap.docs.forEach(docSnap => {
    const parsed = parseTestAttempt(docSnap.id, docSnap.data(), subtopicsMap);
    if (parsed) {
      attempts.push(parsed);
    }
  });
  attempts.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  const activeSessions: ActivePracticeSummary[] = [];
  if (activeSessionsSnap) {
    activeSessionsSnap.docs.forEach(docSnap => {
      const parsed = parseActivePracticeSession(docSnap.id, docSnap.data(), subtopicsMap);
      if (parsed) {
        activeSessions.push(parsed);
      }
    });
  }
  activeSessions.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

  return { attempts, activeSessions };
}

/**
 * Aktualizace statusu/role a přiřazených kurzů studenta administrátorem.
 */
export async function updateStudentAccess(
  studentId: string,
  data: { role: string; enrolledCourseIds: string[] }
): Promise<{ success: boolean; role: string; enrolledCourseIds: string[]; courseId?: string | null }> {
  invalidateStudentsProgressCache();
  const safeCourseIds = Array.isArray(data.enrolledCourseIds)
    ? data.enrolledCourseIds.filter(id => typeof id === 'string' && id.trim().length > 0)
    : [];
  const safeRole = data.role || 'free';
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Pro úpravu oprávnění studenta musíte být přihlášen jako učitel.');
  }

  const res = await fetch(`/api/students/${encodeURIComponent(studentId)}/update-access`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ role: safeRole, enrolledCourseIds: safeCourseIds }),
  });

  const contentType = res.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await res.json().catch(() => null) : null;
  if (!res.ok) {
    throw new Error(payload?.error || 'Nepodařilo se aktualizovat oprávnění studenta na serveru.');
  }

  const finalCourseIds = Array.isArray(payload?.enrolledCourseIds) ? payload.enrolledCourseIds : safeCourseIds;
  const finalRole = payload?.role || safeRole;
  const primaryCourseId = payload?.courseId ?? (finalCourseIds.length > 0 ? finalCourseIds[0] : null);

  return {
    success: true,
    role: finalRole,
    enrolledCourseIds: finalCourseIds,
    courseId: primaryCourseId,
  };
}

/**
 * Trvale smaže studenta učitelem/adminem (z Firebase Auth i z Firestore)
 */
export async function deleteStudentByAdmin(studentId: string): Promise<{ success: boolean; message: string }> {
  invalidateStudentsProgressCache();
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Pro smazání studenta musíte být přihlášen jako učitel.');
  }

  const res = await fetch(`/api/students/${studentId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Server pro správu studentů je dočasně nedostupný.');
  }

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Nepodařilo se smazat studenta.');
  }

  return data;
}
