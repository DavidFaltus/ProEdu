import { 
  collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc, writeBatch,
  query, where, Timestamp 
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, auth, storage } from '../lib/firebase';
import { cacheManager } from '../lib/cacheManager';
import { 
  PracticeTopic, PracticeSubtopic, PracticeQuestion, PracticeAttempt, QuestionType, StudyStep, PracticeConfig,
  ExistingMaterialItem, MaterialStatus, MaterialType, MaterialGrade, MaterialQuotaSummary,
  ActivePracticeSession, ActivePracticeAnswerItem 
} from '../types';
export type { ExistingMaterialItem, MaterialStatus, MaterialType, MaterialGrade, MaterialQuotaSummary };
import { preprocessMathText, validateLatexSyntax } from '../utils/mathPreprocessor';
import { sanitizeSvg } from '../utils/svgUtils';
import { isSameOriginApiUrl, sanitizeSafeUrl } from '../utils/urlSecurity';

export const PREDEFINED_SUBJECTS = [
  {
    id: 'Matematika',
    title: 'Matematika',
    description: 'Čísla, rovnice, geometrie a prostorová představivost.',
    gradient: 'from-emerald-500 to-teal-600',
    icon: 'Calculator'
  },
  {
    id: 'Čeština',
    title: 'Český jazyk',
    description: 'Pravopis, gramatika, práce s textem a sloh.',
    gradient: 'from-rose-500 to-pink-600',
    icon: 'BookMarked'
  }
];

// Helper to get active authenticated teacher/user UID
function getEffectiveUserId(userId?: string): string {
  return auth.currentUser?.uid || userId || '';
}

function getCacheScope(): string {
  return auth.currentUser?.uid || 'guest';
}

async function isCurrentUserTeacher(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  try {
    const tokenResult = await user.getIdTokenResult();
    return tokenResult?.claims?.role === 'teacher';
  } catch {
    return false;
  }
}

async function getCachedPracticeCatalog() {
  return cacheManager.getOrFetch(
    `practice:catalog:${getCacheScope()}`,
    () => fetchPracticeCatalog(),
    5 * 60 * 1000
  );
}

async function getOptionalAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  try {
    const token = await user.getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

function createApiError(message: string, status: number, code?: string, extra?: Record<string, any>): Error {
  const err = new Error(message) as Error & { status?: number; code?: string; [k: string]: any };
  err.status = status;
  if (code) err.code = code;
  if (extra) Object.assign(err, extra);
  return err;
}

// -------------------------------------------------------------
// SECURE BACKEND PRACTICE & MATERIALS CATALOG APIs
// -------------------------------------------------------------

export function isGuestDemoSubtopic(
  subtopicId: string | null | undefined,
  catalog: { firstDemoSubtopicId?: string | null; demoSubtopicIds?: string[] } | null | undefined
): boolean {
  if (!subtopicId || !catalog) return false;
  if (Array.isArray(catalog.demoSubtopicIds) && catalog.demoSubtopicIds.includes(subtopicId)) {
    return true;
  }
  return Boolean(catalog.firstDemoSubtopicId && catalog.firstDemoSubtopicId === subtopicId);
}

export async function fetchPracticeCatalog(options?: {
  subject?: string;
  includeHidden?: boolean;
}): Promise<{
  topics: PracticeTopic[];
  subtopics: PracticeSubtopic[];
  firstDemoSubtopicId: string | null;
  demoSubtopicIds?: string[];
}> {
  const params = new URLSearchParams();
  if (options?.subject) params.set('subject', options.subject);
  if (options?.includeHidden) params.set('includeHidden', '1');
  const qs = params.toString();
  const url = `/api/practice/catalog${qs ? `?${qs}` : ''}`;

  const headers = await getOptionalAuthHeaders();
  const res = await fetch(url, { headers, credentials: 'include' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw createApiError(
      data.error || 'Nepodařilo se načíst katalog procvičování.',
      res.status,
      data.code,
      data
    );
  }
  return {
    topics: Array.isArray(data.topics) ? data.topics : [],
    subtopics: Array.isArray(data.subtopics) ? data.subtopics : [],
    firstDemoSubtopicId: typeof data.firstDemoSubtopicId === 'string' ? data.firstDemoSubtopicId : null,
    demoSubtopicIds: Array.isArray(data.demoSubtopicIds) ? data.demoSubtopicIds : [],
  };
}

export async function fetchStudySubtopic(subtopicId: string): Promise<{
  subtopic: PracticeSubtopic | null;
  forbidden?: boolean;
  status?: number;
}> {
  if (!subtopicId) return { subtopic: null };
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  if (!token) {
    return { subtopic: null, forbidden: true, status: 401 };
  }
  const res = await fetch(`/api/practice/study/${encodeURIComponent(subtopicId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401 || res.status === 403) {
    return { subtopic: null, forbidden: true, status: res.status };
  }
  if (res.status === 404) {
    return { subtopic: null, status: 404 };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw createApiError(
      data.error || 'Nepodařilo se načíst studijní materiály.',
      res.status,
      data.code,
      data
    );
  }
  return { subtopic: (data.subtopic || data) as PracticeSubtopic, status: 200 };
}

export async function fetchSubtopicQuestions(subtopicId: string): Promise<{
  questions: PracticeQuestion[];
  isDemo: boolean;
  guestRemaining?: number;
}> {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`/api/practice/subtopics/${encodeURIComponent(subtopicId)}/questions`, {
    headers,
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw createApiError(
      data.error || 'Nepodařilo se načíst otázky pro toto podtéma.',
      res.status,
      data.code,
      data
    );
  }
  return {
    questions: Array.isArray(data.questions) ? data.questions : [],
    isDemo: Boolean(data.isDemo),
    guestRemaining: typeof data.guestRemaining === 'number' ? data.guestRemaining : undefined,
  };
}

export async function checkPracticeAnswerApi(payload: {
  questionId: string;
  subtopicId: string;
  studentAnswer: string;
  selfCheckStatus?: 'correct' | 'partial' | 'wrong';
  sessionId?: string;
}): Promise<{
  isCorrect: boolean;
  pointsEarned: number;
  tutorFeedback?: string;
  correctAnswer?: string;
  explanation?: string;
  solutionImageUrl?: string | null;
  solutionSvgContent?: string | null;
  jokersRemaining?: number;
  guestRemaining?: number;
}> {
  const authHeaders = await getOptionalAuthHeaders();
  const res = await fetch('/api/practice/check-answer', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw createApiError(
      data.error || 'Nepodařilo se vyhodnotit odpověď.',
      res.status,
      data.code,
      data
    );
  }
  return data;
}

export async function revealPracticeSolutionApi(payload: {
  questionId: string;
  subtopicId: string;
  sessionId?: string;
}): Promise<{
  correctAnswer?: string;
  explanation?: string;
  solutionImageUrl?: string | null;
  solutionSvgContent?: string | null;
  jokersRemaining?: number;
  guestRemaining?: number;
}> {
  const authHeaders = await getOptionalAuthHeaders();
  const res = await fetch('/api/practice/reveal-solution', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw createApiError(
      data.error || 'Nepodařilo se zobrazit řešení.',
      res.status,
      data.code,
      data
    );
  }
  return data;
}

export async function finishPracticeSessionApi(payload: {
  subtopicId: string;
  topicId?: string;
  subjectId?: string;
  sessionId?: string;
  answers: Array<{
    questionId: string;
    userAnswer: string;
    isCorrect?: boolean;
    usedHint?: boolean;
    selfCheckStatus?: 'correct' | 'partial' | 'wrong';
    selfScore?: number;
    errorCode?: string | null;
    timeSpentMs?: number | null;
  }>;
  durationSeconds?: number;
}): Promise<{
  ok?: boolean;
  attemptId?: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  streak?: number;
}> {
  const currentUser = auth.currentUser;
  const initialToken = await currentUser?.getIdToken().catch(() => null);
  if (!initialToken) {
    throw createApiError('Pro uložení výsledku se musíte přihlásit.', 401, 'AUTH_REQUIRED');
  }

  const postFinish = async (token: string): Promise<Response> => {
    try {
      return await fetch('/api/practice/finish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
    } catch {
      throw createApiError(
        'Nepodařilo se spojit se serverem. Zkontroluj připojení k internetu a zkus výsledek uložit znovu.',
        0,
        'NETWORK_ERROR'
      );
    }
  };

  let res = await postFinish(initialToken);

  // Pokud server vrátil 401 (např. krátce expirovaný token), zkusíme jednou vynutit obnovení tokenu
  if (res.status === 401 && currentUser) {
    const refreshedToken = await currentUser.getIdToken(true).catch(() => null);
    if (refreshedToken && refreshedToken !== initialToken) {
      res = await postFinish(refreshedToken);
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const serverMessage =
      typeof data?.error === 'string' && data.error.trim().length > 0
        ? data.error.trim()
        : '';

    let fallbackMessage = 'Nepodařilo se uložit výsledek procvičování. Zkus to prosím znovu.';
    if (res.status === 401) {
      fallbackMessage = 'Tvé přihlášení vypršelo. Přihlas se prosím znovu a zkus výsledek uložit znovu.';
    } else if (res.status === 403) {
      fallbackMessage = 'Nemáš oprávnění uložit tento výsledek (nebo došly denní žolíky).';
    } else if (res.status === 429) {
      fallbackMessage = 'Příliš mnoho pokusů o uložení. Počkej prosím chvíli a zkus to znovu.';
    } else if (res.status >= 500) {
      fallbackMessage = 'Na serveru došlo k dočasné chybě při ukládání výsledku. Zkus to prosím za chvíli znovu.';
    }

    throw createApiError(
      serverMessage || fallbackMessage,
      res.status,
      data?.code,
      data && typeof data === 'object' ? data : undefined
    );
  }
  return data;
}

export async function fetchMaterialsCatalog(options?: {
  includeHidden?: boolean;
}): Promise<{ materials: ExistingMaterialItem[]; locked: boolean; quota?: MaterialQuotaSummary | null }> {
  const params = new URLSearchParams();
  if (options?.includeHidden) params.set('includeHidden', '1');
  const qs = params.toString();
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`/api/materials${qs ? `?${qs}` : ''}`, {
    headers,
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw createApiError(
      data.error || 'Nepodařilo se načíst katalog materiálů.',
      res.status,
      data.code,
      data
    );
  }
  const rawList: any[] = Array.isArray(data) ? data : (Array.isArray(data.materials) ? data.materials : []);
  const materials: ExistingMaterialItem[] = rawList.map(item => ({
    ...item,
    locked: Boolean(item.locked),
    canDownload: typeof item.canDownload === 'boolean' ? item.canDownload : !Boolean(item.locked || data.locked),
    hasStudyMaterial: item.hasStudyMaterial ?? true,
  }));
  return {
    materials,
    locked: Boolean(data.locked),
    quota: data.quota || null,
  };
}

export async function fetchMaterialQuota(): Promise<{
  quota: MaterialQuotaSummary;
  watermarkText: string | null;
}> {
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  if (!token) {
    throw createApiError('Pro načtení kvóty je nutné přihlášení.', 401, 'AUTH_REQUIRED');
  }
  const res = await fetch('/api/materials/quota', {
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw createApiError(
      data.error || 'Nepodařilo se načíst stav kvóty materiálů.',
      res.status,
      data.code,
      data
    );
  }
  return data;
}

export interface ExportAuthorizationResult {
  allowed: boolean;
  alreadyUnlocked: boolean;
  courseExempt: boolean;
  watermarkText: string | null;
  quota: MaterialQuotaSummary;
}

export async function authorizeMaterialExport(materialId: string): Promise<ExportAuthorizationResult> {
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  if (!token) {
    throw createApiError('Pro stažení nebo tisk materiálu je nutné přihlášení.', 401, 'AUTH_REQUIRED');
  }
  const res = await fetch(`/api/materials/${encodeURIComponent(materialId)}/export-authorize`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw createApiError(
      data.error || 'Nepodařilo se ověřit oprávnění ke stažení materiálu.',
      res.status,
      data.code,
      data
    );
  }
  return data;
}

export async function fetchProtectedMaterialResource(url: string): Promise<{
  blobUrl?: string;
  svgMarkup?: string;
  contentType: string;
}> {
  const isSameOriginProtected = isSameOriginApiUrl(url, '/api/materials/');
  const safeUrl = isSameOriginProtected ? url : sanitizeSafeUrl(url, { httpOnly: true });
  if (!safeUrl) {
    throw createApiError('Neplatná adresa studijního materiálu.', 400, 'INVALID_URL');
  }
  const headers = isSameOriginProtected ? await getOptionalAuthHeaders() : {};
  const res = await fetch(safeUrl, {
    headers,
    credentials: isSameOriginProtected ? 'include' : 'omit',
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw createApiError(
      errData.error || `Nepodařilo se načíst materiál (HTTP ${res.status}).`,
      res.status,
      errData.code,
      errData
    );
  }
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('image/svg+xml')) {
    const rawSvg = await res.text();
    const safeSvg = sanitizeSvg(rawSvg);
    const svgBlob = new Blob([safeSvg], { type: 'image/svg+xml;charset=utf-8' });
    return {
      blobUrl: URL.createObjectURL(svgBlob),
      svgMarkup: safeSvg,
      contentType,
    };
  }
  const blob = await res.blob();
  return {
    blobUrl: URL.createObjectURL(blob),
    contentType: contentType || blob.type || 'application/octet-stream',
  };
}

export async function downloadProtectedMaterialFile(material: ExistingMaterialItem): Promise<void> {
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  if (!token) {
    throw createApiError('Pro stažení materiálu je nutné přihlášení.', 401, 'AUTH_REQUIRED');
  }
  const targetUrl =
    material.downloadUrl ||
    `/api/materials/${encodeURIComponent(material.id)}/download`;
  if (!isSameOriginApiUrl(targetUrl, '/api/materials/')) {
    throw createApiError('Neplatná adresa pro stažení chráněného materiálu.', 400, 'INVALID_URL');
  }
  const res = await fetch(targetUrl, {
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw createApiError(
      errData.error || `Nepodařilo se stáhnout materiál (HTTP ${res.status}).`,
      res.status,
      errData.code,
      errData
    );
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const safeBaseName = String(material.title || material.originalName || 'material')
    .replace(/[^\w\sáčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ-]/gi, '')
    .trim() || 'material';

  let downloadBlob: Blob;
  let ext = '.pdf';
  if (contentType.includes('svg')) {
    const rawSvg = await res.text();
    const safeSvg = sanitizeSvg(rawSvg);
    downloadBlob = new Blob([safeSvg], { type: 'image/svg+xml;charset=utf-8' });
    ext = '.svg';
  } else {
    downloadBlob = await res.blob();
    if (contentType.includes('png')) ext = '.png';
    else if (contentType.includes('jpeg') || contentType.includes('jpg')) ext = '.jpg';
    else if (contentType.includes('webp')) ext = '.webp';
    else if (contentType.includes('pdf')) ext = '.pdf';
    else if (material.originalName && material.originalName.includes('.')) {
      ext = material.originalName.slice(material.originalName.lastIndexOf('.'));
    }
  }

  const blobUrl = URL.createObjectURL(downloadBlob);
  try {
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = safeBaseName.endsWith(ext) ? safeBaseName : `${safeBaseName}${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
  }
}

// -------------------------------------------------------------
// TOPICS API (Stored in `customTopics`)
// -------------------------------------------------------------

export async function getTopics(subjectId?: string): Promise<PracticeTopic[]> {
  try {
    const allTopics = await cacheManager.getOrFetch(`topics:all:${getCacheScope()}`, async () => {
      if (!(await isCurrentUserTeacher())) {
        const catalog = await getCachedPracticeCatalog();
        return catalog.topics;
      }
      try {
        const collRef = collection(db, 'customTopics');
        const snap = await getDocs(collRef);
        return snap.docs.map(d => {
          const data = d.data();
          return {
            id: d.id,
            title: data.title || data.name || 'Bez názvu',
            subjectId: normalizeSubjectName(data.subjectId || data.subject),
            description: data.description || '',
            shortDescription: data.shortDescription || '',
            order: typeof data.order === 'number' ? data.order : 0,
            isHidden: Boolean(data.isHidden),
            createdAt: data.createdAt,
            createdBy: data.createdBy
          } as PracticeTopic;
        });
      } catch {
        const catalog = await fetchPracticeCatalog({ includeHidden: true });
        return catalog.topics;
      }
    }, 10 * 60 * 1000);

    let topics = allTopics;
    if (subjectId) {
      const targetSubject = normalizeSubjectName(subjectId);
      topics = topics.filter(t => normalizeSubjectName(t.subjectId) === targetSubject);
    }

    return topics.sort((a, b) => {
      const orderA = typeof a.order === 'number' ? a.order : 0;
      const orderB = typeof b.order === 'number' ? b.order : 0;
      if (orderA !== orderB) return orderA - orderB;
      return (a.title || '').localeCompare(b.title || '');
    });
  } catch (error) {
    console.error('Error fetching topics:', error);
    return [];
  }
}

export async function getTopicById(topicId: string): Promise<PracticeTopic | null> {
  if (!topicId) return null;
  try {
    if (!(await isCurrentUserTeacher())) {
      const catalog = await getCachedPracticeCatalog();
      return catalog.topics.find((t) => t.id === topicId) || null;
    }
    const docRef = doc(db, 'customTopics', topicId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      id: snap.id,
      title: data.title || data.name || 'Téma',
      subjectId: normalizeSubjectName(data.subjectId || data.subject),
      description: data.description || '',
      shortDescription: data.shortDescription || '',
      order: typeof data.order === 'number' ? data.order : 0,
      isHidden: Boolean(data.isHidden),
      createdAt: data.createdAt,
      createdBy: data.createdBy
    };
  } catch (error) {
    console.error('Error fetching topic by ID:', error);
    return null;
  }
}

export async function saveTopic(topicData: Partial<PracticeTopic>, userId?: string): Promise<string> {
  const collRef = collection(db, 'customTopics');
  const now = Timestamp.now();
  const effectiveUserId = getEffectiveUserId(userId);
  const title = topicData.title?.trim() || 'Nové téma';
  const subjectId = normalizeSubjectName(topicData.subjectId);

  if (topicData.id) {
    const docRef = doc(db, 'customTopics', topicData.id);
    const updatePayload: Record<string, any> = {
      name: title,
      title: title,
      subjectId: subjectId,
      description: topicData.description?.trim() || '',
      shortDescription: (topicData.shortDescription || '').trim().slice(0, 300),
      updatedAt: now
    };
    if (typeof topicData.order === 'number') {
      updatePayload.order = topicData.order;
    }
    if (typeof topicData.isHidden === 'boolean') {
      updatePayload.isHidden = topicData.isHidden;
    }
    await updateDoc(docRef, updatePayload);
    cacheManager.invalidate('topics');
    return topicData.id;
  } else {
    let assignedOrder = topicData.order;
    if (typeof assignedOrder !== 'number') {
      // Find maximum order of topics in this subject to place at the end of the queue
      try {
        const q = query(collRef, where('subjectId', '==', subjectId));
        const snap = await getDocs(q);
        let maxOrder = 0;
        snap.forEach(d => {
          const val = d.data().order;
          if (typeof val === 'number' && val > maxOrder) {
            maxOrder = val;
          }
        });
        assignedOrder = Math.max(maxOrder, snap.size) + 1;
      } catch (err) {
        console.warn('Could not determine max order for topic, defaulting to 1:', err);
        assignedOrder = 1;
      }
    }

    const isHidden = typeof topicData.isHidden === 'boolean' ? topicData.isHidden : true;

    const newDoc = await addDoc(collRef, {
      name: title,
      title: title,
      subjectId: subjectId,
      description: topicData.description?.trim() || '',
      shortDescription: (topicData.shortDescription || '').trim().slice(0, 300),
      order: assignedOrder,
      isHidden,
      createdAt: now,
      createdBy: effectiveUserId
    });
    cacheManager.invalidate('topics');
    return newDoc.id;
  }
}

export async function setTopicVisibility(
  topicId: string,
  isHidden: boolean,
  subtopicIdsToUnhide?: string[],
  userId?: string
): Promise<void> {
  if (!topicId) return;
  const now = Timestamp.now();
  const docRef = doc(db, 'customTopics', topicId);
  await updateDoc(docRef, {
    isHidden,
    updatedAt: now
  });
  cacheManager.invalidate('topics');

  if (!isHidden && Array.isArray(subtopicIdsToUnhide) && subtopicIdsToUnhide.length > 0) {
    await Promise.all(
      subtopicIdsToUnhide.map(subId => saveSubtopic({ id: subId, isHidden: false }, userId))
    );
    cacheManager.invalidate('subtopics');
  }
}

/**
 * Updates the sort order for multiple topics in batches.
 */
export async function updateTopicsOrder(orderedTopics: { id: string; order: number }[]): Promise<void> {
  if (!orderedTopics || orderedTopics.length === 0) return;

  const now = Timestamp.now();
  const BATCH_SIZE = 450;
  for (let i = 0; i < orderedTopics.length; i += BATCH_SIZE) {
    const chunk = orderedTopics.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      if (!item.id) continue;
      const docRef = doc(db, 'customTopics', item.id);
      batch.update(docRef, {
        order: item.order,
        updatedAt: now
      });
    }
    await batch.commit();
  }

  cacheManager.invalidate('topics');
}

export async function deleteTopic(topicId: string): Promise<void> {
  // First delete associated subtopics and their questions
  const subtopics = await getSubtopics(topicId);
  for (const s of subtopics) {
    await deleteSubtopic(s.id);
  }

  await deleteDoc(doc(db, 'customTopics', topicId));
  cacheManager.invalidate('topics');
}

// -------------------------------------------------------------
// SUBTOPICS API (Stored in `practiceSubtopics`)
// -------------------------------------------------------------

export const PRACTICE_SUBTOPICS_COLLECTION = 'practiceSubtopics';

/**
 * Recursively removes all keys with `undefined` values from an object or array.
 * Required because Firestore `updateDoc` and `addDoc` throw errors if any field is `undefined`.
 */
export function removeUndefinedFields<T>(obj: T): T {
  if (obj === null || obj === undefined) {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(item => removeUndefinedFields(item)) as unknown as T;
  }
  if (typeof obj === 'object' && !(obj instanceof Timestamp)) {
    const cleaned: any = {};
    for (const [key, value] of Object.entries(obj)) {
      if (value !== undefined) {
        cleaned[key] = removeUndefinedFields(value);
      }
    }
    return cleaned;
  }
  return obj;
}

export function cleanStudyStep(s: Partial<StudyStep>): StudyStep {
  const step: StudyStep = {
    title: s.title?.trim() || 'Krok',
    content: s.content?.trim() || ''
  };
  const img = s.imageUrl?.trim();
  if (img) step.imageUrl = img;
  if (s.svgContent?.trim()) step.svgContent = s.svgContent.trim();
  if (s.materialId?.trim()) step.materialId = s.materialId.trim();
  if (s.fileUrl?.trim()) step.fileUrl = s.fileUrl.trim();
  if (s.pdfUrl?.trim()) step.pdfUrl = s.pdfUrl.trim();
  if (s.fileType?.trim()) step.fileType = s.fileType.trim();
  if (s.originalName?.trim()) step.originalName = s.originalName.trim();
  const tip = s.tutorTip?.trim();
  if (tip) step.tutorTip = tip;
  const question = s.testQuestion?.trim();
  if (question) step.testQuestion = question;
  if (Array.isArray(s.testOptions)) {
    const validOpts = s.testOptions.map(o => o?.trim() || '').filter(Boolean);
    if (validOpts.length > 0) {
      step.testOptions = validOpts;
    }
  }
  const ans = s.correctAnswer?.trim();
  if (ans) step.correctAnswer = ans;

  if (step.svgContent) {
    if (step.svgContent.length > 150000) {
      step.svgContent = '';
    } else if ((step.imageUrl || step.fileUrl) && step.svgContent.length > 50000) {
      step.svgContent = '';
    }
  }
  return step;
}

/** Normalizes subtopic attachment fields and enforces Firestore string size limits. */
function normalizeSubtopicMedia(source: Partial<PracticeSubtopic>) {
  const materialId = source.materialId?.trim() || null;
  const pdfUrl = source.pdfUrl?.trim() || null;
  const svgUrl = source.svgUrl?.trim() || null;
  const fileUrl = source.fileUrl?.trim() || pdfUrl || svgUrl || null;
  const downloadUrl = source.downloadUrl?.trim() || null;
  const rawThumb = source.thumbnailUrl?.trim() || null;
  const thumbnailUrl = rawThumb && rawThumb.length <= 2048 ? rawThumb : null;
  const fileType = source.fileType?.trim() || (pdfUrl ? 'application/pdf' : (svgUrl ? 'image/svg+xml' : null));
  const originalName = source.originalName?.trim() || null;

  let safeSvgContent = source.svgContent || null;
  if (safeSvgContent) {
    if (safeSvgContent.length > 200000) {
      safeSvgContent = null;
    } else if ((svgUrl || fileUrl) && safeSvgContent.length > 50000) {
      safeSvgContent = null;
    }
  }

  return {
    materialId,
    fileUrl,
    pdfUrl,
    downloadUrl,
    thumbnailUrl,
    fileType,
    originalName,
    svgUrl,
    svgContent: safeSvgContent
  };
}

export function cleanPracticeConfig(cfg?: any): PracticeConfig | null {
  if (!cfg || typeof cfg !== 'object') return null;
  const easy = typeof cfg.easyCount === 'number' && cfg.easyCount >= 0 ? Math.floor(cfg.easyCount) : 0;
  const med = typeof cfg.mediumCount === 'number' && cfg.mediumCount >= 0 ? Math.floor(cfg.mediumCount) : 0;
  const hard = typeof cfg.hardCount === 'number' && cfg.hardCount >= 0 ? Math.floor(cfg.hardCount) : 0;
  const total = easy + med + hard;
  return {
    easyCount: easy,
    mediumCount: med,
    hardCount: hard,
    totalCount: total
  };
}

export function normalizeSubtopicPayload(subtopicData: Partial<PracticeSubtopic>) {
  const title = subtopicData.title?.trim() || 'Nové podtéma';
  const topicId = subtopicData.topicId?.trim() || '';
  const subjectId = (subtopicData.subjectId as any) || 'Matematika';
  const description = subtopicData.description?.trim() || '';
  const order = typeof subtopicData.order === 'number' ? subtopicData.order : 0;
  const isHidden = typeof subtopicData.isHidden === 'boolean' ? subtopicData.isHidden : true;
  const studyTheory = subtopicData.studyTheory?.trim() || '';
  const studySteps = Array.isArray(subtopicData.studySteps)
    ? subtopicData.studySteps.map(cleanStudyStep)
    : [];
  const sampleProblem = subtopicData.sampleProblem || null;
  const media = normalizeSubtopicMedia(subtopicData);
  const pairedMaterialId =
    typeof subtopicData.pairedMaterialId === 'string' && subtopicData.pairedMaterialId.trim()
      ? subtopicData.pairedMaterialId.trim()
      : null;
  const hasStudyMaterial = !!(
    media.materialId ||
    media.fileUrl ||
    media.pdfUrl ||
    media.svgUrl ||
    media.svgContent ||
    studyTheory ||
    studySteps.length > 0 ||
    sampleProblem
  );
  const practiceConfig = subtopicData.practiceConfig ? cleanPracticeConfig(subtopicData.practiceConfig) : null;

  return {
    title,
    topicId,
    subjectId,
    description,
    order,
    isHidden,
    hasStudyMaterial,
    ...media,
    pairedMaterialId,
    studyTheory,
    studySteps,
    sampleProblem,
    practiceConfig
  };
}

function mapDocToSubtopic(d: any): PracticeSubtopic {
  const data = d.data();
  let parsedContent: any = {};
  if (data.content && typeof data.content === 'string') {
    try {
      parsedContent = JSON.parse(data.content);
    } catch {
      parsedContent = { studyTheory: data.content };
    }
  }

  const studyTheory = data.studyTheory ?? (parsedContent.studyTheory || (typeof data.content === 'string' && !parsedContent.studyTheory ? data.content : ''));
  const studySteps = Array.isArray(data.studySteps) ? data.studySteps : (Array.isArray(parsedContent.studySteps) ? parsedContent.studySteps : []);
  const sampleProblem = data.sampleProblem ?? (parsedContent.sampleProblem || null);
  const description = data.description ?? (parsedContent.description || '');
  const order = typeof data.order === 'number' ? data.order : (typeof parsedContent.order === 'number' ? parsedContent.order : 0);
  const pdfUrl = data.pdfUrl || parsedContent.pdfUrl || null;
  const fileUrl = data.fileUrl || pdfUrl || data.svgUrl || null;
  const svgUrl = data.svgUrl || (fileUrl && data.fileType !== 'application/pdf' && !pdfUrl ? fileUrl : null);
  const svgContent = data.svgContent ?? (parsedContent.svgContent || null);
  const hasStudyMaterial = !!(
    data.hasStudyMaterial ||
    data.materialId ||
    fileUrl ||
    pdfUrl ||
    svgUrl ||
    svgContent ||
    studyTheory ||
    studySteps.length > 0 ||
    sampleProblem
  );
  const practiceConfig = data.practiceConfig ? cleanPracticeConfig(data.practiceConfig) : undefined;
  const pairedMaterialId =
    typeof data.pairedMaterialId === 'string' && data.pairedMaterialId.trim()
      ? data.pairedMaterialId.trim()
      : null;

  return {
    id: d.id,
    title: data.title || 'Podtéma',
    topicId: data.topicId || data.topic || '',
    subjectId: normalizeSubjectName(data.subjectId || data.subject),
    description: description,
    order: order,
    isHidden: Boolean(data.isHidden),
    hasStudyMaterial: hasStudyMaterial,
    materialId: data.materialId || null,
    pairedMaterialId,
    fileUrl: fileUrl,
    pdfUrl: pdfUrl,
    downloadUrl: data.downloadUrl || null,
    thumbnailUrl: data.thumbnailUrl || null,
    fileType: data.fileType || null,
    originalName: data.originalName || null,
    svgUrl: svgUrl,
    svgContent: svgContent,
    studyTheory: studyTheory,
    studySteps: studySteps,
    sampleProblem: sampleProblem,
    practiceConfig: practiceConfig,
    createdAt: data.createdAt,
    createdBy: data.createdBy
  };
}

export async function getSubtopics(topicId?: string, subjectId?: string): Promise<PracticeSubtopic[]> {
  try {
    const allSubtopics = await cacheManager.getOrFetch(`subtopics:all:${getCacheScope()}`, async () => {
      if (!(await isCurrentUserTeacher())) {
        const catalog = await getCachedPracticeCatalog();
        return catalog.subtopics;
      }
      try {
        const collRef = collection(db, PRACTICE_SUBTOPICS_COLLECTION);
        const snap = await getDocs(collRef);
        return snap.docs.map(mapDocToSubtopic);
      } catch {
        const catalog = await fetchPracticeCatalog({ includeHidden: true });
        return catalog.subtopics;
      }
    }, 10 * 60 * 1000);

    let subtopics: PracticeSubtopic[] = allSubtopics;
    if (topicId) {
      subtopics = subtopics.filter(s => s.topicId === topicId);
    } else if (subjectId) {
      const targetSubject = normalizeSubjectName(subjectId);
      subtopics = subtopics.filter(s => normalizeSubjectName(s.subjectId) === targetSubject);
    }

    return subtopics.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  } catch (error) {
    console.error('Error fetching subtopics:', error);
    return [];
  }
}

export async function getSubtopicById(subtopicId: string): Promise<PracticeSubtopic | null> {
  if (!subtopicId) return null;
  try {
    if (!(await isCurrentUserTeacher())) {
      const studyRes = await fetchStudySubtopic(subtopicId).catch(() => ({ subtopic: null }));
      if (studyRes.subtopic) return studyRes.subtopic;
      const catalog = await getCachedPracticeCatalog();
      return catalog.subtopics.find((s) => s.id === subtopicId) || null;
    }
    const docRef = doc(db, PRACTICE_SUBTOPICS_COLLECTION, subtopicId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;
    return mapDocToSubtopic(snap);
  } catch (error) {
    console.error('Error fetching subtopic:', error);
    return null;
  }
}

export function buildSubtopicUpdatePayload(
  existing: PracticeSubtopic,
  updates: Partial<PracticeSubtopic>
): Omit<PracticeSubtopic, 'id'> {
  const title = updates.title !== undefined ? updates.title.trim() : existing.title;
  const topicId = updates.topicId !== undefined ? updates.topicId.trim() : existing.topicId;
  const subjectId = updates.subjectId !== undefined ? (updates.subjectId as any) : existing.subjectId;
  const description = updates.description !== undefined ? updates.description.trim() : (existing.description || '');
  const order = typeof updates.order === 'number' ? updates.order : (existing.order ?? 0);
  const studyTheory = updates.studyTheory !== undefined ? updates.studyTheory.trim() : (existing.studyTheory || '');

  let studySteps = existing.studySteps || [];
  if (Array.isArray(updates.studySteps)) {
    studySteps = updates.studySteps.map(cleanStudyStep);
  }

  const sampleProblem = updates.sampleProblem !== undefined ? updates.sampleProblem : (existing.sampleProblem || null);
  const media = normalizeSubtopicMedia({
    materialId: updates.materialId !== undefined ? updates.materialId : existing.materialId,
    fileUrl: updates.fileUrl !== undefined ? updates.fileUrl : existing.fileUrl,
    pdfUrl: updates.pdfUrl !== undefined ? updates.pdfUrl : existing.pdfUrl,
    downloadUrl: updates.downloadUrl !== undefined ? updates.downloadUrl : existing.downloadUrl,
    thumbnailUrl: updates.thumbnailUrl !== undefined ? updates.thumbnailUrl : existing.thumbnailUrl,
    fileType: updates.fileType !== undefined ? updates.fileType : existing.fileType,
    originalName: updates.originalName !== undefined ? updates.originalName : existing.originalName,
    svgUrl: updates.svgUrl !== undefined ? updates.svgUrl : existing.svgUrl,
    svgContent: updates.svgContent !== undefined ? updates.svgContent : existing.svgContent
  });
  const pairedMaterialId =
    updates.pairedMaterialId !== undefined
      ? (typeof updates.pairedMaterialId === 'string' && updates.pairedMaterialId.trim()
          ? updates.pairedMaterialId.trim()
          : null)
      : (existing.pairedMaterialId ?? null);

  const hasStudyMaterial = updates.hasStudyMaterial !== undefined
    ? updates.hasStudyMaterial
    : !!(
        media.materialId ||
        media.fileUrl ||
        media.pdfUrl ||
        media.svgUrl ||
        media.svgContent ||
        studyTheory ||
        (studySteps && studySteps.length > 0) ||
        sampleProblem
      );

  const isHidden = typeof updates.isHidden === 'boolean'
    ? updates.isHidden
    : Boolean(existing.isHidden);

  let practiceConfig: PracticeConfig | null | undefined = existing.practiceConfig;
  if (updates.practiceConfig !== undefined) {
    practiceConfig = updates.practiceConfig ? cleanPracticeConfig(updates.practiceConfig) : null;
  }

  return {
    title,
    topicId,
    subjectId,
    description,
    order,
    isHidden,
    hasStudyMaterial,
    ...media,
    pairedMaterialId,
    studyTheory,
    studySteps,
    sampleProblem,
    practiceConfig,
    createdBy: existing.createdBy,
    createdAt: existing.createdAt
  };
}

export async function setSubtopicVisibility(
  subtopicId: string,
  isHidden: boolean,
  userId?: string
): Promise<void> {
  if (!subtopicId) return;
  await saveSubtopic({ id: subtopicId, isHidden }, userId);
}

export async function saveSubtopic(subtopicData: Partial<PracticeSubtopic>, userId?: string): Promise<string> {
  const collRef = collection(db, PRACTICE_SUBTOPICS_COLLECTION);
  const now = Timestamp.now();
  const effectiveUserId = getEffectiveUserId(userId);

  if (subtopicData.id) {
    const docRef = doc(db, PRACTICE_SUBTOPICS_COLLECTION, subtopicData.id);
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      throw new Error(`Podtéma s ID ${subtopicData.id} nebylo nalezeno.`);
    }
    const existing = mapDocToSubtopic(existingSnap);
    const payload = buildSubtopicUpdatePayload(existing, subtopicData);

    // In updateDoc, never change immutable createdBy/createdAt fields, and strip any undefined fields
    const { createdBy, createdAt, ...updateFields } = payload;
    const sanitizedUpdateFields = removeUndefinedFields(updateFields);
    await updateDoc(docRef, sanitizedUpdateFields);
    cacheManager.invalidate('subtopics');
    if (subtopicData.pairedMaterialId !== undefined) {
      cacheManager.invalidate('materials');
    }
    return subtopicData.id;
  } else {
    const normalized = normalizeSubtopicPayload(subtopicData);
    const sanitizedDoc = removeUndefinedFields({
      ...normalized,
      createdAt: now,
      createdBy: effectiveUserId
    });
    const newDoc = await addDoc(collRef, sanitizedDoc);
    cacheManager.invalidate('subtopics');
    if (subtopicData.pairedMaterialId !== undefined) {
      cacheManager.invalidate('materials');
    }
    return newDoc.id;
  }
}

/** Ensures 1:1 pairing between Study subtopics and library materials by clearing older pairings. */
export async function clearDuplicatePairedMaterial(
  targetSubtopicId: string,
  pairedMaterialId: string,
  userId?: string
): Promise<string[]> {
  const cleanMatId = typeof pairedMaterialId === 'string' ? pairedMaterialId.trim() : '';
  if (!cleanMatId) return [];

  const allSubtopics = await getSubtopics();
  const conflicting = allSubtopics.filter(
    (s) => s.id !== targetSubtopicId && s.pairedMaterialId === cleanMatId
  );
  for (const s of conflicting) {
    await saveSubtopic({ id: s.id, pairedMaterialId: null }, userId);
  }
  return conflicting.map((s) => s.id);
}

/**
 * Updates the sort order for multiple subtopics in batches.
 */
export async function updateSubtopicsOrder(orderedSubtopics: { id: string; order: number }[]): Promise<void> {
  if (!orderedSubtopics || orderedSubtopics.length === 0) return;

  const now = Timestamp.now();
  const BATCH_SIZE = 450;
  for (let i = 0; i < orderedSubtopics.length; i += BATCH_SIZE) {
    const chunk = orderedSubtopics.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      if (!item.id) continue;
      const docRef = doc(db, PRACTICE_SUBTOPICS_COLLECTION, item.id);
      batch.update(docRef, {
        order: item.order,
        updatedAt: now
      });
    }
    await batch.commit();
  }

  cacheManager.invalidate('subtopics');
}

// -------------------------------------------------------------
// MATERIALS / LEARNING SHEETS API (Stored in `learningSheets`)
// -------------------------------------------------------------
// LEARNING SHEETS / MATERIALS API
// -------------------------------------------------------------

export const LEARNING_SHEETS_COLLECTION = 'learningSheets';

export interface MaterialInput {
  id?: string;
  title: string;
  subject?: string;
  topic?: string;
  topicId?: string | null;
  subtopicId?: string | null;
  materialType?: MaterialType;
  grade?: MaterialGrade | null;
  order?: number | null;
  pageCount?: number | null;
  isFreeSample?: boolean;
  isExamPrep?: boolean;
  studyTheory?: string;
  hiddenFromLibrary?: boolean;
  svgContent?: string | null;
  svgUrl?: string | null;
  thumbnailUrl?: string | null;
  fileUrl?: string | null;
  pdfUrl?: string | null;
  downloadUrl?: string | null;
  fileType?: string;
  originalName?: string;
  fileData?: string;
  thumbnailDataUrl?: string;
}

export interface MaterialApiResponse {
  success: boolean;
  materialId: string;
  status: 'processing' | 'ready' | 'error';
  thumbnailUrl?: string | null;
  fileUrl?: string | null;
  pdfUrl?: string | null;
  svgUrl?: string | null;
  downloadUrl?: string | null;
  fileType?: string | null;
  originalName?: string | null;
  pageCount?: number | null;
  message?: string;
}

/**
 * Zahájí rychlé asynchronní nahrání studijního materiálu přes serverové API.
 * Server ihned vrátí HTTP 202 se statusem 'processing' a soubor uloží v podkolekci chunks.
 */
export async function uploadMaterial(payload: {
  title: string;
  subject?: string;
  topic?: string;
  topicId?: string | null;
  subtopicId?: string | null;
  materialType?: MaterialType;
  grade?: MaterialGrade | null;
  order?: number | null;
  pageCount?: number | null;
  isFreeSample?: boolean;
  isExamPrep?: boolean;
  studyTheory?: string;
  hiddenFromLibrary?: boolean;
  fileData?: string;
  fileType?: string;
  originalName?: string;
  thumbnailDataUrl?: string;
}): Promise<MaterialApiResponse> {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch('/api/materials/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `Nahrávání materiálu selhalo (HTTP ${res.status})`);
  }

  const data = await res.json();
  cacheManager.invalidate('materials');
  return data;
}

/**
 * Aktualizuje existující studijní materiál přes serverové API (včetně nahrazení či smazání souboru).
 */
export async function updateMaterialViaApi(
  materialId: string,
  payload: {
    title?: string;
    subject?: string;
    topic?: string;
    topicId?: string | null;
    subtopicId?: string | null;
    materialType?: MaterialType;
    grade?: MaterialGrade | null;
    order?: number | null;
    pageCount?: number | null;
    isFreeSample?: boolean;
    isExamPrep?: boolean;
    studyTheory?: string;
    hiddenFromLibrary?: boolean;
    fileData?: string;
    fileType?: string;
    originalName?: string;
    thumbnailDataUrl?: string;
    svgContent?: string;
    clearFile?: boolean;
  }
): Promise<MaterialApiResponse> {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch(`/api/materials/${materialId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || `Úprava materiálu selhala (HTTP ${res.status})`);
  }

  const data = await res.json();
  cacheManager.invalidate('materials');
  return data;
}

/**
 * Ověří stav zpracování materiálu přes serverové API (fallback k real-time listeneru).
 */
export async function fetchMaterialStatus(materialId: string): Promise<{
  materialId: string;
  status: 'processing' | 'ready' | 'error';
  errorMessage?: string | null;
  fileSize?: number | null;
  fileUrl?: string | null;
  pdfUrl?: string | null;
  svgUrl?: string | null;
  thumbnailUrl?: string | null;
  downloadUrl?: string | null;
  fileType?: string | null;
  originalName?: string | null;
}> {
  const headers = await getOptionalAuthHeaders();
  const res = await fetch(`/api/materials/${encodeURIComponent(materialId)}/status`, {
    headers,
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error(`Nepodařilo se ověřit stav materiálu (HTTP ${res.status})`);
  }
  return res.json();
}

/**
 * Nahraje soubory grafického listu (SVG, PDF či obrázek s náhledem).
 * Používá asynchronní serverové API s Firestore chunks.
 */
export async function uploadMaterialAssets(
  svgContent: string,
  thumbnailDataUrl?: string,
  _userId?: string,
  fileName?: string,
  originalPdfFile?: File
): Promise<{ svgUrl: string; thumbnailUrl?: string; pdfUrl?: string; materialId?: string }> {
  let fileData: string | undefined;
  let fileType = 'image/svg+xml';

  if (originalPdfFile) {
    fileType = 'application/pdf';
    fileData = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('Chyba při čtení souboru.'));
      reader.readAsDataURL(originalPdfFile);
    });
  } else if (svgContent) {
    fileData = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgContent)))}`;
  }

  const result = await uploadMaterial({
    title: fileName || 'Studijní materiál',
    originalName: fileName || (fileType === 'application/pdf' ? 'material.pdf' : 'material.svg'),
    fileData,
    fileType,
    thumbnailDataUrl
  });

  return {
    svgUrl: result.fileUrl || `/api/materials/${result.materialId}/file`,
    thumbnailUrl: result.thumbnailUrl || `/api/materials/${result.materialId}/thumbnail`,
    pdfUrl: fileType === 'application/pdf' ? (result.fileUrl || `/api/materials/${result.materialId}/file`) : undefined,
    materialId: result.materialId
  };
}

/**
 * Nahraje vygenerovaný SVG grafický list.
 */
export async function uploadLearningSheetSvg(
  svgContent: string,
  userId: string,
  fileName?: string
): Promise<string> {
  const result = await uploadMaterialAssets(svgContent, undefined, userId, fileName);
  return result.svgUrl;
}

/**
 * Nahraje náhledovou miniaturu (JPEG z 1. strany).
 */
export async function uploadLearningSheetThumbnail(
  thumbnailDataUrl: string,
  _userId: string
): Promise<string> {
  return thumbnailDataUrl;
}

export function normalizeMaterialPayload(input: MaterialInput) {
  const title = input.title?.trim() || 'Nový výukový materiál';
  const subject = input.subject?.trim() || 'Matematika';
  const topic = input.topic?.trim() || 'Obecné';
  const svgUrl = input.svgUrl?.trim() || null;
  const pdfUrl = input.pdfUrl?.trim() || (input.fileUrl?.trim()?.toLowerCase().endsWith('.pdf') ? input.fileUrl.trim() : null);
  const fileUrl = pdfUrl || input.fileUrl?.trim() || svgUrl || null;
  const downloadUrl = input.downloadUrl?.trim() || null;
  
  let thumbnailUrl = input.thumbnailUrl?.trim() || null;
  if (thumbnailUrl && thumbnailUrl.startsWith('data:') && thumbnailUrl.length > 100000) {
    thumbnailUrl = null;
  }

  const fileType = input.fileType || (pdfUrl ? 'application/pdf' : (svgUrl ? 'image/svg+xml' : 'application/pdf'));

  let safeSvgContent = input.svgContent || null;
  if (safeSvgContent) {
    if (safeSvgContent.length > 200000) {
      safeSvgContent = null;
    } else if (svgUrl && safeSvgContent.length > 50000) {
      safeSvgContent = null;
    }
  }

  let cleanStudyTheory = input.studyTheory?.trim() || '';
  if (cleanStudyTheory.startsWith('<svg') || cleanStudyTheory.includes('xmlns="http://www.w3.org/2000/svg"')) {
    cleanStudyTheory = '';
  }

  const contentObj = {
    studyTheory: cleanStudyTheory,
    svgContent: safeSvgContent,
    pdfUrl: pdfUrl || undefined
  };

  return {
    title,
    subject,
    topic,
    ...(input.topicId ? { topicId: input.topicId } : {}),
    ...(input.subtopicId ? { subtopicId: input.subtopicId } : {}),
    ...(input.materialType ? { materialType: input.materialType } : {}),
    ...(input.grade ? { grade: input.grade } : {}),
    ...(typeof input.order === 'number' && Number.isFinite(input.order) ? { order: input.order } : {}),
    ...(typeof input.pageCount === 'number' && Number.isFinite(input.pageCount) ? { pageCount: input.pageCount } : {}),
    ...(typeof input.isFreeSample === 'boolean' ? { isFreeSample: input.isFreeSample } : {}),
    ...(typeof input.isExamPrep === 'boolean' ? { isExamPrep: input.isExamPrep } : {}),
    fileUrl,
    pdfUrl,
    svgUrl,
    downloadUrl,
    thumbnailUrl,
    fileType,
    hasStudyMaterial: true,
    ...(typeof input.hiddenFromLibrary === 'boolean' ? { hiddenFromLibrary: input.hiddenFromLibrary } : {}),
    content: JSON.stringify(contentObj)
  };
}

export async function saveMaterial(materialData: MaterialInput, userId?: string): Promise<string> {
  const collRef = collection(db, LEARNING_SHEETS_COLLECTION);
  const now = Timestamp.now();
  const effectiveUserId = getEffectiveUserId(userId);

  // Pokud je předán soubor pro nový materiál, použijeme rychlý asynchronní endpoint na serveru
  if (!materialData.id && (materialData.fileData || materialData.svgContent || materialData.studyTheory)) {
    let fileData = materialData.fileData;
    let fileType = materialData.fileType || 'application/pdf';

    if (!fileData && materialData.svgContent) {
      fileType = 'image/svg+xml';
      fileData = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(materialData.svgContent)))}`;
    }

    const res = await uploadMaterial({
      title: materialData.title,
      subject: materialData.subject || 'Matematika',
      topic: materialData.topic || 'Obecné',
      topicId: materialData.topicId ?? null,
      subtopicId: materialData.subtopicId ?? null,
      materialType: materialData.materialType || 'worksheet',
      grade: materialData.grade ?? null,
      order: materialData.order ?? null,
      pageCount: materialData.pageCount ?? null,
      isFreeSample: Boolean(materialData.isFreeSample),
      isExamPrep: Boolean(materialData.isExamPrep),
      studyTheory: materialData.studyTheory || '',
      hiddenFromLibrary: materialData.hiddenFromLibrary,
      fileData,
      fileType,
      originalName: materialData.originalName || (fileType === 'image/svg+xml' ? 'material.svg' : 'material.pdf'),
      thumbnailDataUrl: materialData.thumbnailDataUrl || materialData.thumbnailUrl || undefined
    });

    return res.materialId;
  }

  const normalized = normalizeMaterialPayload(materialData);

  if (materialData.id) {
    const docRef = doc(db, LEARNING_SHEETS_COLLECTION, materialData.id);
    const updatePayload: any = {
      ...normalized,
      updatedAt: now
    };
    delete updatePayload.createdBy;
    delete updatePayload.createdAt;
    await updateDoc(docRef, updatePayload);
    cacheManager.invalidate('materials');
    return materialData.id;
  } else {
    const payload: any = {
      ...normalized,
      status: 'ready',
      createdBy: effectiveUserId,
      createdAt: now
    };
    const newDoc = await addDoc(collRef, payload);
    cacheManager.invalidate('materials');
    return newDoc.id;
  }
}

export async function deleteMaterial(materialId: string): Promise<void> {
  try {
    const token = await auth.currentUser?.getIdToken();
    const res = await fetch(`/api/materials/${materialId}`, {
      method: 'DELETE',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    });
    if (!res.ok) {
      await deleteDoc(doc(db, LEARNING_SHEETS_COLLECTION, materialId));
    }
  } catch {
    await deleteDoc(doc(db, LEARNING_SHEETS_COLLECTION, materialId));
  }
  cacheManager.invalidate('materials');
}

/** Maps a Firestore `learningSheets` document to ExistingMaterialItem, classifying PDF vs image/SVG URLs safely. */
export function mapDocToMaterial(id: string, data: Record<string, any>): ExistingMaterialItem {
  let parsedContent: any = {};
  if (data.content && typeof data.content === 'string') {
    try {
      parsedContent = JSON.parse(data.content);
    } catch {
      if (data.content.startsWith('<svg') || data.content.includes('<svg')) {
        parsedContent = { svgContent: data.content, studyTheory: '' };
      } else {
        parsedContent = { studyTheory: data.content };
      }
    }
  }

  let studyTheory =
    data.studyTheory ||
    parsedContent.studyTheory ||
    (typeof data.content === 'string' && !data.content.startsWith('{') && !data.content.startsWith('<svg')
      ? data.content
      : '');
  let svgContent = parsedContent.svgContent || null;
  if (typeof studyTheory === 'string' && (studyTheory.startsWith('<svg') || studyTheory.includes('xmlns="http://www.w3.org/2000/svg"'))) {
    if (!svgContent) svgContent = studyTheory;
    studyTheory = '';
  }

  const isPdfFile =
    data.fileType === 'application/pdf' ||
    Boolean(data.originalName && String(data.originalName).toLowerCase().endsWith('.pdf')) ||
    Boolean(data.fileUrl && String(data.fileUrl).toLowerCase().endsWith('.pdf'));

  const hasStoredFileHint = Boolean(data.fileType || data.originalName || data.chunkCount || data.fileSize || data.status === 'processing');
  const resolvedFileUrl =
    data.fileUrl !== undefined ? data.fileUrl : (hasStoredFileHint ? `/api/materials/${id}/file` : null);
  const resolvedDownloadUrl =
    data.downloadUrl !== undefined ? data.downloadUrl : (hasStoredFileHint ? `/api/materials/${id}/download` : null);
  const resolvedThumbUrl =
    data.thumbnailUrl !== undefined ? data.thumbnailUrl : (hasStoredFileHint ? `/api/materials/${id}/thumbnail` : null);

  const pdfUrl = data.pdfUrl || parsedContent.pdfUrl || (isPdfFile ? resolvedFileUrl : null);
  const svgUrl = data.svgUrl || (!isPdfFile && resolvedFileUrl ? resolvedFileUrl : null);

  const normalizedType: MaterialType =
    data.materialType === 'summary' || data.materialType === 'cheatsheet'
      ? data.materialType
      : 'worksheet';
  const rawGrade = typeof data.grade === 'string' ? data.grade.trim().toLowerCase() : '';
  const hasExplicitGrade = rawGrade === '5' || rawGrade === '7' || rawGrade === '9' || rawGrade === 'all';
  const normalizedGrade: MaterialGrade = hasExplicitGrade ? (rawGrade as MaterialGrade) : '9';
  const hasNumericOrder =
    data.order !== null && data.order !== undefined && data.order !== '' && Number.isFinite(Number(data.order));
  const hasNumericPages =
    data.pageCount !== null && data.pageCount !== undefined && Number.isFinite(Number(data.pageCount));

  return {
    id,
    title: data.title || 'Materiál',
    subject: data.subject || 'Matematika',
    topic: data.topic || '',
    topicId: data.topicId || null,
    subtopicId: data.subtopicId || null,
    materialType: normalizedType,
    grade: normalizedGrade,
    hasExplicitGrade,
    order: hasNumericOrder ? Number(data.order) : null,
    isFreeSample: Boolean(data.isFreeSample),
    isExamPrep: Boolean(data.isExamPrep),
    canDownload: typeof data.canDownload === 'boolean' ? data.canDownload : !Boolean(data.locked),
    linkedSubtopic: data.linkedSubtopic || null,
    svgUrl,
    thumbnailUrl: resolvedThumbUrl,
    fileUrl: resolvedFileUrl,
    downloadUrl: resolvedDownloadUrl,
    pdfUrl,
    svgContent,
    studyTheory,
    hasStudyMaterial: true,
    hiddenFromLibrary: Boolean(data.hiddenFromLibrary),
    status: data.status || 'ready',
    errorMessage: data.errorMessage || undefined,
    pageCount: hasNumericPages ? Number(data.pageCount) : undefined,
    originalName: data.originalName || undefined,
    fileType: data.fileType || undefined,
    fileSize: data.fileSize,
    locked: Boolean(data.locked),
    createdAt: data.createdAt,
    updatedAt: data.updatedAt
  };
}

export async function getMaterialById(materialId: string): Promise<ExistingMaterialItem | null> {
  if (!materialId) return null;
  if (!(await isCurrentUserTeacher())) {
    const res = await fetchMaterialsCatalog().catch(() => ({ materials: [] as ExistingMaterialItem[] }));
    return res.materials.find((m) => m.id === materialId) || null;
  }
  const docRef = doc(db, LEARNING_SHEETS_COLLECTION, materialId);
  const snap = await getDoc(docRef);
  if (!snap.exists()) return null;
  return mapDocToMaterial(snap.id, snap.data());
}

export async function getAllMaterials(options?: { includeHidden?: boolean }): Promise<ExistingMaterialItem[]> {
  const includeHidden = Boolean(options?.includeHidden);
  const items = await cacheManager.getOrFetch(`materials:all:${getCacheScope()}`, async () => {
    try {
      if (!(await isCurrentUserTeacher())) {
        const res = await fetchMaterialsCatalog();
        return res.materials;
      }
      const collRef = collection(db, LEARNING_SHEETS_COLLECTION);
      const snap = await getDocs(collRef);
      return snap.docs.map(d => mapDocToMaterial(d.id, d.data()));
    } catch (err) {
      console.error('Error fetching materials:', err);
      return [];
    }
  }, 10 * 60 * 1000);

  return includeHidden ? items : items.filter(m => !m.hiddenFromLibrary);
}

export async function deleteSubtopic(subtopicId: string): Promise<void> {
  try {
    // Delete questions belonging to this subtopic
    const qSnap = await getDocs(query(collection(db, 'questions'), where('subtopicId', '==', subtopicId)));
    for (const qDoc of qSnap.docs) {
      await deleteDoc(qDoc.ref);
    }
    await deleteDoc(doc(db, PRACTICE_SUBTOPICS_COLLECTION, subtopicId));
    cacheManager.invalidate('subtopics');
    cacheManager.invalidate('questions');
  } catch (error) {
    console.error('Error deleting subtopic:', error);
    throw error;
  }
}

// -------------------------------------------------------------
// QUESTIONS API (Stored in `questions`)
// -------------------------------------------------------------

function mapDocToQuestion(d: any): PracticeQuestion {
  const data = d.data();
  return {
    id: d.id,
    question: data.question || '',
    type: data.type || (Array.isArray(data.options) && data.options.length > 0 ? 'choice' : 'open'),
    options: Array.isArray(data.options) ? data.options : [],
    correctAnswer: data.correctAnswer || '',
    hint: data.hint || '',
    explanation: data.explanation || '',
    difficulty: data.difficulty || 'Střední',
    subjectId: data.subjectId || 'Matematika',
    topicId: data.topicId || data.topic || '',
    subtopicId: data.subtopicId || '',
    imageUrl: data.imageUrl || '',
    svgContent: data.svgContent || '',
    solutionImageUrl: data.solutionImageUrl || '',
    solutionSvgContent: data.solutionSvgContent || '',
    caseSensitive: Boolean(data.caseSensitive),
    createdAt: data.createdAt,
    createdBy: data.createdBy
  } as PracticeQuestion;
}

/**
 * Načte všechny otázky jedním dotazem do cache a seskupí je podle subtopicId (10x–30x rychlejší než N sekvenčních dotazů)
 */
export async function getAllQuestionsGroupedBySubtopic(): Promise<Record<string, PracticeQuestion[]>> {
  try {
    if (!(await isCurrentUserTeacher())) {
      return {};
    }
    const allQuestions = await cacheManager.getOrFetch('questions:all', async () => {
      const collRef = collection(db, 'questions');
      const snap = await getDocs(collRef);
      return snap.docs.map(mapDocToQuestion);
    }, 5 * 60 * 1000);

    const grouped: Record<string, PracticeQuestion[]> = {};
    for (const q of allQuestions) {
      if (!q.subtopicId) continue;
      if (!grouped[q.subtopicId]) {
        grouped[q.subtopicId] = [];
      }
      grouped[q.subtopicId].push(q);
    }
    return grouped;
  } catch (error) {
    console.error('Error fetching all grouped questions:', error);
    return {};
  }
}

export async function getQuestionsForSubtopic(subtopicId: string): Promise<PracticeQuestion[]> {
  try {
    if (!(await isCurrentUserTeacher())) {
      const apiRes = await fetchSubtopicQuestions(subtopicId);
      return apiRes.questions;
    }
    return await cacheManager.getOrFetch(`questions:subtopic:${subtopicId}`, async () => {
      const collRef = collection(db, 'questions');
      const q = query(collRef, where('subtopicId', '==', subtopicId));
      const snap = await getDocs(q);
      return snap.docs.map(mapDocToQuestion);
    }, 5 * 60 * 1000);
  } catch (error) {
    console.error('Error fetching questions for subtopic:', error);
    return [];
  }
}

export async function getQuestionById(questionId: string): Promise<PracticeQuestion | null> {
  if (!questionId || questionId === 'question' || questionId === 'general') return null;
  if (await isCurrentUserTeacher()) {
    try {
      const docRef = doc(db, 'questions', questionId);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        return mapDocToQuestion(snap);
      }
    } catch {
      // Fallback to authenticated API below
    }
  }
  try {
    const headers = await getOptionalAuthHeaders();
    const res = await fetch(`/api/inquiries/question/${encodeURIComponent(questionId)}`, {
      headers,
      credentials: 'include',
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return (data?.question as PracticeQuestion) || null;
  } catch (error) {
    console.error('Error fetching question by ID:', error);
    return null;
  }
}

export async function saveQuestion(questionData: Partial<PracticeQuestion>, userId?: string): Promise<string> {
  const collRef = collection(db, 'questions');
  const now = Timestamp.now();
  const effectiveUserId = getEffectiveUserId(userId);
  const qType = questionData.type || 'choice';

  // SECURITY & VALIDATION:
  // Firestore rules require `options is list`. Open and self_check questions MUST have `options: []`!
  const optionsList = qType === 'choice' 
    ? (questionData.options || []).map(o => String(o ?? '').trim()).filter(Boolean)
    : [];

  let resolvedCorrectAnswer = questionData.correctAnswer?.trim() || '';
  if (qType === 'self_check' && !resolvedCorrectAnswer) {
    resolvedCorrectAnswer = 'self_check';
  }

  const cleanData: any = {
    question: questionData.question?.trim() || '',
    type: qType,
    correctAnswer: resolvedCorrectAnswer,
    options: optionsList,
    hint: questionData.hint?.trim() || '',
    explanation: questionData.explanation?.trim() || '',
    difficulty: questionData.difficulty || 'Střední',
    subjectId: questionData.subjectId || 'Matematika',
    topicId: questionData.topicId || '',
    topic: questionData.topicId || '', // backwards compatibility
    subtopicId: questionData.subtopicId || '',
    imageUrl: questionData.imageUrl ? String(questionData.imageUrl).trim() : null,
    svgContent: questionData.svgContent ? String(questionData.svgContent).trim() : null,
    solutionImageUrl: questionData.solutionImageUrl ? String(questionData.solutionImageUrl).trim() : null,
    solutionSvgContent: questionData.solutionSvgContent ? String(questionData.solutionSvgContent).trim() : null,
    caseSensitive: Boolean(questionData.caseSensitive)
  };

  // Client-side human-friendly size guards (Firestore rule limits)
  if (cleanData.solutionImageUrl && cleanData.solutionImageUrl.length > 600000) {
    throw new Error('Vzorový obrázek řešení je příliš velký (maximum cca 450 KB). Zvolte prosím menší nebo více komprimovaný obrázek.');
  }
  if (cleanData.solutionSvgContent && cleanData.solutionSvgContent.length > 500000) {
    throw new Error('Vektorové SVG vzorového řešení je příliš velké (maximum cca 400 KB).');
  }
  if (cleanData.imageUrl && cleanData.imageUrl.length > 600000) {
    throw new Error('Obrázek zadání je příliš velký (maximum cca 450 KB).');
  }
  if (cleanData.svgContent && cleanData.svgContent.length > 500000) {
    throw new Error('SVG zadání je příliš velké (maximum cca 400 KB).');
  }

  if (questionData.id) {
    const docRef = doc(db, 'questions', questionData.id);
    await updateDoc(docRef, cleanData);
    cacheManager.invalidate('questions');
    return questionData.id;
  } else {
    cleanData.createdAt = now;
    cleanData.createdBy = effectiveUserId;
    const newDoc = await addDoc(collRef, cleanData);
    cacheManager.invalidate('questions');
    return newDoc.id;
  }
}

export async function deleteQuestion(questionId: string): Promise<void> {
  await deleteDoc(doc(db, 'questions', questionId));
  cacheManager.invalidate('questions');
}

export async function deleteQuestionsBulk(questionIds: string[]): Promise<number> {
  const uniqueIds = Array.from(new Set(questionIds.filter(Boolean)));
  if (uniqueIds.length === 0) return 0;

  const CHUNK_SIZE = 450;
  for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const qId of chunk) {
      batch.delete(doc(db, 'questions', qId));
    }
    await batch.commit();
  }
  cacheManager.invalidate('questions');
  return uniqueIds.length;
}

// -------------------------------------------------------------
// PRACTICE ATTEMPTS
// Stored strictly server-side via POST /api/practice/finish.
// -------------------------------------------------------------

// -------------------------------------------------------------
// ACTIVE PRACTICE SESSIONS (Real-time preservation)
// -------------------------------------------------------------

const ACTIVE_PRACTICE_STORAGE_PREFIX = 'proedu_active_practice_';

export function getActivePracticeStorageKey(studentId: string | undefined, subtopicId: string): string {
  return `${ACTIVE_PRACTICE_STORAGE_PREFIX}${studentId || 'guest'}_${subtopicId}`;
}

function getLocalStorage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // ignore
  }
  return null;
}

const MAX_ACTIVE_PRACTICE_ITEMS = 500;

function sanitizeFirestoreMap(obj: Record<string, any>, maxEntries?: number): Record<string, any> {
  const result: Record<string, any> = {};
  let count = 0;
  for (const [k, v] of Object.entries(obj)) {
    if (typeof maxEntries === 'number' && count >= maxEntries) break;
    if (v !== undefined && v !== null) {
      if (typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
        result[k] = sanitizeFirestoreMap(v);
      } else {
        result[k] = v;
      }
      count += 1;
    }
  }
  return result;
}

export async function saveActivePracticeSession(session: ActivePracticeSession): Promise<void> {
  if (!session || !session.subtopicId) return;

  const currentAuthUid = auth.currentUser?.uid;
  const studentId = session.studentId || currentAuthUid || '';
  const storageKey = getActivePracticeStorageKey(studentId || 'guest', session.subtopicId);

  const safeQuestionIds = Array.isArray(session.questionIds)
    ? session.questionIds
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .slice(0, MAX_ACTIVE_PRACTICE_ITEMS)
    : [];
  const safeTotalCount = Math.min(
    MAX_ACTIVE_PRACTICE_ITEMS,
    Math.max(0, Math.round(Number(session.totalCount) || safeQuestionIds.length || 0))
  );
  const safeCurrentIndex = Math.min(
    MAX_ACTIVE_PRACTICE_ITEMS,
    Math.max(0, Math.round(Number(session.currentIndex) || 0))
  );
  const safeAnsweredCount = Math.min(
    MAX_ACTIVE_PRACTICE_ITEMS,
    Math.max(0, Math.round(Number(session.answeredCount) || 0))
  );
  const safeBookmarkedIndices = Array.isArray(session.bookmarkedIndices)
    ? session.bookmarkedIndices
        .filter((idx): idx is number => typeof idx === 'number' && Number.isFinite(idx) && idx >= 0)
        .slice(0, MAX_ACTIVE_PRACTICE_ITEMS)
    : [];

  // 1. LocalStorage backup scoped by studentId (nebo 'guest')
  try {
    const localPayload = {
      ...session,
      studentId,
      questionIds: safeQuestionIds,
      currentIndex: safeCurrentIndex,
      answeredCount: safeAnsweredCount,
      totalCount: safeTotalCount,
      bookmarkedIndices: safeBookmarkedIndices,
      updatedAt: new Date().toISOString()
    };
    const storage = getLocalStorage();
    if (storage) {
      storage.setItem(storageKey, JSON.stringify(localPayload));
    }
  } catch (localErr) {
    console.warn('[saveActivePracticeSession] LocalStorage backup failed:', {
      storageKey,
      subtopicId: session.subtopicId,
      error: (localErr as any)?.message || localErr,
    });
  }

  // 2. Firestore persistence for authenticated students
  if (currentAuthUid && studentId === currentAuthUid) {
    const docId = `${studentId}_${session.subtopicId}`;
    try {
      const docRef = doc(db, 'activePracticeSessions', docId);

      const firestorePayload = {
        studentId,
        subtopicId: String(session.subtopicId).slice(0, 128),
        topicId: String(session.topicId || '').slice(0, 128),
        subjectId: String(session.subjectId || '').slice(0, 128),
        questionIds: safeQuestionIds,
        currentIndex: safeCurrentIndex,
        answeredCount: safeAnsweredCount,
        totalCount: safeTotalCount,
        answersMap: sanitizeFirestoreMap(session.answersMap || {}, MAX_ACTIVE_PRACTICE_ITEMS),
        openInputs: sanitizeFirestoreMap(session.openInputs || {}, MAX_ACTIVE_PRACTICE_ITEMS),
        showHintMap: sanitizeFirestoreMap(session.showHintMap || {}, MAX_ACTIVE_PRACTICE_ITEMS),
        bookmarkedIndices: safeBookmarkedIndices,
        updatedAt: Timestamp.now()
      };

      await setDoc(docRef, firestorePayload);
    } catch (firestoreErr: any) {
      console.warn('[saveActivePracticeSession] Firestore save failed:', {
        docId,
        subtopicId: session.subtopicId,
        questionCount: safeQuestionIds.length,
        answeredCount: safeAnsweredCount,
        code: firestoreErr?.code || 'unknown',
        message: firestoreErr?.message || String(firestoreErr),
      });
    }
  }
}

export async function getActivePracticeSession(
  subtopicId: string,
  studentId?: string
): Promise<ActivePracticeSession | null> {
  if (!subtopicId) return null;

  const currentAuthUid = auth.currentUser?.uid;
  const explicitOrAuthOwner = studentId !== undefined ? (studentId || 'guest') : currentAuthUid;

  // Read local storage first (isolated by user)
  let localCandidate: ActivePracticeSession | null = null;
  try {
    const storage = getLocalStorage();
    if (storage) {
      if (explicitOrAuthOwner) {
        const storageKey = getActivePracticeStorageKey(explicitOrAuthOwner, subtopicId);
        const raw = storage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (
            parsed &&
            parsed.subtopicId === subtopicId &&
            (!parsed.studentId || parsed.studentId === explicitOrAuthOwner || (explicitOrAuthOwner === 'guest' && parsed.studentId === ''))
          ) {
            localCandidate = parsed;
          }
        }
      } else {
        // Offline unit-test mode without auth user and without explicit studentId arg
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (key && key.startsWith(ACTIVE_PRACTICE_STORAGE_PREFIX) && key.endsWith(`_${subtopicId}`)) {
            const raw = storage.getItem(key);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (parsed && parsed.subtopicId === subtopicId) {
                localCandidate = parsed;
                break;
              }
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn('Error reading local active practice session:', err);
  }

  // If authenticated, check Firestore for authoritative multi-device state
  if (currentAuthUid && (!studentId || studentId === currentAuthUid)) {
    try {
      const docId = `${currentAuthUid}_${subtopicId}`;
      const docRef = doc(db, 'activePracticeSessions', docId);
      const snap = await getDoc(docRef);

      if (snap.exists()) {
        const data = snap.data();
        return {
          id: snap.id,
          studentId: data.studentId,
          subtopicId: data.subtopicId,
          topicId: data.topicId || '',
          subjectId: data.subjectId || '',
          questionIds: Array.isArray(data.questionIds) ? data.questionIds : [],
          currentIndex: typeof data.currentIndex === 'number' ? data.currentIndex : 0,
          answersMap: data.answersMap || {},
          openInputs: data.openInputs || {},
          showHintMap: data.showHintMap || {},
          bookmarkedIndices: Array.isArray(data.bookmarkedIndices) ? data.bookmarkedIndices : [],
          answeredCount: typeof data.answeredCount === 'number' ? data.answeredCount : Object.keys(data.answersMap || {}).length,
          totalCount: typeof data.totalCount === 'number' ? data.totalCount : (data.questionIds?.length || 0),
          updatedAt: data.updatedAt
        };
      }
    } catch (firestoreErr) {
      console.warn('Error reading active practice session from Firestore, using local fallback:', firestoreErr);
    }
  }

  return localCandidate;
}

export async function deleteActivePracticeSession(
  subtopicId: string,
  studentId?: string
): Promise<void> {
  if (!subtopicId) return;

  const currentAuthUid = auth.currentUser?.uid;
  const explicitOrAuthOwner = studentId !== undefined ? (studentId || 'guest') : currentAuthUid;

  try {
    const storage = getLocalStorage();
    if (storage) {
      if (explicitOrAuthOwner) {
        storage.removeItem(getActivePracticeStorageKey(explicitOrAuthOwner, subtopicId));
        storage.removeItem(`${ACTIVE_PRACTICE_STORAGE_PREFIX}${subtopicId}`);
      } else {
        const keysToRemove: string[] = [];
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (key && (key === `${ACTIVE_PRACTICE_STORAGE_PREFIX}${subtopicId}` || (key.startsWith(ACTIVE_PRACTICE_STORAGE_PREFIX) && key.endsWith(`_${subtopicId}`)))) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach(k => storage.removeItem(k));
      }
    }
  } catch (err) {
    console.warn('Error removing local active practice session:', err);
  }

  if (currentAuthUid && (!studentId || studentId === currentAuthUid)) {
    try {
      const docId = `${currentAuthUid}_${subtopicId}`;
      const docRef = doc(db, 'activePracticeSessions', docId);
      await deleteDoc(docRef);
    } catch (firestoreErr) {
      console.warn('Error deleting active practice session from Firestore:', firestoreErr);
    }
  }
}

export async function getUserActivePracticeSessions(
  studentId?: string
): Promise<Record<string, { answeredCount: number; totalCount: number }>> {
  const result: Record<string, { answeredCount: number; totalCount: number }> = {};
  const currentAuthUid = auth.currentUser?.uid;
  const effectiveUserId = studentId !== undefined ? (studentId || 'guest') : (currentAuthUid || 'guest');
  const ownerPrefix = `${ACTIVE_PRACTICE_STORAGE_PREFIX}${effectiveUserId}_`;

  // 1. From localStorage (strictly scoped to effectiveUserId)
  try {
    const storage = getLocalStorage();
    if (storage) {
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key && key.startsWith(ownerPrefix)) {
          const raw = storage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.subtopicId && parsed.answeredCount > 0) {
              const storedOwner = parsed.studentId || 'guest';
              if (storedOwner === effectiveUserId) {
                result[parsed.subtopicId] = {
                  answeredCount: parsed.answeredCount,
                  totalCount: parsed.totalCount || parsed.questionIds?.length || 0
                };
              }
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn('Error reading active sessions from localStorage:', err);
  }

  // 2. From Firestore (authoritative)
  if (currentAuthUid && (!studentId || studentId === currentAuthUid)) {
    try {
      const q = query(
        collection(db, 'activePracticeSessions'),
        where('studentId', '==', currentAuthUid)
      );
      const snap = await getDocs(q);
      snap.forEach(d => {
        const data = d.data();
        if (data.subtopicId && typeof data.answeredCount === 'number' && data.answeredCount > 0) {
          result[data.subtopicId] = {
            answeredCount: data.answeredCount,
            totalCount: typeof data.totalCount === 'number' ? data.totalCount : (data.questionIds?.length || 0)
          };
        }
      });
    } catch (err) {
      console.warn('Error reading active sessions from Firestore:', err);
    }
  }

  return result;
}

// -------------------------------------------------------------
// EXCEL IMPORT PARSER (.xlsx / .xls)
// -------------------------------------------------------------

// Helper to robustly find column value by key aliases (case & diacritic insensitive)
function findColValue(row: any, ...aliases: string[]): string {
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  for (const alias of aliases) {
    const target = norm(alias);
    for (const key of Object.keys(row)) {
      if (norm(key) === target) {
        return String(row[key] ?? '').trim();
      }
    }
  }
  return '';
}

// -------------------------------------------------------------
// 1. PROČVIČOVÁNÍ - EXCEL PARSER & IMPORTER
// -------------------------------------------------------------

export interface ValidatedPracticeRow {
  rowNumber: number;
  subject: string;
  topic: string;
  subtopic: string;
  question: string;
  hint: string;
  explanation: string;
  type: 'choice' | 'open' | 'self_check';
  options: string[];
  correctAnswer: string;
  rawType: string;
  imageUrl?: string;
  solutionImageUrl?: string;
  difficulty: 'Lehká' | 'Střední' | 'Těžká';
}

export const PRACTICE_EXPORT_HEADERS = [
  'Předmět',
  'Téma',
  'Podtéma',
  'Typ',
  'Obtížnost',
  'Otázka',
  'Možnost A',
  'Možnost B',
  'Možnost C',
  'Možnost D',
  'Odpověď (výběr)',
  'Odpověď (volná)',
  'Nápověda',
  'Vysvětlení',
  'Obrázek',
  'Obrázek řešení',
] as const;

export type PracticeExportHeader = (typeof PRACTICE_EXPORT_HEADERS)[number];
export type PracticeExportRow = Record<PracticeExportHeader, string>;

export function buildPracticeExportRows(params: {
  topics: PracticeTopic[];
  subtopics: PracticeSubtopic[];
  questionsMap: Record<string, PracticeQuestion[]>;
  selectedSubtopicIds?: Iterable<string> | null;
}): { rows: PracticeExportRow[]; subtopicCount: number; questionCount: number } {
  const { topics, subtopics, questionsMap, selectedSubtopicIds } = params;
  const selectionSet = selectedSubtopicIds ? new Set(selectedSubtopicIds) : null;
  const filterBySelection = Boolean(selectionSet && selectionSet.size > 0);

  const topicIndexMap = new Map(topics.map((t, idx) => [t.id, idx]));
  const topicById = new Map(topics.map((t) => [t.id, t]));

  const sortedSubtopics = [...subtopics]
    .filter((s) => !filterBySelection || selectionSet!.has(s.id))
    .sort((a, b) => {
      const tA = topicIndexMap.has(a.topicId) ? topicIndexMap.get(a.topicId)! : Number.MAX_SAFE_INTEGER;
      const tB = topicIndexMap.has(b.topicId) ? topicIndexMap.get(b.topicId)! : Number.MAX_SAFE_INTEGER;
      if (tA !== tB) return tA - tB;
      const oDiff = (a.order ?? 0) - (b.order ?? 0);
      if (oDiff !== 0) return oDiff;
      return String(a.title || '').localeCompare(String(b.title || ''), 'cs');
    });

  const rows: PracticeExportRow[] = [];
  let exportedSubtopics = 0;

  for (const sub of sortedSubtopics) {
    const parentTopic = topicById.get(sub.topicId);
    const questions = [...(questionsMap[sub.id] || [])].sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0)
    );
    if (questions.length === 0) continue;
    exportedSubtopics++;

    const subjectLabel = normalizeSubjectName(sub.subjectId || parentTopic?.subjectId);
    const topicLabel = parentTopic?.title || sub.topicId || 'Obecné téma';
    const subtopicLabel = sub.title || 'Podtéma';

    for (const q of questions) {
      const rawType = String(q.type || 'choice');
      const isSelfCheck = rawType === 'self_check';
      const isChoice = rawType === 'choice' || rawType === 'multiple_choice';

      const opts = isChoice ? (q.options || []).map((o) => String(o ?? '').trim()) : [];
      let choiceLetter = '';
      if (isChoice && q.correctAnswer !== undefined) {
        const targetAns = String(q.correctAnswer).trim();
        const matchIdx = opts.findIndex((o) => o === targetAns);
        if (matchIdx >= 0 && matchIdx < 4) {
          choiceLetter = ['A', 'B', 'C', 'D'][matchIdx];
        } else if (['A', 'B', 'C', 'D'].includes(targetAns.toUpperCase())) {
          choiceLetter = targetAns.toUpperCase();
        }
      }

      const openAns = !isChoice
        ? (isSelfCheck && q.correctAnswer === 'self_check' ? '' : String(q.correctAnswer || ''))
        : '';

      rows.push({
        'Předmět': subjectLabel,
        'Téma': topicLabel,
        'Podtéma': subtopicLabel,
        'Typ': isSelfCheck ? 'sebehodnocení' : isChoice ? 'výběr' : 'volná',
        'Obtížnost': q.difficulty ? normalizeDifficulty(q.difficulty) : 'Střední',
        'Otázka': q.question || '',
        'Možnost A': opts[0] || '',
        'Možnost B': opts[1] || '',
        'Možnost C': opts[2] || '',
        'Možnost D': opts[3] || '',
        'Odpověď (výběr)': choiceLetter,
        'Odpověď (volná)': openAns,
        'Nápověda': q.hint || '',
        'Vysvětlení': q.explanation || '',
        'Obrázek': q.imageUrl || '',
        'Obrázek řešení': q.solutionImageUrl || '',
      });
    }
  }

  return {
    rows,
    subtopicCount: exportedSubtopics,
    questionCount: rows.length,
  };
}

export async function exportPracticeQuestionsToExcel(params: {
  subject: string;
  topics: PracticeTopic[];
  subtopics: PracticeSubtopic[];
  questionsMap: Record<string, PracticeQuestion[]>;
  selectedSubtopicIds?: Iterable<string> | null;
}): Promise<{ subtopicCount: number; questionCount: number; fileName: string }> {
  const { rows, subtopicCount, questionCount } = buildPracticeExportRows(params);
  if (rows.length === 0) {
    throw new Error('Ve vybraném rozsahu nejsou žádné otázky k exportu.');
  }

  const { downloadExcelWorkbook } = await import('../utils/excelWorkbook');
  const headers = [...PRACTICE_EXPORT_HEADERS];
  const dataRows = rows.map((row) =>
    headers.map(
      (header) => (row as Record<string, string | number | boolean | null | undefined>)[header] ?? ''
    )
  );

  const subjectSlug = normalizeSubjectName(params.subject) === 'Čeština' ? 'cestina' : 'matematika';
  const scopeSlug =
    params.selectedSubtopicIds && Array.from(params.selectedSubtopicIds).length > 0 ? 'vybrane' : 'vse';
  const dateStr = new Date().toISOString().slice(0, 10);
  const fileName = `procvicovani-${subjectSlug}-${scopeSlug}-${dateStr}.xlsx`;

  await downloadExcelWorkbook(fileName, [
    {
      name: 'Procvičování',
      headers,
      rows: dataRows,
      colWidths: [14, 24, 28, 15, 12, 48, 22, 22, 22, 22, 16, 24, 30, 40, 28, 28],
    },
  ]);
  return { subtopicCount, questionCount, fileName };
}

export function normalizeDifficulty(val?: string): 'Lehká' | 'Střední' | 'Těžká' {
  if (!val) return 'Střední';
  const s = String(val).toLowerCase().trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (s.includes('lehk') || s.includes('snadn') || s.includes('easy')) return 'Lehká';
  if (s.includes('tezk') || s.includes('obtizn') || s.includes('hard')) return 'Těžká';
  return 'Střední';
}

export function sampleQuestionsForPractice(
  allQuestions: PracticeQuestion[],
  config?: PracticeConfig | null
): PracticeQuestion[] {
  if (!config) return [...allQuestions];

  const easyReq = typeof config.easyCount === 'number' && config.easyCount >= 0 ? Math.floor(config.easyCount) : 0;
  const medReq = typeof config.mediumCount === 'number' && config.mediumCount >= 0 ? Math.floor(config.mediumCount) : 0;
  const hardReq = typeof config.hardCount === 'number' && config.hardCount >= 0 ? Math.floor(config.hardCount) : 0;

  const totalReq = easyReq + medReq + hardReq;
  if (totalReq === 0) {
    return [...allQuestions];
  }

  const easyPool = allQuestions.filter(q => (q.difficulty || 'Střední') === 'Lehká');
  const medPool = allQuestions.filter(q => (q.difficulty || 'Střední') === 'Střední');
  const hardPool = allQuestions.filter(q => (q.difficulty || 'Střední') === 'Těžká');

  const shuffle = <T>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const selectedEasy = shuffle(easyPool).slice(0, easyReq);
  const selectedMed = shuffle(medPool).slice(0, medReq);
  const selectedHard = shuffle(hardPool).slice(0, hardReq);

  return [...selectedEasy, ...selectedMed, ...selectedHard];
}

export interface PracticeExcelParseResult {
  validRows: ValidatedPracticeRow[];
  invalidRows: { rowNumber: number; reason: string; questionText?: string }[];
  totalRows: number;
  topicsFound: string[];
  subtopicsFound: string[];
}

export interface PracticeImportStats {
  totalRows: number;
  importedQuestions: number;
  skippedDuplicates: number;
  topicsCreated: number;
  subtopicsCreated: number;
  errors: string[];
}

export async function parsePracticeQuestionsExcelFile(file: File): Promise<PracticeExcelParseResult> {
  const { readExcelFirstSheetRows } = await import('../utils/excelWorkbook');
  const data = await file.arrayBuffer();
  const rawRows: any[] = await readExcelFirstSheetRows(data, (n) => {
    const lower = n.toLowerCase();
    return (
      lower.includes('procvič') ||
      lower.includes('procvic') ||
      lower.includes('otázk') ||
      lower.includes('otazk')
    );
  });
  if (rawRows.length === 0) {
    throw new Error('Vybraný list je prázdný.');
  }

  // Header check on first row keys
  const firstRow = rawRows[0];
  const hasQuestionCol = Boolean(findColValue(firstRow, 'Otázka', 'Otazka'));
  const hasTypeCol = Boolean(findColValue(firstRow, 'Typ'));
  const hasSubtopicCol = Boolean(findColValue(firstRow, 'Podtéma', 'Podtema'));

  if (!hasQuestionCol || !hasTypeCol || !hasSubtopicCol) {
    throw new Error('Tento soubor neobsahuje sloupce šablony pro Procvičování (např. Otázka, Typ, Podtéma). Ujistěte se, že nahráváte správný soubor.');
  }

  const validRows: ValidatedPracticeRow[] = [];
  const invalidRows: { rowNumber: number; reason: string; questionText?: string }[] = [];
  const topicsSet = new Set<string>();
  const subtopicsSet = new Set<string>();

  rawRows.forEach((row, index) => {
    const rowNum = index + 2; // +1 for 0-index, +1 for header row
    const question = findColValue(row, 'Otázka', 'Otazka');
    const rawType = findColValue(row, 'Typ');
    const subject = findColValue(row, 'Předmět', 'Predmet') || 'Matematika';
    const topic = findColValue(row, 'Téma', 'Tema') || 'Obecné téma';
    const subtopic = findColValue(row, 'Podtéma', 'Podtema') || 'Základní procvičování';
    const rawDifficulty = findColValue(row, 'Obtížnost', 'Obtiznost', 'Obtížnost (Lehká/Střední/Těžká)', 'Obtiznost (Lehka/Stredni/Tezka)', 'Difficulty');
    const difficulty = normalizeDifficulty(rawDifficulty);

    // If whole row is empty, skip
    if (!question && !rawType && !findColValue(row, 'Možnost A', 'Moznost A')) {
      return;
    }

    if (!question) {
      invalidRows.push({ rowNumber: rowNum, reason: 'Chybí text zadání otázky.' });
      return;
    }

    // Apply smart math preprocessor & syntax validator
    const processedQuestion = preprocessMathText(question);
    const questionSyntax = validateLatexSyntax(processedQuestion);
    if (!questionSyntax.isValid) {
      invalidRows.push({ rowNumber: rowNum, reason: questionSyntax.error!, questionText: question });
      return;
    }

    const rawHint = findColValue(row, 'Nápověda', 'Napoveda');
    const hint = preprocessMathText(rawHint);
    const hintSyntax = validateLatexSyntax(hint);
    if (!hintSyntax.isValid) {
      invalidRows.push({ rowNumber: rowNum, reason: hintSyntax.error!, questionText: question });
      return;
    }

    const rawExplanation = findColValue(row, 'Vysvětlení', 'Vysvetleni');
    const explanation = preprocessMathText(rawExplanation);
    const explSyntax = validateLatexSyntax(explanation);
    if (!explSyntax.isValid) {
      invalidRows.push({ rowNumber: rowNum, reason: explSyntax.error!, questionText: question });
      return;
    }

    const imageUrl = findColValue(row, 'Obrázek', 'Obrazek', 'Image', 'ImageUrl', 'Obrázek URL', 'Obrazek URL');
    const solutionImageUrl = findColValue(row, 'Obrázek řešení', 'Obrazek reseni', 'SolutionImageUrl', 'Obrázek řešení URL', 'Obrazek reseni URL');
    const typeLower = rawType.toLowerCase();

    if (typeLower.includes('výběr') || typeLower.includes('vyber') || typeLower.includes('choice')) {
      const optA = preprocessMathText(findColValue(row, 'Možnost A', 'Moznost A'));
      const optB = preprocessMathText(findColValue(row, 'Možnost B', 'Moznost B'));
      const optC = preprocessMathText(findColValue(row, 'Možnost C', 'Moznost C'));
      const optD = preprocessMathText(findColValue(row, 'Možnost D', 'Moznost D'));
      const ansChoiceRaw = findColValue(row, 'Odpověď (výběr)', 'Odpoved (vyber)', 'Odpověď výběr', 'Odpoved vyber');
      const ansChoice = ansChoiceRaw.toUpperCase().trim();

      if (!optA || !optB) {
        invalidRows.push({ rowNumber: rowNum, reason: 'Pro úlohu s výběrem možností musí být vyplněna alespoň Možnost A a Možnost B.', questionText: question });
        return;
      }

      if (!['A', 'B', 'C', 'D'].includes(ansChoice)) {
        invalidRows.push({ rowNumber: rowNum, reason: `Sloupec 'Odpověď (výběr)' musí striktně obsahovat písmeno A, B, C nebo D. Zadáno: "${ansChoiceRaw || 'prázdné'}".`, questionText: question });
        return;
      }

      let resolvedCorrectAnswer = '';
      if (ansChoice === 'A') resolvedCorrectAnswer = optA;
      else if (ansChoice === 'B') resolvedCorrectAnswer = optB;
      else if (ansChoice === 'C') resolvedCorrectAnswer = optC;
      else if (ansChoice === 'D') resolvedCorrectAnswer = optD;

      if (!resolvedCorrectAnswer) {
        invalidRows.push({ rowNumber: rowNum, reason: `Vybraná správná možnost ${ansChoice} je v souboru prázdná.`, questionText: question });
        return;
      }

      // Check math syntax in options
      for (const [letter, optVal] of [['A', optA], ['B', optB], ['C', optC], ['D', optD]]) {
        if (optVal) {
          const optSyntax = validateLatexSyntax(optVal);
          if (!optSyntax.isValid) {
            invalidRows.push({ rowNumber: rowNum, reason: `Chyba ve vzorci Možnosti ${letter}: ${optSyntax.error}`, questionText: question });
            return;
          }
        }
      }

      validRows.push({
        rowNumber: rowNum,
        subject,
        topic,
        subtopic,
        question: processedQuestion,
        hint,
        explanation,
        imageUrl: imageUrl || undefined,
        type: 'choice',
        options: [optA, optB, optC, optD].filter(Boolean),
        correctAnswer: resolvedCorrectAnswer,
        rawType,
        difficulty
      });
      topicsSet.add(topic);
      subtopicsSet.add(subtopic);
    } else if (typeLower.includes('volná') || typeLower.includes('volna') || typeLower.includes('open')) {
      const rawAnsOpen = findColValue(row, 'Odpověď (volná)', 'Odpoved (volna)', 'Odpověď volná', 'Odpoved volna');
      const ansOpen = preprocessMathText(rawAnsOpen);

      if (!ansOpen) {
        invalidRows.push({ rowNumber: rowNum, reason: 'Pro úlohu s volnou odpovědí chybí hodnota ve sloupci \'Odpověď (volná)\'.', questionText: question });
        return;
      }

      const ansSyntax = validateLatexSyntax(ansOpen);
      if (!ansSyntax.isValid) {
        invalidRows.push({ rowNumber: rowNum, reason: ansSyntax.error!, questionText: question });
        return;
      }

      validRows.push({
        rowNumber: rowNum,
        subject,
        topic,
        subtopic,
        question: processedQuestion,
        hint,
        explanation,
        imageUrl: imageUrl || undefined,
        type: 'open',
        options: [],
        correctAnswer: ansOpen,
        rawType,
        difficulty
      });
      topicsSet.add(topic);
      subtopicsSet.add(subtopic);
    } else if (typeLower.includes('sebe') || typeLower.includes('self')) {
      const rawAnsOpen = findColValue(row, 'Odpověď (volná)', 'Odpoved (volna)', 'Odpověď volná', 'Odpoved volna');
      const ansOpen = rawAnsOpen ? preprocessMathText(rawAnsOpen) : '';

      if (ansOpen) {
        const ansSyntax = validateLatexSyntax(ansOpen);
        if (!ansSyntax.isValid) {
          invalidRows.push({ rowNumber: rowNum, reason: ansSyntax.error!, questionText: question });
          return;
        }
      }

      if (!ansOpen && !explanation && !solutionImageUrl) {
        invalidRows.push({
          rowNumber: rowNum,
          reason: 'Pro úlohu se sebehodnocením vyplňte vzorové řešení v \'Odpověď (volná)\', \'Vysvětlení\' nebo \'Obrázek řešení\'.',
          questionText: question
        });
        return;
      }

      validRows.push({
        rowNumber: rowNum,
        subject,
        topic,
        subtopic,
        question: processedQuestion,
        hint,
        explanation,
        imageUrl: imageUrl || undefined,
        solutionImageUrl: solutionImageUrl || undefined,
        type: 'self_check',
        options: [],
        correctAnswer: ansOpen,
        rawType,
        difficulty
      });
      topicsSet.add(topic);
      subtopicsSet.add(subtopic);
    } else {
      invalidRows.push({ rowNumber: rowNum, reason: `Neznámý typ úlohy: "${rawType}". Zadejte striktně 'výběr', 'volná' nebo 'sebehodnocení'.`, questionText: question });
    }
  });

  return {
    validRows,
    invalidRows,
    totalRows: rawRows.length,
    topicsFound: Array.from(topicsSet),
    subtopicsFound: Array.from(subtopicsSet)
  };
}

export function normalizeSubjectName(input?: string): 'Matematika' | 'Čeština' {
  const s = String(input || '').toLowerCase().trim();
  const clean = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (clean.includes('cesk') || clean.includes('cest') || clean.includes('cj')) {
    return 'Čeština';
  }
  return 'Matematika';
}

export function resolveTopicMatch(
  existingTopics: PracticeTopic[],
  targetSubject: string,
  topicTitle: string
): string | null {
  const normSub = normalizeSubjectName(targetSubject);
  const normTitle = topicTitle.toLowerCase().trim();

  const match = existingTopics.find(t => {
    const tSubject = normalizeSubjectName(t.subjectId);
    const tTitle = (t.title || '').toLowerCase().trim();
    return tSubject === normSub && tTitle === normTitle;
  });

  if (match) return match.id;

  const titleOnlyMatch = existingTopics.find(t => (t.title || '').toLowerCase().trim() === normTitle);
  if (titleOnlyMatch) return titleOnlyMatch.id;

  return null;
}

export function resolveSubtopicMatch(
  existingSubtopics: PracticeSubtopic[],
  topicId: string,
  subtopicTitle: string
): string | null {
  const normTitle = subtopicTitle.toLowerCase().trim();
  const match = existingSubtopics.find(s => {
    return s.topicId === topicId && (s.title || '').toLowerCase().trim() === normTitle;
  });
  return match ? match.id : null;
}

export function mergeStudySteps(
  existingSteps: StudyStep[],
  incomingSteps: StudyStep[]
): { mergedSteps: StudyStep[]; addedCount: number; skippedCount: number } {
  const mergedSteps: StudyStep[] = [...existingSteps];
  let addedCount = 0;
  let skippedCount = 0;

  const normText = (str?: string) => (str || '').toLowerCase().replace(/\s+/g, ' ').trim();

  for (const newStep of incomingSteps) {
    const stepNum = parseInt(newStep.title.replace(/\D/g, ''), 10);
    const normContent = normText(newStep.content);

    const isDuplicate = mergedSteps.some(s => {
      const sNum = parseInt(s.title.replace(/\D/g, ''), 10);
      const sContent = normText(s.content);
      return (!isNaN(stepNum) && !isNaN(sNum) && sNum === stepNum) || (normContent && sContent === normContent);
    });

    if (isDuplicate) {
      skippedCount++;
    } else {
      mergedSteps.push(newStep);
      addedCount++;
    }
  }

  mergedSteps.sort((a, b) => {
    const numA = parseInt(a.title.replace(/\D/g, ''), 10) || 0;
    const numB = parseInt(b.title.replace(/\D/g, ''), 10) || 0;
    return numA - numB;
  });

  return { mergedSteps, addedCount, skippedCount };
}

export async function importPracticeQuestionsToFirestore(
  validRows: ValidatedPracticeRow[],
  userId?: string,
  onProgress?: (msg: string) => void
): Promise<PracticeImportStats> {
  const effectiveUserId = getEffectiveUserId(userId);
  let importedQuestions = 0;
  let skippedDuplicates = 0;
  let topicsCreated = 0;
  let subtopicsCreated = 0;
  const errors: string[] = [];

  const existingTopics = await getTopics();
  const existingSubtopics = await getSubtopics();

  const topicCache = new Map<string, string>();
  existingTopics.forEach(t => {
    const normSub = normalizeSubjectName(t.subjectId);
    topicCache.set(`${normSub}:${t.title.trim().toLowerCase()}`, t.id);
  });

  const subtopicCache = new Map<string, string>();
  existingSubtopics.forEach(s => {
    subtopicCache.set(`${s.topicId}:${s.title.trim().toLowerCase()}`, s.id);
  });

  // Subtopic question duplicate cache: subtopicId -> Set of normalized questions
  const subtopicQuestionsCache = new Map<string, Set<string>>();

  const normQ = (q: { question: string; options?: string[]; correctAnswer?: string; subjectId?: string; subject?: string }) => {
    const subj = normalizeSubjectName(q.subjectId || q.subject);
    const isCzech = subj === 'Čeština';
    const qText = (q.question || '').replace(/\s+/g, ' ').trim();
    const optsText = (q.options || []).map(o => (o || '').replace(/\s+/g, ' ').trim()).join('|');
    const ansText = (q.correctAnswer || '').replace(/\s+/g, ' ').trim();
    const combined = `${qText}__${optsText}__${ansText}`;
    return isCzech ? combined : combined.toLowerCase();
  };

  async function getExistingQuestionsForSubtopic(subId: string): Promise<Set<string>> {
    if (subtopicQuestionsCache.has(subId)) return subtopicQuestionsCache.get(subId)!;
    const questions = await getQuestionsForSubtopic(subId);
    const set = new Set<string>();
    questions.forEach(q => set.add(normQ(q)));
    subtopicQuestionsCache.set(subId, set);
    return set;
  }

  async function ensureTopic(subject: string, topicTitle: string): Promise<string> {
    const normSub = normalizeSubjectName(subject);
    const key = `${normSub}:${topicTitle.trim().toLowerCase()}`;
    if (topicCache.has(key)) return topicCache.get(key)!;

    const foundId = resolveTopicMatch(existingTopics, normSub, topicTitle);
    if (foundId) {
      topicCache.set(key, foundId);
      return foundId;
    }

    onProgress?.(`Vytvářím téma: ${topicTitle}`);
    const newId = await saveTopic({
      subjectId: normSub,
      title: topicTitle.trim(),
      description: `Téma ${topicTitle} pro předmět ${normSub}`,
      isHidden: true
    }, effectiveUserId);
    topicCache.set(key, newId);
    existingTopics.push({
      id: newId,
      title: topicTitle.trim(),
      subjectId: normSub,
      description: `Téma ${topicTitle} pro předmět ${normSub}`,
      order: 0,
      isHidden: true
    });
    topicsCreated++;
    return newId;
  }

  async function ensureSubtopic(subject: string, topicId: string, subtopicTitle: string): Promise<string> {
    const normSub = normalizeSubjectName(subject);
    const key = `${topicId}:${subtopicTitle.trim().toLowerCase()}`;
    if (subtopicCache.has(key)) return subtopicCache.get(key)!;

    const foundId = resolveSubtopicMatch(existingSubtopics, topicId, subtopicTitle);
    if (foundId) {
      subtopicCache.set(key, foundId);
      return foundId;
    }

    onProgress?.(`Vytvářím podtéma: ${subtopicTitle}`);
    const newId = await saveSubtopic({
      subjectId: normSub,
      topicId: topicId,
      title: subtopicTitle.trim(),
      description: `Podtéma ${subtopicTitle}`,
      isHidden: true
    }, effectiveUserId);
    subtopicCache.set(key, newId);
    existingSubtopics.push({
      id: newId,
      title: subtopicTitle.trim(),
      topicId: topicId,
      subjectId: normSub,
      isHidden: true,
      hasStudyMaterial: false,
      description: `Podtéma ${subtopicTitle}`
    });
    subtopicsCreated++;
    return newId;
  }

  for (let i = 0; i < validRows.length; i++) {
    const row = validRows[i];
    try {
      onProgress?.(`Zpracovávám otázku ${i + 1}/${validRows.length}: ${row.question.slice(0, 30)}...`);
      const topicId = await ensureTopic(row.subject, row.topic);
      const subtopicId = await ensureSubtopic(row.subject, topicId, row.subtopic);

      const existingSet = await getExistingQuestionsForSubtopic(subtopicId);
      const normalizedCurrent = normQ(row);

      if (existingSet.has(normalizedCurrent)) {
        skippedDuplicates++;
        continue;
      }

      await saveQuestion({
        subjectId: row.subject,
        topicId: topicId,
        subtopicId: subtopicId,
        type: row.type,
        question: row.question,
        options: row.options,
        correctAnswer: row.correctAnswer,
        hint: row.hint,
        explanation: row.explanation,
        difficulty: row.difficulty || 'Střední',
        imageUrl: row.imageUrl || undefined,
        solutionImageUrl: row.solutionImageUrl || undefined
      }, effectiveUserId);

      existingSet.add(normalizedCurrent);
      importedQuestions++;
    } catch (err: any) {
      console.error(`Chyba při importu řádku ${row.rowNumber}:`, err);
      errors.push(`Řádek ${row.rowNumber}: ${err.message || 'Chyba ukládání do databáze'}`);
    }
  }

  return {
    totalRows: validRows.length,
    importedQuestions,
    skippedDuplicates,
    topicsCreated,
    subtopicsCreated,
    errors
  };
}

// -------------------------------------------------------------
// 2. STUDOVAT - EXCEL PARSER & IMPORTER
// -------------------------------------------------------------

export interface ValidatedStudyRow {
  rowNumber: number;
  subject: string;
  topic: string;
  subtopic: string;
  studyTheory?: string;
  stepNumber: number;
  stepText: string;
  question: string;
  optA: string;
  optB: string;
  optC: string;
  optD: string;
  correctAnswer: string;
  tip: string;
}

export interface StudyExcelParseResult {
  validRows: ValidatedStudyRow[];
  invalidRows: { rowNumber: number; reason: string; stepTitle?: string }[];
  totalRows: number;
  topicsFound: string[];
  subtopicsFound: string[];
  theoriesFound: number;
  stepsFound: number;
}

export interface StudyImportStats {
  totalRows: number;
  importedSteps: number;
  theoriesUpdated: number;
  skippedDuplicates: number;
  topicsCreated: number;
  subtopicsCreated: number;
  subtopicsUpdated: number;
  errors: string[];
}

function hasColHeader(row: any, ...aliases: string[]): boolean {
  if (!row || typeof row !== 'object') return false;
  const norm = (s: string) =>
    s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  const keys = Object.keys(row).map(norm);
  return aliases.some(a => keys.includes(norm(a)));
}

export async function parseStudyStepsExcelFile(file: File): Promise<StudyExcelParseResult> {
  const { readExcelFirstSheetRows } = await import('../utils/excelWorkbook');
  const data = await file.arrayBuffer();
  const rawRows: any[] = await readExcelFirstSheetRows(data, (n) => {
    const lower = n.toLowerCase();
    return (
      lower.includes('stud') ||
      lower.includes('výklad') ||
      lower.includes('vyklad') ||
      lower.includes('teori')
    );
  });
  if (rawRows.length === 0) {
    throw new Error('Vybraný list je prázdný.');
  }

  const firstRow = rawRows[0];
  const hasSubtopicCol = hasColHeader(firstRow, 'Podtéma', 'Podtema');
  const hasStepCols = hasColHeader(firstRow, 'Krok') && hasColHeader(firstRow, 'Text kroku', 'Text');
  const hasTheoryCol = hasColHeader(
    firstRow,
    'Teoretický výklad',
    'Teoreticky vyklad',
    'Teorie',
    'Výklad',
    'Vyklad',
    'Text výkladu',
    'Text vykladu'
  );

  if (!hasSubtopicCol || (!hasStepCols && !hasTheoryCol)) {
    throw new Error('Tento soubor neobsahuje sloupce šablony pro Studium (např. Podtéma, Teoretický výklad nebo Krok a Text kroku). Ujistěte se, že nahráváte správný soubor.');
  }

  const validRows: ValidatedStudyRow[] = [];
  const invalidRows: { rowNumber: number; reason: string; stepTitle?: string }[] = [];
  const topicsSet = new Set<string>();
  const subtopicsSet = new Set<string>();
  const subtopicsWithTheorySet = new Set<string>();
  let stepsFound = 0;

  rawRows.forEach((row, index) => {
    const rowNum = index + 2;
    const rawStep = findColValue(row, 'Krok');
    const stepText = findColValue(row, 'Text kroku', 'Text');
    const rawTheory = findColValue(
      row,
      'Teoretický výklad',
      'Teoreticky vyklad',
      'Teorie',
      'Výklad',
      'Vyklad',
      'Text výkladu',
      'Text vykladu'
    );
    const subject = findColValue(row, 'Předmět', 'Predmet') || 'Matematika';
    const topic = findColValue(row, 'Téma', 'Tema') || 'Obecné téma';
    const subtopic = findColValue(row, 'Podtéma', 'Podtema') || 'Základní výklad';

    if (!rawStep && !stepText && !rawTheory && !findColValue(row, 'Otázka', 'Otazka')) {
      return;
    }

    let processedTheory = '';
    if (rawTheory) {
      processedTheory = preprocessMathText(rawTheory);
      const theorySyntax = validateLatexSyntax(processedTheory);
      if (!theorySyntax.isValid) {
        invalidRows.push({
          rowNumber: rowNum,
          reason: `Chyba ve vzorci teoretického výkladu: ${theorySyntax.error}`,
          stepTitle: 'Teoretický výklad'
        });
        return;
      }
    }

    let stepNumber = 0;
    let processedStepText = '';
    let question = '';
    let optA = '';
    let optB = '';
    let optC = '';
    let optD = '';
    let correctAnswer = '';
    let tip = '';

    const hasStepData = Boolean(rawStep || stepText || findColValue(row, 'Otázka', 'Otazka'));

    if (hasStepData) {
      const stepClean = String(rawStep).replace(/\D/g, '');
      stepNumber = parseInt(stepClean, 10);
      if (isNaN(stepNumber) || stepNumber <= 0) {
        invalidRows.push({ rowNumber: rowNum, reason: `Číslo kroku musí být kladné číslo (např. 1, 2, 3...). Zadáno: "${rawStep || 'prázdné'}".` });
        return;
      }

      if (!stepText) {
        invalidRows.push({ rowNumber: rowNum, reason: 'Chybí text kroku.' });
        return;
      }

      processedStepText = preprocessMathText(stepText);
      const stepSyntax = validateLatexSyntax(processedStepText);
      if (!stepSyntax.isValid) {
        invalidRows.push({ rowNumber: rowNum, reason: `Chyba ve vzorci textu kroku: ${stepSyntax.error}`, stepTitle: `Krok ${stepNumber}` });
        return;
      }

      const rawQuestion = findColValue(row, 'Otázka', 'Otazka');
      question = preprocessMathText(rawQuestion);
      if (question) {
        const qSyntax = validateLatexSyntax(question);
        if (!qSyntax.isValid) {
          invalidRows.push({ rowNumber: rowNum, reason: `Chyba ve vzorci kontrolní otázky: ${qSyntax.error}`, stepTitle: `Krok ${stepNumber}` });
          return;
        }
      }

      optA = preprocessMathText(findColValue(row, 'Možnost A', 'Moznost A'));
      optB = preprocessMathText(findColValue(row, 'Možnost B', 'Moznost B'));
      optC = preprocessMathText(findColValue(row, 'Možnost C', 'Moznost C'));
      optD = preprocessMathText(findColValue(row, 'Možnost D', 'Moznost D'));
      const ansRaw = findColValue(row, 'Odpověď', 'Odpoved');
      const rawTip = findColValue(row, 'Tip', 'Tip lektora');
      tip = preprocessMathText(rawTip);

      if (tip) {
        const tipSyntax = validateLatexSyntax(tip);
        if (!tipSyntax.isValid) {
          invalidRows.push({ rowNumber: rowNum, reason: `Chyba ve vzorci tipu lektora: ${tipSyntax.error}`, stepTitle: `Krok ${stepNumber}` });
          return;
        }
      }

      correctAnswer = ansRaw;
      const upperAns = ansRaw.toUpperCase().trim();
      if (upperAns === 'A' && optA) correctAnswer = optA;
      else if (upperAns === 'B' && optB) correctAnswer = optB;
      else if (upperAns === 'C' && optC) correctAnswer = optC;
      else if (upperAns === 'D' && optD) correctAnswer = optD;
      else if (ansRaw) correctAnswer = preprocessMathText(ansRaw);

      stepsFound++;
    }

    validRows.push({
      rowNumber: rowNum,
      subject,
      topic,
      subtopic,
      studyTheory: processedTheory || undefined,
      stepNumber,
      stepText: processedStepText,
      question,
      optA,
      optB,
      optC,
      optD,
      correctAnswer,
      tip
    });
    topicsSet.add(topic);
    subtopicsSet.add(subtopic);
    if (processedTheory) {
      subtopicsWithTheorySet.add(`${normalizeSubjectName(subject)}::${topic.trim()}::${subtopic.trim()}`);
    }
  });

  return {
    validRows,
    invalidRows,
    totalRows: rawRows.length,
    topicsFound: Array.from(topicsSet),
    subtopicsFound: Array.from(subtopicsSet),
    theoriesFound: subtopicsWithTheorySet.size,
    stepsFound
  };
}

export async function importStudyStepsToFirestore(
  validRows: ValidatedStudyRow[],
  userId?: string,
  onProgress?: (msg: string) => void
): Promise<StudyImportStats> {
  const effectiveUserId = getEffectiveUserId(userId);
  let importedSteps = 0;
  let theoriesUpdated = 0;
  let skippedDuplicates = 0;
  let topicsCreated = 0;
  let subtopicsCreated = 0;
  let subtopicsUpdated = 0;
  const errors: string[] = [];

  const existingTopics = await getTopics();
  const existingSubtopics = await getSubtopics();

  const topicCache = new Map<string, string>();
  existingTopics.forEach(t => {
    const normSub = normalizeSubjectName(t.subjectId);
    topicCache.set(`${normSub}:${t.title.trim().toLowerCase()}`, t.id);
  });

  const subtopicCache = new Map<string, string>();
  existingSubtopics.forEach(s => {
    subtopicCache.set(`${s.topicId}:${s.title.trim().toLowerCase()}`, s.id);
  });

  async function ensureTopic(subject: string, topicTitle: string): Promise<string> {
    const normSub = normalizeSubjectName(subject);
    const key = `${normSub}:${topicTitle.trim().toLowerCase()}`;
    if (topicCache.has(key)) return topicCache.get(key)!;

    const foundId = resolveTopicMatch(existingTopics, normSub, topicTitle);
    if (foundId) {
      topicCache.set(key, foundId);
      return foundId;
    }

    onProgress?.(`Vytvářím téma: ${topicTitle}`);
    const newId = await saveTopic({
      subjectId: normSub,
      title: topicTitle.trim(),
      description: `Téma ${topicTitle} pro předmět ${normSub}`,
      isHidden: true
    }, effectiveUserId);
    topicCache.set(key, newId);
    existingTopics.push({
      id: newId,
      title: topicTitle.trim(),
      subjectId: normSub,
      description: `Téma ${topicTitle} pro předmět ${normSub}`,
      order: 0,
      isHidden: true
    });
    topicsCreated++;
    return newId;
  }

  async function ensureSubtopic(subject: string, topicId: string, subtopicTitle: string): Promise<string> {
    const normSub = normalizeSubjectName(subject);
    const key = `${topicId}:${subtopicTitle.trim().toLowerCase()}`;
    if (subtopicCache.has(key)) return subtopicCache.get(key)!;

    const foundId = resolveSubtopicMatch(existingSubtopics, topicId, subtopicTitle);
    if (foundId) {
      subtopicCache.set(key, foundId);
      return foundId;
    }

    onProgress?.(`Vytvářím podtéma: ${subtopicTitle}`);
    const newId = await saveSubtopic({
      subjectId: normSub,
      topicId: topicId,
      title: subtopicTitle.trim(),
      description: `Podtéma ${subtopicTitle}`,
      isHidden: true
    }, effectiveUserId);
    subtopicCache.set(key, newId);
    existingSubtopics.push({
      id: newId,
      title: subtopicTitle.trim(),
      topicId: topicId,
      subjectId: normSub,
      isHidden: true,
      hasStudyMaterial: true,
      description: `Podtéma ${subtopicTitle}`
    });
    subtopicsCreated++;
    return newId;
  }

  // Group rows by subtopic key: subject::topic::subtopic
  const groups = new Map<string, ValidatedStudyRow[]>();
  validRows.forEach(row => {
    const normSub = normalizeSubjectName(row.subject);
    const key = `${normSub}::${row.topic.trim()}::${row.subtopic.trim()}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  });

  for (const [groupKey, rows] of groups.entries()) {
    try {
      const [subject, topicTitle, subtopicTitle] = groupKey.split('::');
      onProgress?.(`Zpracovávám výklad a kroky pro podtéma: ${subtopicTitle}`);

      const topicId = await ensureTopic(subject, topicTitle);
      const subtopicId = await ensureSubtopic(subject, topicId, subtopicTitle);

      const subtopic = await getSubtopicById(subtopicId);
      const currentSteps: StudyStep[] = subtopic?.studySteps ? [...subtopic.studySteps] : [];

      // Collect non-empty theoretical explanations for this subtopic (deduplicating identical strings)
      const uniqueTheoryBlocks: string[] = [];
      rows.forEach(r => {
        const t = r.studyTheory?.trim();
        if (t && !uniqueTheoryBlocks.includes(t)) {
          uniqueTheoryBlocks.push(t);
        }
      });
      const combinedTheory = uniqueTheoryBlocks.join('\n\n');

      const stepRows = rows.filter(r => r.stepNumber > 0 && r.stepText);
      const incomingSteps: StudyStep[] = stepRows.map(row => ({
        title: `Krok ${row.stepNumber}`,
        content: row.stepText,
        testQuestion: row.question || undefined,
        testOptions: (row.optA && row.optB) ? [row.optA, row.optB, row.optC, row.optD].filter(Boolean) : undefined,
        correctAnswer: row.correctAnswer || undefined,
        tutorTip: row.tip || undefined
      }));

      const { mergedSteps, addedCount, skippedCount } = mergeStudySteps(currentSteps, incomingSteps);
      importedSteps += addedCount;
      skippedDuplicates += skippedCount;

      const hasNewTheory = Boolean(combinedTheory);
      if (addedCount > 0 || hasNewTheory) {
        const updatePayload: Partial<PracticeSubtopic> = {
          id: subtopicId,
          studySteps: mergedSteps,
          hasStudyMaterial: true
        };
        if (hasNewTheory) {
          updatePayload.studyTheory = combinedTheory;
          theoriesUpdated++;
        }
        await saveSubtopic(updatePayload, effectiveUserId);
        subtopicsUpdated++;
      }
    } catch (err: any) {
      console.error(`Chyba při zpracování podtémata ${groupKey}:`, err);
      errors.push(`${groupKey}: ${err.message || 'Chyba zápisu do databáze'}`);
    }
  }

  return {
    totalRows: validRows.length,
    importedSteps,
    theoriesUpdated,
    skippedDuplicates,
    topicsCreated,
    subtopicsCreated,
    subtopicsUpdated,
    errors
  };
}

// -------------------------------------------------------------
// SEED DEFAULT DATA
// -------------------------------------------------------------

export async function seedInitialPracticeData(userId?: string): Promise<void> {
  const effectiveUserId = getEffectiveUserId(userId);
  const existing = await getTopics();
  if (existing.length > 0) return;

  // 1. Český jazyk -> Pravopis a vyjmenovaná slova
  const topicCzId = await saveTopic({
    subjectId: 'Čeština',
    title: 'Pravopis a vyjmenovaná slova',
    description: 'Vyjmenovaná slova, koncovky podstatných a přídavných jmen, shoda přísudku s podmětem.',
    order: 1,
    isHidden: false
  }, effectiveUserId);

  // Seed Czech subtopic with interactive study theory & steps
  const subtopicCzId = await saveSubtopic({
    subjectId: 'Čeština',
    topicId: topicCzId,
    title: 'Vyjmenovaná slova a homofony',
    description: 'Přehled vyjmenovaných slov po B, L, M, P, S, V, Z a časté chytáky u přijímaček.',
    isHidden: false,
    hasStudyMaterial: true,
    studyTheory: 'Vyjmenovaná slova jsou slova domácího původu, v jejichž kořenech se po obojetných souhláskách píše tvrdé Y/Ý. U zkoušek CERMAT se často testují tzv. homofony – slova se stejnou výslovností, ale odlišným významem.',
    studyTips: 'Vždy si prověř význam slova v kontextu celé věty (např. být x bít, mlýn x mlít, pyl x pil).',
    sampleProblem: {
      problem: 'Vyberte možnost, ve které jsou VŠECHNA slova napsána pravopisně správně:',
      options: [
        'Starý mlynář mlel obilí na jemnou mouku.',
        'Starý mlinář mlel obilí na jemnou mouku.',
        'Starý mlynář mlýl obilí na jemnou mouku.',
        'Starý mlynář mlel obilý na jemnou mouku.'
      ],
      correctAnswer: 'Starý mlynář mlel obilí na jemnou mouku.',
      explanation: 'Slovo mlynář je příbuzné k vyjmenovanému slovu mlýn (y). Tvar slovesa je mlel (e), odvozeno od mlít (měkké i, není vyjmenované). Obilí má koncovku -í.'
    },
    studySteps: [
      {
        title: 'Krok 1: Určení kořene',
        content: 'Najděte kořen slova a zjistěte, zda je slovo vyjmenované nebo příbuzné k vyjmenovanému slovu.',
        testQuestion: 'Které z následujících slov je příbuzné k vyjmenovanému slovu BÝT (s tvrdým Y)?',
        testOptions: ['bylina', 'přibíjet', 'bystrý', 'odbíjená'],
        correctAnswer: 'bylina',
        tutorTip: 'Pozor na slova, která znějí podobně – "bít" znamená tlouci (odbíjená, přibíjet), zatímco "být" vyjadřuje existenci či bytí (bylina, blahobyt, nábytek).'
      },
      {
        title: 'Krok 2: Kontextový význam',
        content: 'Dosaďte si význam: jde o stavbu (mlýn) nebo činnost (mlít mouku)?',
        testQuestion: 'Doplňte správné I/Y do věty: "Maminka koupila nový ml___nek na kávu."',
        testOptions: ['mlýnek', 'mlínek', 'mlynek', 'mlinek'],
        correctAnswer: 'mlýnek',
        tutorTip: 'Mlýnek je příbuzné k vyjmenovanému slovu mlýn (proto tvrdé ý). Pozor ale na sloveso mlít, které má měkké i (např. mlel mouku)!'
      },
      {
        title: 'Krok 3: Kontrola koncovek',
        content: 'Zkontrolujte vzory podstatných jmen (obilí podle stavení) a správné psaní koncovek.',
        testQuestion: 'Ve kterém slovním spojení je hrubá pravopisná chyba?',
        testOptions: ['zlaté klasy obylí', 'v čistém obilí', 'na širokém poli', 'se starými mlýny'],
        correctAnswer: 'zlaté klasy obylí',
        tutorTip: 'Slovo obilí je vyjmenované po B a skloňuje se podle měkkého vzoru stavení – koncovka je tedy -í a v kořenu tvrdé y.'
      }
    ],
    order: 1
  }, effectiveUserId);

  // Add sample questions for Czech
  await saveQuestion({
    subjectId: 'Čeština',
    topicId: topicCzId,
    subtopicId: subtopicCzId,
    type: 'choice',
    question: 'Ve které z následujících vět je pravopisná CHYBA?',
    options: [
      'Včely sbíraly sladký pyl z rozkvetlých květů.',
      'Ráno pil horký čaj s medem a citronem.',
      'Slepíš dva roztržené papíry lepidlem?',
      'V trávě se mihl malý ještěr slepíš.'
    ],
    correctAnswer: 'V trávě se mihl malý ještěr slepíš.',
    hint: 'Slepýš je beznohá ještěrka – je to vyjmenované slovo po P.',
    explanation: 'Beznohá ještěrka je slepýš (vyjmenované slovo s tvrdým ý). Tvar "slepíš" je sloveso (slepit lepidlem).',
    difficulty: 'Střední'
  }, effectiveUserId);

  await saveQuestion({
    subjectId: 'Čeština',
    topicId: topicCzId,
    subtopicId: subtopicCzId,
    type: 'open',
    question: 'Napište správný tvar slovesa BÝT / BÍT v minulém čase: "Hodiny na věži právě od____ly půlnoc."',
    options: [],
    correctAnswer: 'odbily',
    hint: 'Hodiny tlukou (odrážejí čas).',
    explanation: 'Hodiny tlukou/odbíjejí čas, proto se píše měkké i (odbily). Odbýt s tvrdým y znamená odfláknout úkol.',
    difficulty: 'Střední'
  }, effectiveUserId);

  // 2. Matematika -> Rovnice a algebraické výrazy
  const topicMathId = await saveTopic({
    subjectId: 'Matematika',
    title: 'Rovnice a výrazy',
    description: 'Lineární rovnice s jednou neznámou, vytýkání před závorku a algebraické vzorce.',
    order: 1,
    isHidden: false
  }, effectiveUserId);

  const subtopicMathId = await saveSubtopic({
    subjectId: 'Matematika',
    topicId: topicMathId,
    title: 'Lineární rovnice a ekvivalentní úpravy',
    description: 'Řešení rovnic se zlomky a závorkami, zkouška správnosti.',
    isHidden: false,
    hasStudyMaterial: true,
    studyTheory: 'Při řešení lineárních rovnic používáme ekvivalentní úpravy: přičtení/odečtení stejného výrazu k oběma stranám a násobení/dělení obou stran nenulovým číslem. Cílem je izolovat neznámou x na jedné straně.',
    studyTips: 'Nezapomeňte při násobení rovnice společným jmenovatelem vynásobit KAŽDÝ člen včetně celých čísel!',
    sampleProblem: {
      problem: 'Řešte rovnici pro reálné x: 3(x - 2) + 4 = 2x + 5',
      options: ['x = 7', 'x = 3', 'x = -1', 'x = 9'],
      correctAnswer: 'x = 7',
      explanation: '3x - 6 + 4 = 2x + 5 => 3x - 2 = 2x + 5 => 3x - 2x = 5 + 2 => x = 7. Zkouška: L = 3(5) + 4 = 19, P = 2(7) + 5 = 19.'
    },
    studySteps: [
      {
        title: 'Krok 1: Roznásobení závorek',
        content: 'Roznásobte číslem 3 závorku (x - 2): dostaneme 3x - 6 + 4.',
        testQuestion: 'Jaký je správný výsledek roznásobení výrazu: 4(2x - 3)?',
        testOptions: ['8x - 12', '8x - 3', '6x - 12', '8x + 12'],
        correctAnswer: '8x - 12',
        tutorTip: 'Nezapomeňte číslem před závorkou vynásobit KAŽDÝ člen uvnitř závorky – jak 2x, tak i -3!'
      },
      {
        title: 'Krok 2: Sloučení čísel a členů',
        content: '-6 + 4 = -2, tedy celá levá strana se zjednoduší na 3x - 2.',
        testQuestion: 'Zjednodušte levou stranu: 3x - 5 + 2x + 8',
        testOptions: ['5x + 3', '5x - 3', 'x + 3', '5x + 13'],
        correctAnswer: '5x + 3',
        tutorTip: 'Sčítejte pouze členy stejného druhu: členy s x dohromady (3x + 2x = 5x) a samotná čísla dohromady (-5 + 8 = +3).'
      },
      {
        title: 'Krok 3: Převedení členů a ekvivalentní úpravy',
        content: 'Odečteme 2x z obou stran a přičteme 2: získáme x = 7.',
        testQuestion: 'Jakou ekvivalentní úpravu provedeme u rovnice 5x + 3 = 18 jako první?',
        testOptions: ['Odečteme 3 od obou stran: 5x = 15', 'Přičteme 3 k oběma stranám: 5x = 21', 'Vydělíme obě strany 3: 5x = 6', 'Odečteme 5: x + 3 = 13'],
        correctAnswer: 'Odečteme 3 od obou stran: 5x = 15',
        tutorTip: 'Chceme-li izolovat neznámou, odstraňujeme nejprve přičítaná či odčítaná čísla pomocí opačných početních operací.'
      },
      {
        title: 'Krok 4: Zkouška správnosti',
        content: 'Dosaďte x = 7 do obou stran původní rovnice a ověřte shodu L = P.',
        testQuestion: 'Jak správně postupujeme při zkoušce správnosti rovnice?',
        testOptions: ['Dosadíme výsledek zvlášť do levé a zvlášť do pravé strany původního zadání', 'Pouze dosadíme do levé strany', 'Přepočítáme výpočet pozpátku', 'Vynásobíme obě strany dvěma'],
        correctAnswer: 'Dosadíme výsledek zvlášť do levé a zvlášť do pravé strany původního zadání',
        tutorTip: 'Zkoušku provádějte vždy dosazením do původního zadání rovnice, nikoli do upravených mezikroků, kde jste mohli udělat chybu.'
      }
    ],
    order: 1
  }, effectiveUserId);

  await saveQuestion({
    subjectId: 'Matematika',
    topicId: topicMathId,
    subtopicId: subtopicMathId,
    type: 'choice',
    question: 'Řešte rovnici: 4(x + 1) - 3 = 2(x + 5) - 1. Jaká je hodnota x?',
    options: ['x = 4', 'x = 3', 'x = 5', 'x = 2'],
    correctAnswer: 'x = 4',
    hint: 'Roznásobte závorky na obou stranách: 4x + 4 - 3 a 2x + 10 - 1.',
    explanation: '4x + 1 = 2x + 9 => 4x - 2x = 9 - 1 => 2x = 8 => x = 4.',
    difficulty: 'Střední'
  }, effectiveUserId);

  await saveQuestion({
    subjectId: 'Matematika',
    topicId: topicMathId,
    subtopicId: subtopicMathId,
    type: 'open',
    question: 'Určete kořen rovnice: 5x - 15 = 2x + 6. Zadejte číslo:',
    options: [],
    correctAnswer: '7',
    hint: 'Převeďte členy s x vlevo a čísla vpravo: 5x - 2x = 6 + 15.',
    explanation: '3x = 21 => x = 21 / 3 => x = 7.',
    difficulty: 'Lehká'
  }, effectiveUserId);
}
