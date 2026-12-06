import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  getDownloadURL,
  ref as storageRef,
  uploadBytes,
} from 'firebase/storage';
import { CERMAT_MATH_FORMULAS } from '../data/cermatFormulas';
import { CERMAT_TESTS, getCermatTestById } from '../data/cermatTests';
import { auth, db, storage } from '../lib/firebase';
import type {
  CermatFormulaSection,
  CermatQuestionEvaluation,
  CermatSelfAssessment,
  CermatTest,
  CermatTestAccessMeta,
  CermatTestLoadResult,
  CermatTestMode,
  CermatUserAttempt,
} from '../types/cermat';
import { evaluateCermatTest } from '../utils/cermatEvaluator';

export interface CermatTestBestScore {
  bestScore: number;
  maxScore: number;
  bestPercentage: number;
  attemptsCount: number;
  lastAttemptId: string;
  lastSubmittedAt: string;
}

export interface CermatTestDraftsByMode {
  exam: CermatUserAttempt | null;
  training: CermatUserAttempt | null;
}

const COLLECTION_ATTEMPTS = 'cermatTestAttempts';
const MAX_LOCAL_HISTORY_ITEMS = 100;
const MAX_SECONDS_BOUND = 14400;
const MAX_FLAGGED_IDS = 60;

let lastKnownCatalogSeeded: boolean | null = null;

// ---------------------------------------------------------------------------
// Storage & UID helpers (SSR/Node-safe & quota-safe)
// ---------------------------------------------------------------------------

function resolveUid(uid?: string | null): string {
  if (typeof uid === 'string') {
    const trimmed = uid.trim();
    if (trimmed.length > 0 && trimmed !== 'guest') {
      return trimmed;
    }
  }
  return 'guest';
}

function isSignedInUid(uid?: string | null): uid is string {
  return resolveUid(uid) !== 'guest';
}

function getStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function getLegacyDraftKey(testId: string, uid?: string | null): string {
  return `proedu_cermat_draft_${resolveUid(uid)}_${testId}`;
}

function getDraftKey(testId: string, uid?: string | null, mode?: CermatTestMode): string {
  if (mode === 'exam' || mode === 'training') {
    return `proedu_cermat_draft_${resolveUid(uid)}_${testId}_${mode}`;
  }
  return getLegacyDraftKey(testId, uid);
}

function getLatestKey(testId: string, uid?: string | null): string {
  return `proedu_cermat_latest_${resolveUid(uid)}_${testId}`;
}

function getHistoryKey(uid?: string | null): string {
  return `proedu_cermat_history_${resolveUid(uid)}`;
}

function readJsonStorage<T>(key: string): T | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJsonStorage(key: string, value: unknown): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

function removeStorageKey(key: string): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
}

// ---------------------------------------------------------------------------
// Data sanitization & normalization helpers
// ---------------------------------------------------------------------------

/**
 * Recursively removes object keys whose value is `undefined` so Firestore
 * `setDoc`/`updateDoc` calls never fail with "Unsupported field value: undefined".
 */
function stripUndefined<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (val !== undefined) {
      result[key] = stripUndefined(val);
    }
  }
  return result as T;
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function normalizeTimestampToIso(val: unknown, fallback?: string): string {
  if (typeof val === 'string' && val.trim().length > 0) {
    return val;
  }
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      // fall through
    }
  }
  return fallback ?? new Date().toISOString();
}

function toEpochMs(iso?: string): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeAttemptRecord(raw: unknown, fallbackId?: string): CermatUserAttempt | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.length > 0 ? obj.id : fallbackId || '';
  if (!id || typeof obj.testId !== 'string' || !obj.testId) return null;
  if (obj.subject !== 'cj' && obj.subject !== 'ma') return null;
  if (obj.mode !== 'exam' && obj.mode !== 'training') return null;
  if (obj.status !== 'in_progress' && obj.status !== 'submitted') return null;

  const startedAt = normalizeTimestampToIso(obj.startedAt);
  const createdAt = normalizeTimestampToIso(obj.createdAt, startedAt);
  const updatedAt = normalizeTimestampToIso(obj.updatedAt, startedAt);
  const submittedAt =
    obj.submittedAt !== undefined && obj.submittedAt !== null
      ? normalizeTimestampToIso(obj.submittedAt, updatedAt)
      : undefined;

  return {
    id,
    uid: typeof obj.uid === 'string' && obj.uid.length > 0 ? obj.uid : 'guest',
    testId: obj.testId,
    subject: obj.subject,
    mode: obj.mode,
    status: obj.status,
    answers: obj.answers && typeof obj.answers === 'object' ? (obj.answers as CermatUserAttempt['answers']) : {},
    flaggedQuestionIds: Array.isArray(obj.flaggedQuestionIds)
      ? obj.flaggedQuestionIds.filter((x): x is string => typeof x === 'string').slice(0, MAX_FLAGGED_IDS)
      : [],
    selfAssessments:
      obj.selfAssessments && typeof obj.selfAssessments === 'object'
        ? (obj.selfAssessments as CermatUserAttempt['selfAssessments'])
        : {},
    checkedQuestionIds: Array.isArray(obj.checkedQuestionIds)
      ? obj.checkedQuestionIds.filter((x): x is string => typeof x === 'string').slice(0, MAX_FLAGGED_IDS)
      : [],
    remainingSeconds: clampNumber(obj.remainingSeconds, 0, MAX_SECONDS_BOUND, 0),
    elapsedSeconds: clampNumber(obj.elapsedSeconds, 0, MAX_SECONDS_BOUND, 0),
    score: clampNumber(obj.score, 0, 100, 0),
    maxScore: clampNumber(obj.maxScore, 1, 100, 50),
    percentage: clampNumber(obj.percentage, 0, 100, 0),
    ...(obj.questionResults && typeof obj.questionResults === 'object'
      ? { questionResults: obj.questionResults as Record<string, CermatQuestionEvaluation> }
      : {}),
    startedAt,
    updatedAt,
    ...(submittedAt ? { submittedAt } : {}),
    createdAt,
  };
}

/**
 * Builds a strictly schema-whitelisted payload matching `isValidCermatAttemptCreate` in `firestore.rules`.
 */
function buildFirestoreAttemptCreatePayload(attempt: CermatUserAttempt, signedInUid: string): Record<string, unknown> {
  const now = new Date().toISOString();
  const startedAt = attempt.startedAt || now;
  const createdAt = attempt.createdAt || startedAt;
  const updatedAt = attempt.updatedAt || now;

  const payload: Record<string, unknown> = {
    id: attempt.id.slice(0, 160),
    uid: signedInUid,
    testId: attempt.testId.slice(0, 120),
    subject: attempt.subject,
    mode: attempt.mode,
    status: attempt.status,
    answers: stripUndefined(attempt.answers || {}),
    flaggedQuestionIds: (Array.isArray(attempt.flaggedQuestionIds) ? attempt.flaggedQuestionIds : []).slice(
      0,
      MAX_FLAGGED_IDS
    ),
    selfAssessments: stripUndefined(attempt.selfAssessments || {}),
    checkedQuestionIds: (Array.isArray(attempt.checkedQuestionIds) ? attempt.checkedQuestionIds : []).slice(
      0,
      MAX_FLAGGED_IDS
    ),
    remainingSeconds: clampNumber(attempt.remainingSeconds, 0, MAX_SECONDS_BOUND, 0),
    elapsedSeconds: clampNumber(attempt.elapsedSeconds, 0, MAX_SECONDS_BOUND, 0),
    score: clampNumber(attempt.score, 0, 100, 0),
    maxScore: clampNumber(attempt.maxScore, 1, 100, 50),
    percentage: clampNumber(attempt.percentage, 0, 100, 0),
    startedAt,
    createdAt,
    updatedAt,
  };

  if (attempt.questionResults) {
    payload.questionResults = stripUndefined(attempt.questionResults);
  }
  if (attempt.submittedAt) {
    payload.submittedAt = attempt.submittedAt;
  } else if (attempt.status === 'submitted') {
    payload.submittedAt = updatedAt;
  }

  return stripUndefined(payload);
}

/**
 * Builds a partial-safe update payload for an `in_progress` attempt transitioning to `in_progress` or `submitted`.
 * Excludes all immutable fields (`id`, `uid`, `testId`, `subject`, `mode`, `createdAt`, `startedAt`).
 */
function buildFirestoreAttemptProgressUpdatePayload(attempt: CermatUserAttempt): Record<string, unknown> {
  const now = attempt.updatedAt || new Date().toISOString();
  const payload: Record<string, unknown> = {
    status: attempt.status,
    answers: stripUndefined(attempt.answers || {}),
    flaggedQuestionIds: (Array.isArray(attempt.flaggedQuestionIds) ? attempt.flaggedQuestionIds : []).slice(
      0,
      MAX_FLAGGED_IDS
    ),
    selfAssessments: stripUndefined(attempt.selfAssessments || {}),
    checkedQuestionIds: (Array.isArray(attempt.checkedQuestionIds) ? attempt.checkedQuestionIds : []).slice(
      0,
      MAX_FLAGGED_IDS
    ),
    remainingSeconds: clampNumber(attempt.remainingSeconds, 0, MAX_SECONDS_BOUND, 0),
    elapsedSeconds: clampNumber(attempt.elapsedSeconds, 0, MAX_SECONDS_BOUND, 0),
    score: clampNumber(attempt.score, 0, 100, 0),
    maxScore: clampNumber(attempt.maxScore, 1, 100, 50),
    percentage: clampNumber(attempt.percentage, 0, 100, 0),
    updatedAt: now,
  };

  if (attempt.questionResults) {
    payload.questionResults = stripUndefined(attempt.questionResults);
  }
  if (attempt.submittedAt) {
    payload.submittedAt = attempt.submittedAt;
  } else if (attempt.status === 'submitted') {
    payload.submittedAt = now;
  }

  return stripUndefined(payload);
}

// ---------------------------------------------------------------------------
// Local history & latest persistence helpers
// ---------------------------------------------------------------------------

function readLocalHistory(uid?: string | null): CermatUserAttempt[] {
  const raw = readJsonStorage<unknown>(getHistoryKey(uid));
  if (!Array.isArray(raw)) return [];
  const items: CermatUserAttempt[] = [];
  for (const entry of raw) {
    const normalized = normalizeAttemptRecord(entry);
    if (normalized && normalized.status === 'submitted') {
      items.push(normalized);
    }
  }
  return items;
}

function upsertLocalHistory(attempt: CermatUserAttempt, uid?: string | null): void {
  const history = readLocalHistory(uid);
  const idx = history.findIndex((item) => item.id === attempt.id);
  if (idx >= 0) {
    history[idx] = attempt;
  } else {
    history.unshift(attempt);
  }
  history.sort(
    (a, b) =>
      toEpochMs(b.submittedAt || b.updatedAt || b.startedAt) -
      toEpochMs(a.submittedAt || a.updatedAt || a.startedAt)
  );
  writeJsonStorage(getHistoryKey(uid), history.slice(0, MAX_LOCAL_HISTORY_ITEMS));
}

function readAllLocalLatest(uid?: string | null): CermatUserAttempt[] {
  const storage = getStorage();
  if (!storage) return [];
  const prefix = `proedu_cermat_latest_${resolveUid(uid)}_`;
  const results: CermatUserAttempt[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      const parsed = readJsonStorage<unknown>(key);
      const normalized = normalizeAttemptRecord(parsed);
      if (normalized && normalized.status === 'submitted') {
        results.push(normalized);
      }
    }
  } catch {
    // Ignore storage enumeration errors
  }
  return results;
}

function pickNewerAttempt(a: CermatUserAttempt | null, b: CermatUserAttempt | null): CermatUserAttempt | null {
  if (!a) return b;
  if (!b) return a;
  return toEpochMs(b.updatedAt) > toEpochMs(a.updatedAt) ? b : a;
}

// ---------------------------------------------------------------------------
// Public Service API
// ---------------------------------------------------------------------------

export function createFreshAttempt(
  test: CermatTest,
  mode: CermatTestMode,
  uid?: string | null
): CermatUserAttempt {
  const now = new Date().toISOString();
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  const safeTestId = test.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  const id = `cermat_${safeTestId}_${Date.now()}_${randomSuffix}`;
  const totalSeconds = clampNumber(Math.round(test.timeLimitMinutes * 60), 0, MAX_SECONDS_BOUND, 3600);

  return {
    id,
    uid: resolveUid(uid),
    testId: test.id,
    subject: test.subject,
    mode,
    status: 'in_progress',
    answers: {},
    flaggedQuestionIds: [],
    selfAssessments: {},
    checkedQuestionIds: [],
    remainingSeconds: totalSeconds,
    elapsedSeconds: 0,
    score: 0,
    maxScore: clampNumber(test.maxPoints, 1, 100, 50),
    percentage: 0,
    startedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

function readDraftFromKey(key: string, testId: string): CermatUserAttempt | null {
  const raw = readJsonStorage<unknown>(key);
  const normalized = normalizeAttemptRecord(raw);
  if (!normalized || normalized.testId !== testId || normalized.status !== 'in_progress') {
    return null;
  }
  return normalized;
}

export function getActiveDraftAttempt(
  testId: string,
  uid?: string | null,
  mode?: CermatTestMode
): CermatUserAttempt | null {
  if (mode === 'exam' || mode === 'training') {
    const modeDraft = readDraftFromKey(getDraftKey(testId, uid, mode), testId);
    if (modeDraft && modeDraft.mode === mode) {
      return modeDraft;
    }
    const legacy = readDraftFromKey(getLegacyDraftKey(testId, uid), testId);
    if (legacy && legacy.mode === mode) {
      return legacy;
    }
    return null;
  }

  const trainingDraft = readDraftFromKey(getDraftKey(testId, uid, 'training'), testId);
  const examDraft = readDraftFromKey(getDraftKey(testId, uid, 'exam'), testId);
  const legacyDraft = readDraftFromKey(getLegacyDraftKey(testId, uid), testId);
  return pickNewerAttempt(pickNewerAttempt(trainingDraft, examDraft), legacyDraft);
}

export function getActiveDraftsByMode(
  testId: string,
  uid?: string | null
): CermatTestDraftsByMode {
  return {
    exam: getActiveDraftAttempt(testId, uid, 'exam'),
    training: getActiveDraftAttempt(testId, uid, 'training'),
  };
}

export function clearDraftAttempt(
  testId: string,
  uid?: string | null,
  mode?: CermatTestMode
): void {
  if (mode === 'exam' || mode === 'training') {
    removeStorageKey(getDraftKey(testId, uid, mode));
    const legacyKey = getLegacyDraftKey(testId, uid);
    const legacy = readDraftFromKey(legacyKey, testId);
    if (legacy && legacy.mode === mode) {
      removeStorageKey(legacyKey);
    }
    return;
  }
  removeStorageKey(getDraftKey(testId, uid, 'exam'));
  removeStorageKey(getDraftKey(testId, uid, 'training'));
  removeStorageKey(getLegacyDraftKey(testId, uid));
}

export async function saveDraftAttempt(
  attempt: CermatUserAttempt,
  uid?: string | null
): Promise<void> {
  const effectiveUid = isSignedInUid(uid) ? uid.trim() : resolveUid(attempt.uid);
  const now = new Date().toISOString();

  const updated: CermatUserAttempt = {
    ...attempt,
    uid: effectiveUid,
    answers: attempt.answers || {},
    flaggedQuestionIds: (Array.isArray(attempt.flaggedQuestionIds) ? attempt.flaggedQuestionIds : []).slice(
      0,
      MAX_FLAGGED_IDS
    ),
    selfAssessments: attempt.selfAssessments || {},
    checkedQuestionIds: (Array.isArray(attempt.checkedQuestionIds) ? attempt.checkedQuestionIds : []).slice(
      0,
      MAX_FLAGGED_IDS
    ),
    remainingSeconds: clampNumber(attempt.remainingSeconds, 0, MAX_SECONDS_BOUND, 0),
    elapsedSeconds: clampNumber(attempt.elapsedSeconds, 0, MAX_SECONDS_BOUND, 0),
    startedAt: attempt.startedAt || now,
    createdAt: attempt.createdAt || attempt.startedAt || now,
    updatedAt: now,
  };

  // Synchronous localStorage save first so reloads / beforeunload never lose state
  if (updated.status === 'in_progress') {
    writeJsonStorage(getDraftKey(updated.testId, effectiveUid, updated.mode), updated);
    const legacyKey = getLegacyDraftKey(updated.testId, effectiveUid);
    const legacy = readDraftFromKey(legacyKey, updated.testId);
    if (legacy && legacy.mode === updated.mode) {
      removeStorageKey(legacyKey);
    }
  }

  if (!isSignedInUid(uid)) {
    return;
  }

  try {
    const ref = doc(db, COLLECTION_ATTEMPTS, updated.id);
    const payload = buildFirestoreAttemptCreatePayload(updated, uid.trim());
    await setDoc(ref, payload);
  } catch (err) {
    console.warn('[CermatTestService] Failed to sync draft attempt to Firestore:', err);
  }
}

export async function submitCermatAttempt(
  test: CermatTest,
  attempt: CermatUserAttempt,
  uid?: string | null
): Promise<CermatUserAttempt> {
  const evaluation = evaluateCermatTest(test, attempt.answers || {}, attempt.selfAssessments || {});
  const now = new Date().toISOString();
  const effectiveUid = isSignedInUid(uid) ? uid.trim() : resolveUid(attempt.uid);

  const submitted: CermatUserAttempt = {
    ...attempt,
    uid: effectiveUid,
    testId: test.id,
    subject: test.subject,
    status: 'submitted',
    answers: attempt.answers || {},
    flaggedQuestionIds: (Array.isArray(attempt.flaggedQuestionIds) ? attempt.flaggedQuestionIds : []).slice(
      0,
      MAX_FLAGGED_IDS
    ),
    selfAssessments: attempt.selfAssessments || {},
    checkedQuestionIds: (Array.isArray(attempt.checkedQuestionIds) ? attempt.checkedQuestionIds : []).slice(
      0,
      MAX_FLAGGED_IDS
    ),
    remainingSeconds: clampNumber(attempt.remainingSeconds, 0, MAX_SECONDS_BOUND, 0),
    elapsedSeconds: clampNumber(attempt.elapsedSeconds, 0, MAX_SECONDS_BOUND, 0),
    score: clampNumber(evaluation.totalEarnedPoints, 0, 100, 0),
    maxScore: clampNumber(evaluation.maxPoints, 1, 100, test.maxPoints),
    percentage: clampNumber(evaluation.percentage, 0, 100, 0),
    questionResults: stripUndefined(evaluation.questionResults),
    startedAt: attempt.startedAt || now,
    createdAt: attempt.createdAt || attempt.startedAt || now,
    submittedAt: now,
    updatedAt: now,
  };

  // Persist locally immediately and remove active draft for the submitted mode only
  writeJsonStorage(getLatestKey(test.id, effectiveUid), submitted);
  upsertLocalHistory(submitted, effectiveUid);
  clearDraftAttempt(test.id, effectiveUid, attempt.mode);
  if (attempt.uid && attempt.uid !== effectiveUid) {
    clearDraftAttempt(test.id, attempt.uid, attempt.mode);
  }

  if (isSignedInUid(uid)) {
    const signedInUid = uid.trim();
    try {
      const ref = doc(db, COLLECTION_ATTEMPTS, submitted.id);
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        await setDoc(ref, buildFirestoreAttemptCreatePayload(submitted, signedInUid));
      } else if (existing.data()?.status === 'in_progress') {
        await updateDoc(ref, buildFirestoreAttemptProgressUpdatePayload(submitted));
      }
    } catch (err) {
      console.warn('[CermatTestService] Failed to sync submitted attempt to Firestore:', err);
    }
  }

  return submitted;
}

export async function updateAttemptSelfAssessment(
  test: CermatTest,
  attempt: CermatUserAttempt,
  questionId: string,
  rubric: CermatSelfAssessment,
  uid?: string | null
): Promise<CermatUserAttempt> {
  const nextSelfAssessments: Record<string, CermatSelfAssessment> = {
    ...(attempt.selfAssessments || {}),
    [questionId]: { ...rubric },
  };
  const evaluation = evaluateCermatTest(test, attempt.answers || {}, nextSelfAssessments);
  const now = new Date().toISOString();
  const effectiveUid = isSignedInUid(uid) ? uid.trim() : resolveUid(attempt.uid);

  const updated: CermatUserAttempt = {
    ...attempt,
    uid: effectiveUid,
    selfAssessments: nextSelfAssessments,
    score: clampNumber(evaluation.totalEarnedPoints, 0, 100, 0),
    maxScore: clampNumber(evaluation.maxPoints, 1, 100, attempt.maxScore || test.maxPoints),
    percentage: clampNumber(evaluation.percentage, 0, 100, 0),
    questionResults: stripUndefined(evaluation.questionResults),
    updatedAt: now,
  };

  if (updated.status === 'submitted') {
    const currentLatest = normalizeAttemptRecord(readJsonStorage<unknown>(getLatestKey(test.id, effectiveUid)));
    if (!currentLatest || currentLatest.id === updated.id) {
      writeJsonStorage(getLatestKey(test.id, effectiveUid), updated);
    }
    upsertLocalHistory(updated, effectiveUid);
  } else {
    writeJsonStorage(getDraftKey(test.id, effectiveUid), updated);
  }

  if (isSignedInUid(uid)) {
    try {
      const ref = doc(db, COLLECTION_ATTEMPTS, updated.id);
      // Partial-safe update sending ONLY the 5 post-submit fields allowed by firestore.rules
      await updateDoc(
        ref,
        stripUndefined({
          selfAssessments: updated.selfAssessments,
          score: updated.score,
          percentage: updated.percentage,
          questionResults: updated.questionResults,
          updatedAt: updated.updatedAt,
        })
      );
    } catch (err) {
      console.warn('[CermatTestService] Failed to sync self-assessment update to Firestore:', err);
    }
  }

  return updated;
}

export async function loadLatestSubmittedAttempt(
  testId: string,
  uid?: string | null,
  attemptId?: string | null
): Promise<CermatUserAttempt | null> {
  const effectiveUid = resolveUid(uid);
  const localHistory = readLocalHistory(effectiveUid);
  const localLatestRaw = normalizeAttemptRecord(readJsonStorage<unknown>(getLatestKey(testId, effectiveUid)));
  const localLatest =
    localLatestRaw && localLatestRaw.testId === testId && localLatestRaw.status === 'submitted'
      ? localLatestRaw
      : null;

  let localMatch: CermatUserAttempt | null = null;
  if (attemptId) {
    localMatch =
      localHistory.find((item) => item.id === attemptId && item.testId === testId) ||
      (localLatest && localLatest.id === attemptId ? localLatest : null);
  } else {
    const historyForTest = localHistory.filter((item) => item.testId === testId);
    const newestFromHistory = historyForTest[0] || null;
    localMatch = pickNewerAttempt(localLatest, newestFromHistory);
  }

  if (!isSignedInUid(uid)) {
    return localMatch;
  }

  const signedInUid = uid.trim();
  try {
    if (attemptId) {
      const snap = await getDoc(doc(db, COLLECTION_ATTEMPTS, attemptId));
      if (snap.exists()) {
        const remote = normalizeAttemptRecord(snap.data(), snap.id);
        if (remote && remote.uid === signedInUid && remote.testId === testId && remote.status === 'submitted') {
          return pickNewerAttempt(remote, localMatch);
        }
      }
      return localMatch;
    }

    const q = query(
      collection(db, COLLECTION_ATTEMPTS),
      where('uid', '==', signedInUid),
      where('testId', '==', testId),
      orderBy('startedAt', 'desc'),
      limit(5)
    );
    const snap = await getDocs(q);
    let remoteBest: CermatUserAttempt | null = null;
    for (const d of snap.docs) {
      const normalized = normalizeAttemptRecord(d.data(), d.id);
      if (!normalized || normalized.status !== 'submitted') continue;
      if (!remoteBest) {
        remoteBest = normalized;
      } else {
        const curTs = toEpochMs(normalized.submittedAt || normalized.updatedAt || normalized.startedAt);
        const bestTs = toEpochMs(remoteBest.submittedAt || remoteBest.updatedAt || remoteBest.startedAt);
        if (curTs > bestTs) {
          remoteBest = normalized;
        }
      }
    }

    if (remoteBest && localMatch && remoteBest.id === localMatch.id) {
      return pickNewerAttempt(remoteBest, localMatch);
    }
    if (remoteBest && localMatch) {
      const rTs = toEpochMs(remoteBest.submittedAt || remoteBest.startedAt);
      const lTs = toEpochMs(localMatch.submittedAt || localMatch.startedAt);
      return lTs > rTs ? localMatch : remoteBest;
    }
    return remoteBest || localMatch;
  } catch (err) {
    console.warn('[CermatTestService] Firestore loadLatestSubmittedAttempt fallback to localStorage:', err);
    return localMatch;
  }
}

export async function loadBestScoresByTest(
  uid?: string | null
): Promise<Record<string, CermatTestBestScore>> {
  const effectiveUid = resolveUid(uid);
  const byAttemptId = new Map<string, CermatUserAttempt>();

  const addAttempt = (attempt: CermatUserAttempt) => {
    if (attempt.status !== 'submitted') return;
    const existing = byAttemptId.get(attempt.id);
    if (!existing || toEpochMs(attempt.updatedAt) > toEpochMs(existing.updatedAt)) {
      byAttemptId.set(attempt.id, attempt);
    }
  };

  for (const item of readLocalHistory(effectiveUid)) {
    addAttempt(item);
  }
  for (const item of readAllLocalLatest(effectiveUid)) {
    addAttempt(item);
  }

  if (isSignedInUid(uid)) {
    try {
      const q = query(
        collection(db, COLLECTION_ATTEMPTS),
        where('uid', '==', uid.trim()),
        orderBy('startedAt', 'desc'),
        limit(100)
      );
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        const normalized = normalizeAttemptRecord(d.data(), d.id);
        if (normalized && normalized.status === 'submitted') {
          addAttempt(normalized);
        }
      }
    } catch (err) {
      console.warn('[CermatTestService] Firestore loadBestScoresByTest fallback to localStorage:', err);
    }
  }

  const bestByTest: Record<string, CermatTestBestScore> = {};

  for (const attempt of byAttemptId.values()) {
    const submittedTs = attempt.submittedAt || attempt.updatedAt || attempt.startedAt;
    const existing = bestByTest[attempt.testId];
    if (!existing) {
      bestByTest[attempt.testId] = {
        bestScore: attempt.score,
        maxScore: attempt.maxScore,
        bestPercentage: attempt.percentage,
        attemptsCount: 1,
        lastAttemptId: attempt.id,
        lastSubmittedAt: submittedTs,
      };
    } else {
      existing.attemptsCount += 1;
      if (
        attempt.score > existing.bestScore ||
        (attempt.score === existing.bestScore && attempt.percentage > existing.bestPercentage)
      ) {
        existing.bestScore = attempt.score;
        existing.maxScore = attempt.maxScore;
        existing.bestPercentage = attempt.percentage;
      }
      if (toEpochMs(submittedTs) > toEpochMs(existing.lastSubmittedAt)) {
        existing.lastAttemptId = attempt.id;
        existing.lastSubmittedAt = submittedTs;
      }
    }
  }

  return bestByTest;
}

// ---------------------------------------------------------------------------
// API helpers (auth headers & Czech error parsing)
// ---------------------------------------------------------------------------

async function getOptionalAuthHeaders(): Promise<Record<string, string>> {
  try {
    const user = auth?.currentUser;
    if (!user) return {};
    const token = await user.getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

async function getRequiredAuthHeaders(): Promise<Record<string, string>> {
  const user = auth?.currentUser;
  if (!user) {
    throw new Error('Pro tuto akci musíte být přihlášen jako učitel.');
  }
  let token: string | null = null;
  try {
    token = await user.getIdToken();
  } catch {
    token = null;
  }
  if (!token) {
    throw new Error('Nepodařilo se ověřit přihlášení učitele. Přihlaste se prosím znovu.');
  }
  return {
    Authorization: `Bearer ${token}`,
  };
}

async function parseApiErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: unknown; message?: unknown };
    if (typeof data?.error === 'string' && data.error.trim().length > 0) {
      return data.error.trim();
    }
    if (typeof data?.message === 'string' && data.message.trim().length > 0) {
      return data.message.trim();
    }
  } catch {
    // Ignore JSON parse errors on non-JSON responses
  }
  if (res.status === 401) {
    return 'Přihlášení vypršelo nebo není platné. Přihlaste se prosím znovu.';
  }
  if (res.status === 403) {
    return 'K této operaci nemáte učitelská oprávnění.';
  }
  if (res.status === 413) {
    return 'Odesílaný test je příliš velký (překročen limit velikosti).';
  }
  return fallback;
}

// ---------------------------------------------------------------------------
// Public & Admin CERMAT Catalog / Formulas API
// ---------------------------------------------------------------------------

function toLockedCatalogPreview(test: CermatTest): CermatTest {
  return {
    ...test,
    questions: [],
    parentContexts: [],
    questionCount: Array.isArray(test.questions) && test.questions.length > 0
      ? test.questions.length
      : test.officialQuestionCount,
    locked: true,
  };
}

export async function loadUserTestCatalog(
  _uid?: string | null,
  options?: { hasPaidAccess?: boolean }
): Promise<CermatTest[]> {
  const hasPaidAccess = Boolean(options?.hasPaidAccess);
  const rawStaticTests = Array.isArray(CERMAT_TESTS)
    ? CERMAT_TESTS.filter((t) => t.isPublic === true && t.isHidden !== true && t.isLinkOnly !== true)
    : [];
  const fallbackStaticTests = hasPaidAccess
    ? rawStaticTests.map((t) => ({ ...t, locked: false }))
    : rawStaticTests.map(toLockedCatalogPreview);

  try {
    const headers = await getOptionalAuthHeaders();
    const res = await fetch('/api/cermat-tests', { headers });
    if (!res.ok) {
      return fallbackStaticTests;
    }
    const data = (await res.json()) as { tests?: unknown; seeded?: unknown };
    const seeded = Boolean(data?.seeded);
    lastKnownCatalogSeeded = seeded;
    const tests = Array.isArray(data?.tests) ? (data.tests as CermatTest[]) : [];

    if (seeded) {
      return tests;
    }
    return tests.length > 0 ? tests : fallbackStaticTests;
  } catch {
    // Gracefully fall back to static catalog previews when offline or in non-browser tests
    return fallbackStaticTests;
  }
}

export async function fetchCermatTestDetail(
  testId: string,
  options?: { uid?: string | null; shareToken?: string | null }
): Promise<CermatTestLoadResult> {
  const trimmed = typeof testId === 'string' ? testId.trim() : '';
  if (!trimmed) {
    return { test: null, status: 'not_found' };
  }

  const shareToken =
    typeof options?.shareToken === 'string' ? options.shareToken.trim() : '';
  const querySuffix = shareToken ? `?token=${encodeURIComponent(shareToken)}` : '';

  try {
    const headers = await getOptionalAuthHeaders();
    const res = await fetch(`/api/cermat-tests/${encodeURIComponent(trimmed)}${querySuffix}`, {
      headers,
    });

    if (res.ok) {
      const data = (await res.json()) as { test?: CermatTest | null; seeded?: unknown };
      if (typeof data?.seeded === 'boolean') {
        lastKnownCatalogSeeded = data.seeded;
      }
      if (data?.test) {
        return { test: data.test, status: 'ok' };
      }
      if (data?.seeded === false) {
        const staticTest = getCermatTestById(trimmed) ?? null;
        return { test: staticTest, status: staticTest ? 'ok' : 'not_found' };
      }
      return { test: null, status: 'not_found' };
    }

    if (res.status === 403) {
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        testMeta?: CermatTestAccessMeta;
      };
      return {
        test: null,
        status: 'locked',
        error:
          data?.error ||
          'Přijímačkové testy jsou dostupné pro předplatitele ProEducator Premium.',
        testMeta: data?.testMeta,
      };
    }

    if (res.status === 401) {
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        testMeta?: CermatTestAccessMeta;
      };
      return {
        test: null,
        status: 'auth_required',
        error:
          data?.error ||
          'Pro otevření tohoto sdíleného testu se prosím přihlas nebo zdarma zaregistruj.',
        testMeta: data?.testMeta,
      };
    }

    if (res.status === 404) {
      const errData = (await res.json().catch(() => ({}))) as { seeded?: unknown };
      if (typeof errData?.seeded === 'boolean') {
        lastKnownCatalogSeeded = errData.seeded;
      }
      if (errData?.seeded === false) {
        // Katalog ještě nebyl naseedován do Firestore – použij výchozí statický test
        const staticTest = getCermatTestById(trimmed) ?? null;
        return { test: staticTest, status: staticTest ? 'ok' : 'not_found' };
      }
      return { test: null, status: 'not_found' };
    }

    return {
      test: null,
      status: 'error',
      error: await parseApiErrorMessage(res, 'Nepodařilo se načíst zadání testu.'),
    };
  } catch {
    return {
      test: null,
      status: 'error',
      error: 'Nepodařilo se spojit se serverem při načítání testu.',
    };
  }
}

export async function loadCermatTestById(
  testId: string,
  uid?: string | null,
  options?: { shareToken?: string | null }
): Promise<CermatTest | null> {
  const result = await fetchCermatTestDetail(testId, {
    uid,
    shareToken: options?.shareToken,
  });
  return result.test;
}

export async function loadCermatFormulas(): Promise<CermatFormulaSection[]> {
  const staticFormulas = Array.isArray(CERMAT_MATH_FORMULAS) ? [...CERMAT_MATH_FORMULAS] : [];

  try {
    const res = await fetch('/api/cermat-formulas');
    if (!res.ok) {
      return staticFormulas;
    }
    const data = (await res.json()) as { sections?: unknown };
    if (Array.isArray(data?.sections) && data.sections.length > 0) {
      return data.sections as CermatFormulaSection[];
    }
    return staticFormulas;
  } catch {
    return staticFormulas;
  }
}

export async function adminFetchAllCermatTests(): Promise<{ tests: CermatTest[]; seeded: boolean }> {
  const headers = await getRequiredAuthHeaders();
  const res = await fetch('/api/admin/cermat-tests', { headers });
  if (!res.ok) {
    throw new Error(await parseApiErrorMessage(res, 'Nepodařilo se načíst seznam přijímačkových testů.'));
  }
  const data = (await res.json()) as { tests?: unknown; seeded?: unknown };
  const seeded = Boolean(data?.seeded);
  lastKnownCatalogSeeded = seeded;
  return {
    tests: Array.isArray(data?.tests) ? (data.tests as CermatTest[]) : [],
    seeded,
  };
}

export async function adminCreateCermatTest(test: CermatTest): Promise<CermatTest> {
  const authHeaders = await getRequiredAuthHeaders();
  const res = await fetch('/api/admin/cermat-tests', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify(stripUndefined(test)),
  });
  if (!res.ok) {
    throw new Error(await parseApiErrorMessage(res, 'Nepodařilo se vytvořit nový test.'));
  }
  lastKnownCatalogSeeded = true;
  const data = (await res.json()) as { test?: CermatTest };
  if (!data?.test) {
    throw new Error('Server nevrátil vytvořený test.');
  }
  return data.test;
}

export async function adminUpdateCermatTest(
  testId: string,
  test: CermatTest,
  options?: { regenerateShareToken?: boolean }
): Promise<CermatTest> {
  const trimmed = typeof testId === 'string' ? testId.trim() : '';
  if (!trimmed) {
    throw new Error('Chybí ID testu pro úpravu.');
  }
  const authHeaders = await getRequiredAuthHeaders();
  const payload = stripUndefined({
    ...test,
    id: trimmed,
    ...(options?.regenerateShareToken ? { regenerateShareToken: true } : {}),
  });
  const res = await fetch(`/api/admin/cermat-tests/${encodeURIComponent(trimmed)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseApiErrorMessage(res, 'Nepodařilo se uložit změny testu.'));
  }
  lastKnownCatalogSeeded = true;
  const data = (await res.json()) as { test?: CermatTest };
  if (!data?.test) {
    throw new Error('Server nevrátil uložený test.');
  }
  return data.test;
}

export async function adminDeleteCermatTest(testId: string): Promise<void> {
  const trimmed = typeof testId === 'string' ? testId.trim() : '';
  if (!trimmed) {
    throw new Error('Chybí ID testu pro smazání.');
  }
  const authHeaders = await getRequiredAuthHeaders();
  const res = await fetch(`/api/admin/cermat-tests/${encodeURIComponent(trimmed)}`, {
    method: 'DELETE',
    headers: authHeaders,
  });
  if (!res.ok) {
    throw new Error(await parseApiErrorMessage(res, 'Nepodařilo se smazat test.'));
  }
  lastKnownCatalogSeeded = true;
}

export async function adminSeedDefaultCermatTests(
  tests: CermatTest[],
  formulas: CermatFormulaSection[],
  overwrite?: boolean
): Promise<{ importedTests: number; skippedTests: number; seededFormulas: boolean }> {
  const authHeaders = await getRequiredAuthHeaders();
  const res = await fetch('/api/admin/cermat-tests/seed', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify(
      stripUndefined({
        tests,
        formulas,
        overwrite: Boolean(overwrite),
      })
    ),
  });
  if (!res.ok) {
    throw new Error(await parseApiErrorMessage(res, 'Nepodařilo se naimportovat výchozí testy.'));
  }
  lastKnownCatalogSeeded = true;
  const data = (await res.json()) as {
    importedTests?: unknown;
    skippedTests?: unknown;
    seededFormulas?: unknown;
  };
  return {
    importedTests: Number(data?.importedTests || 0),
    skippedTests: Number(data?.skippedTests || 0),
    seededFormulas: Boolean(data?.seededFormulas),
  };
}

export const ALLOWED_CERMAT_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export const MAX_CERMAT_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_CERMAT_IMAGE_DIMENSION = 2000;

export function validateCermatImageFile(
  file: Pick<File, 'type' | 'size' | 'name'> | null | undefined
): { ok: boolean; error?: string } {
  if (!file) {
    return { ok: false, error: 'Vyberte prosím soubor s obrázkem.' };
  }
  const mime = (file.type || '').toLowerCase();
  if (!(ALLOWED_CERMAT_IMAGE_TYPES as readonly string[]).includes(mime)) {
    return {
      ok: false,
      error: 'Podporované jsou pouze obrázky JPG, PNG, WebP nebo GIF.',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'Soubor obrázku je prázdný.' };
  }
  if (file.size > MAX_CERMAT_IMAGE_BYTES) {
    return {
      ok: false,
      error: 'Obrázek je příliš velký. Maximální velikost je 10 MB.',
    };
  }
  return { ok: true };
}

function extensionForImageMime(mime: string): string {
  switch (mime.toLowerCase()) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/gif':
      return 'gif';
    default:
      return 'jpg';
  }
}

async function maybeDownscaleCermatImage(file: File): Promise<{ blob: Blob; contentType: string }> {
  const mime = (file.type || 'image/jpeg').toLowerCase();
  // Zachovej animované GIFy nebo prostředí bez prohlížečového DOM/Canvas beze změny
  if (mime === 'image/gif' || typeof document === 'undefined' || typeof Image === 'undefined') {
    return { blob: file, contentType: mime };
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const origW = img.naturalWidth || img.width;
        const origH = img.naturalHeight || img.height;
        if (
          !origW ||
          !origH ||
          (origW <= MAX_CERMAT_IMAGE_DIMENSION && origH <= MAX_CERMAT_IMAGE_DIMENSION)
        ) {
          URL.revokeObjectURL(objectUrl);
          resolve({ blob: file, contentType: mime });
          return;
        }

        const scale = MAX_CERMAT_IMAGE_DIMENSION / Math.max(origW, origH);
        const targetW = Math.max(1, Math.round(origW * scale));
        const targetH = Math.max(1, Math.round(origH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve({ blob: file, contentType: mime });
          return;
        }
        if (mime === 'image/jpeg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetW, targetH);
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const outputMime = mime === 'image/png' ? 'image/png' : mime === 'image/webp' ? 'image/webp' : 'image/jpeg';
        canvas.toBlob(
          (resized) => {
            URL.revokeObjectURL(objectUrl);
            if (resized && resized.size > 0 && resized.size < file.size) {
              resolve({ blob: resized, contentType: outputMime });
            } else {
              resolve({ blob: file, contentType: mime });
            }
          },
          outputMime,
          outputMime === 'image/png' ? undefined : 0.88
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve({ blob: file, contentType: mime });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ blob: file, contentType: mime });
    };
    img.src = objectUrl;
  });
}

/**
 * Nahraje fotku/obrázek k úloze nebo podkladu CERMAT testu do Firebase Storage
 * pod učitelským jmenným prostorem `questions/{teacherUid}/cermat/...` s povinným ownerId metadata.
 */
export async function uploadCermatTestImage(
  file: File,
  options?: { scope?: 'question' | 'context'; itemId?: string }
): Promise<string> {
  const validation = validateCermatImageFile(file);
  if (!validation.ok) {
    throw new Error(validation.error || 'Neplatný soubor obrázku.');
  }

  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Pro nahrání fotky musíte být přihlášeni jako učitel.');
  }

  const { blob, contentType } = await maybeDownscaleCermatImage(file);
  const scope = options?.scope === 'context' ? 'ctx' : 'q';
  const safeItem = String(options?.itemId || 'img')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 32) || 'img';
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  const ext = extensionForImageMime(contentType);
  const objectPath = `questions/${uid}/cermat/${scope}_${safeItem}_${Date.now()}_${randomSuffix}.${ext}`;

  const fileRef = storageRef(storage, objectPath);
  await uploadBytes(fileRef, blob, {
    contentType,
    customMetadata: {
      ownerId: uid,
    },
  });
  return getDownloadURL(fileRef);
}

export async function adminSaveCermatFormulas(
  sections: CermatFormulaSection[]
): Promise<CermatFormulaSection[]> {
  const authHeaders = await getRequiredAuthHeaders();
  const res = await fetch('/api/admin/cermat-formulas', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify(stripUndefined({ sections })),
  });
  if (!res.ok) {
    throw new Error(await parseApiErrorMessage(res, 'Nepodařilo se uložit přehled vzorců.'));
  }
  const data = (await res.json()) as { sections?: unknown };
  return Array.isArray(data?.sections) ? (data.sections as CermatFormulaSection[]) : sections;
}
