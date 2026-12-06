import { describe, test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  setLogLevel,
} from 'firebase/firestore';
import type { CermatTest } from '../src/types/cermat';
import {
  clearDraftAttempt,
  createFreshAttempt,
  getActiveDraftAttempt,
  getActiveDraftsByMode,
  loadBestScoresByTest,
  loadLatestSubmittedAttempt,
  loadUserTestCatalog,
  saveDraftAttempt,
  submitCermatAttempt,
  updateAttemptSelfAssessment,
} from '../src/services/cermatTestService';

const emulatorHostRaw = (process.env.FIRESTORE_EMULATOR_HOST || '').trim();
const hasEmulator = emulatorHostRaw.length > 0;

function parseEmulatorHostPort(raw: string): { host: string; port: number } {
  const cleaned = raw.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  if (cleaned.startsWith('[')) {
    const endBracket = cleaned.indexOf(']');
    const host = cleaned.slice(1, endBracket);
    const port = Number(cleaned.slice(endBracket + 2)) || 8080;
    return { host, port };
  }
  const lastColon = cleaned.lastIndexOf(':');
  if (lastColon === -1) return { host: cleaned, port: 8080 };
  return {
    host: cleaned.slice(0, lastColon),
    port: Number(cleaned.slice(lastColon + 1)) || 8080,
  };
}

function createMemoryStorage(options?: { throwOnSet?: boolean }): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      if (options?.throwOnSet) {
        throw new Error('QuotaExceededError');
      }
      store.set(key, String(value));
    },
  };
}

const SAMPLE_MATH_TEST: CermatTest = {
  id: 'cermat-ma-test-sample',
  slug: 'cermat-ma-test-sample',
  title: 'Testový vzorek MA',
  subject: 'ma',
  year: 2026,
  termLabel: '2026 – 1. řádný termín',
  officialQuestionCount: 2,
  maxPoints: 5,
  timeLimitMinutes: 70,
  description: 'Ukázkový test pro ověření služby.',
  isPublic: true,
  parentContexts: [],
  questions: [
    {
      id: 'q1',
      number: 1,
      displayNumber: '1',
      type: 'single_choice',
      prompt: 'Kolik je 2 + 2?',
      maxPoints: 2,
      options: [
        { key: 'A', text: '3' },
        { key: 'B', text: '4' },
        { key: 'C', text: '5' },
        { key: 'D', text: '6' },
      ],
      correctKey: 'B',
      solutionSteps: ['2 + 2 = 4.'],
    },
    {
      id: 'q2',
      number: 2,
      displayNumber: '2',
      type: 'geometry_construction',
      prompt: 'Sestrojte trojúhelník ABC.',
      instructions: 'Rýsujte na papír pomocí kružítka a pravítka.',
      maxPoints: 3,
      controlSubquestion: {
        prompt: 'Jaký je počet řešení?',
        inputType: 'number',
        acceptedAnswers: ['2'],
        points: 1,
      },
      selfAssessmentRubric: [
        { id: 'r1', criterion: 'Sestrojena základna AB správné délky', points: 1 },
        { id: 'r2', criterion: 'Vyznačen vrchol C a obtažen trojúhelník', points: 1 },
      ],
      solutionSteps: ['Narýsujte AB a oblouky pro vrchol C.'],
    },
  ],
};

// =============================================================================
// 1. STRUCTURAL VERIFICATION (firestore.rules & firestore.indexes.json)
// =============================================================================
describe('CERMAT Firestore Rules & Indexes Structural Verification', () => {
  test('firestore.rules defines strict rules for cermatTests & cermatTestAttempts without open reads', () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

    assert.ok(
      rules.includes('match /cermatTests/{testId}'),
      'firestore.rules must define match /cermatTests/{testId}'
    );
    assert.ok(
      rules.includes('match /cermatTestAttempts/{attemptId}'),
      'firestore.rules must define match /cermatTestAttempts/{attemptId}'
    );
    assert.ok(
      rules.includes('function isValidCermatTestWrite(data)'),
      'firestore.rules must define isValidCermatTestWrite(data)'
    );
    assert.ok(
      rules.includes('function isValidCermatAttemptCreate(data)'),
      'firestore.rules must define isValidCermatAttemptCreate(data)'
    );
    assert.ok(
      rules.includes('function isValidCermatAttemptUpdate(data)'),
      'firestore.rules must define isValidCermatAttemptUpdate(data)'
    );
    assert.equal(
      /allow\s+(read|write|read\s*,\s*write)\s*:\s*if\s+true\b/.test(rules),
      false,
      'firestore.rules must NEVER contain open allow read/write: if true rules'
    );
  });

  test('firestore.indexes.json contains required cermatTestAttempts composite indexes without duplicates', () => {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firestore.indexes.json'), 'utf8');
    const parsed = JSON.parse(raw) as {
      indexes: Array<{
        collectionGroup: string;
        queryScope: string;
        fields: Array<{ fieldPath: string; order?: string; arrayConfig?: string }>;
      }>;
    };

    assert.ok(Array.isArray(parsed.indexes), 'indexes must be an array');

    const seen = new Set<string>();
    for (const idx of parsed.indexes) {
      const sig = `${idx.collectionGroup}:${idx.queryScope}:${idx.fields
        .map((f) => `${f.fieldPath}=${f.order || f.arrayConfig}`)
        .join(',')}`;
      assert.equal(seen.has(sig), false, `Duplicate Firestore index definition found: ${sig}`);
      seen.add(sig);
    }

    const uidStartedAt = parsed.indexes.find(
      (idx) =>
        idx.collectionGroup === 'cermatTestAttempts' &&
        idx.fields.length === 2 &&
        idx.fields[0].fieldPath === 'uid' &&
        idx.fields[0].order === 'ASCENDING' &&
        idx.fields[1].fieldPath === 'startedAt' &&
        idx.fields[1].order === 'DESCENDING'
    );
    assert.ok(uidStartedAt, 'Missing cermatTestAttempts index (uid ASC, startedAt DESC)');

    const uidTestIdStartedAt = parsed.indexes.find(
      (idx) =>
        idx.collectionGroup === 'cermatTestAttempts' &&
        idx.fields.length === 3 &&
        idx.fields[0].fieldPath === 'uid' &&
        idx.fields[0].order === 'ASCENDING' &&
        idx.fields[1].fieldPath === 'testId' &&
        idx.fields[1].order === 'ASCENDING' &&
        idx.fields[2].fieldPath === 'startedAt' &&
        idx.fields[2].order === 'DESCENDING'
    );
    assert.ok(uidTestIdStartedAt, 'Missing cermatTestAttempts index (uid ASC, testId ASC, startedAt DESC)');
  });

  test('AuthContext clearSessionStorageKeys preserves guest CERMAT keys while clearing signed-in keys on logout', () => {
    const authCtx = fs.readFileSync(path.resolve(process.cwd(), 'src/context/AuthContext.tsx'), 'utf8');
    assert.ok(
      authCtx.includes("key.startsWith('proedu_cermat_draft_guest_')"),
      'AuthContext must exempt proedu_cermat_draft_guest_* from guest session cleanup'
    );
    assert.ok(
      authCtx.includes("key.startsWith('proedu_cermat_latest_guest_')"),
      'AuthContext must exempt proedu_cermat_latest_guest_* from guest session cleanup'
    );
    assert.ok(
      authCtx.includes("key === 'proedu_cermat_history_guest'"),
      'AuthContext must exempt proedu_cermat_history_guest from guest session cleanup'
    );
    assert.ok(
      authCtx.includes("key.startsWith('proedu_')"),
      'AuthContext must still clear signed-in proedu_cermat_<uid>_* keys on logout'
    );
  });
});

// =============================================================================
// 2. SERVICE UNIT TESTS (localStorage draft / submit / self-assessment / scores)
// =============================================================================
describe('cermatTestService localStorage workflow (guest & SSR safety)', () => {
  const originalLocalStorageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

  function setMockLocalStorage(storage: Storage | undefined) {
    if (storage === undefined) {
      delete (globalThis as Record<string, unknown>).localStorage;
    } else {
      Object.defineProperty(globalThis, 'localStorage', {
        value: storage,
        configurable: true,
        writable: true,
      });
    }
  }

  beforeEach(() => {
    setMockLocalStorage(createMemoryStorage());
  });

  afterEach(() => {
    if (originalLocalStorageDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalStorageDescriptor);
    } else {
      delete (globalThis as Record<string, unknown>).localStorage;
    }
  });

  test('createFreshAttempt initializes defaults, timestamps, and proedu_cermat_* draft lifecycle', async () => {
    const fresh = createFreshAttempt(SAMPLE_MATH_TEST, 'exam');
    assert.ok(fresh.id.startsWith('cermat_'));
    assert.equal(fresh.uid, 'guest');
    assert.equal(fresh.testId, SAMPLE_MATH_TEST.id);
    assert.equal(fresh.subject, 'ma');
    assert.equal(fresh.mode, 'exam');
    assert.equal(fresh.status, 'in_progress');
    assert.equal(fresh.remainingSeconds, 70 * 60);
    assert.equal(fresh.elapsedSeconds, 0);
    assert.equal(fresh.maxScore, 5);
    assert.deepEqual(fresh.answers, {});
    assert.deepEqual(fresh.flaggedQuestionIds, []);
    assert.deepEqual(fresh.selfAssessments, {});
    assert.deepEqual(fresh.checkedQuestionIds, []);

    const mutated = {
      ...fresh,
      answers: {
        q1: { type: 'single_choice' as const, selectedKey: 'B' },
      },
      flaggedQuestionIds: ['q2'],
      remainingSeconds: 3900,
      elapsedSeconds: 300,
    };

    await saveDraftAttempt(mutated);

    // Key must use proedu_cermat_draft_*_{mode} prefix so AuthContext clears it on logout
    const rawStored = globalThis.localStorage.getItem(`proedu_cermat_draft_guest_${SAMPLE_MATH_TEST.id}_exam`);
    assert.ok(rawStored, 'Draft must be saved under proedu_cermat_draft_*_{mode} key');

    const restored = getActiveDraftAttempt(SAMPLE_MATH_TEST.id, null, 'exam');
    assert.ok(restored);
    assert.equal(restored.id, fresh.id);
    assert.equal(restored.remainingSeconds, 3900);
    assert.equal(restored.elapsedSeconds, 300);
    assert.deepEqual(restored.flaggedQuestionIds, ['q2']);
    assert.deepEqual(restored.answers.q1, { type: 'single_choice', selectedKey: 'B' });

    // Separate training draft coexists without overwriting exam draft
    const trainingFresh = createFreshAttempt(SAMPLE_MATH_TEST, 'training');
    trainingFresh.answers = { q1: { type: 'single_choice', selectedKey: 'A' } };
    await saveDraftAttempt(trainingFresh);

    const byMode = getActiveDraftsByMode(SAMPLE_MATH_TEST.id);
    assert.equal(byMode.exam?.id, fresh.id);
    assert.equal(byMode.training?.id, trainingFresh.id);

    // Clearing only exam draft preserves training draft
    clearDraftAttempt(SAMPLE_MATH_TEST.id, null, 'exam');
    assert.equal(getActiveDraftAttempt(SAMPLE_MATH_TEST.id, null, 'exam'), null);
    assert.equal(getActiveDraftAttempt(SAMPLE_MATH_TEST.id, null, 'training')?.id, trainingFresh.id);

    // Clearing without mode removes all drafts for the test
    clearDraftAttempt(SAMPLE_MATH_TEST.id);
    assert.equal(getActiveDraftAttempt(SAMPLE_MATH_TEST.id), null);
  });

  test('submitting one mode clears only that mode draft and preserves the other mode draft', async () => {
    const trainingDraft = createFreshAttempt(SAMPLE_MATH_TEST, 'training');
    trainingDraft.answers = { q1: { type: 'single_choice', selectedKey: 'B' } };
    await saveDraftAttempt(trainingDraft);

    const examDraft = createFreshAttempt(SAMPLE_MATH_TEST, 'exam');
    examDraft.answers = { q1: { type: 'single_choice', selectedKey: 'A' } };
    await saveDraftAttempt(examDraft);

    await submitCermatAttempt(SAMPLE_MATH_TEST, examDraft);

    assert.equal(getActiveDraftAttempt(SAMPLE_MATH_TEST.id, null, 'exam'), null);
    assert.equal(getActiveDraftAttempt(SAMPLE_MATH_TEST.id, null, 'training')?.id, trainingDraft.id);
  });

  test('submitCermatAttempt evaluates answers, clears draft, saves latest & history, and supports post-submit self-assessment', async () => {
    const attempt = createFreshAttempt(SAMPLE_MATH_TEST, 'exam');
    attempt.answers = {
      q1: { type: 'single_choice', selectedKey: 'B' }, // 2 / 2 pts
      q2: { type: 'geometry_construction', controlAnswer: '2', completedOnPaper: true }, // 1 auto pt + pending 2 rubric pts
    };
    attempt.elapsedSeconds = 1200;
    attempt.remainingSeconds = 3000;

    await saveDraftAttempt(attempt);
    assert.ok(getActiveDraftAttempt(SAMPLE_MATH_TEST.id));

    const submitted = await submitCermatAttempt(SAMPLE_MATH_TEST, attempt);
    assert.equal(submitted.status, 'submitted');
    assert.ok(submitted.submittedAt);
    assert.equal(submitted.score, 3); // 2 + 1 auto
    assert.equal(submitted.maxScore, 5);
    assert.equal(submitted.percentage, 60);
    assert.equal(submitted.questionResults?.q2?.status, 'pending_self_assessment');
    assert.equal(getActiveDraftAttempt(SAMPLE_MATH_TEST.id), null, 'Draft must be cleared on submit');

    const loadedLatest = await loadLatestSubmittedAttempt(SAMPLE_MATH_TEST.id);
    assert.ok(loadedLatest);
    assert.equal(loadedLatest.id, submitted.id);
    assert.equal(loadedLatest.score, 3);

    const loadedById = await loadLatestSubmittedAttempt(SAMPLE_MATH_TEST.id, null, submitted.id);
    assert.ok(loadedById);
    assert.equal(loadedById.id, submitted.id);

    // Post-submit geometry self-assessment updates score & percentage live
    const reassessed = await updateAttemptSelfAssessment(
      SAMPLE_MATH_TEST,
      submitted,
      'q2',
      { r1: true, r2: true }
    );
    assert.equal(reassessed.score, 5);
    assert.equal(reassessed.percentage, 100);
    assert.equal(reassessed.questionResults?.q2?.status, 'correct');
    assert.deepEqual(reassessed.selfAssessments.q2, { r1: true, r2: true });

    const reloadedAfterSelfAssess = await loadLatestSubmittedAttempt(SAMPLE_MATH_TEST.id);
    assert.ok(reloadedAfterSelfAssess);
    assert.equal(reloadedAfterSelfAssess.score, 5);
    assert.equal(reloadedAfterSelfAssess.percentage, 100);
  });

  test('loadBestScoresByTest aggregates attempts accurately without double-counting', async () => {
    // Attempt 1: 2 / 5 (40%)
    const a1 = createFreshAttempt(SAMPLE_MATH_TEST, 'training');
    a1.answers = { q1: { type: 'single_choice', selectedKey: 'B' } };
    await submitCermatAttempt(SAMPLE_MATH_TEST, a1);

    // Attempt 2: 0 / 5 (0%) — newer, lower score
    const a2 = createFreshAttempt(SAMPLE_MATH_TEST, 'exam');
    a2.answers = { q1: { type: 'single_choice', selectedKey: 'A' } };
    const sub2 = await submitCermatAttempt(SAMPLE_MATH_TEST, a2);

    const bestMap = await loadBestScoresByTest();
    const stat = bestMap[SAMPLE_MATH_TEST.id];
    assert.ok(stat);
    assert.equal(stat.attemptsCount, 2);
    assert.equal(stat.bestScore, 2);
    assert.equal(stat.maxScore, 5);
    assert.equal(stat.bestPercentage, 40);
    assert.equal(stat.lastAttemptId, sub2.id);
  });

  test('handles missing localStorage (SSR/Node) and quota errors safely without throwing', async () => {
    setMockLocalStorage(undefined);
    assert.equal(getActiveDraftAttempt(SAMPLE_MATH_TEST.id), null);
    const attempt = createFreshAttempt(SAMPLE_MATH_TEST, 'exam');
    await saveDraftAttempt(attempt);
    const sub = await submitCermatAttempt(SAMPLE_MATH_TEST, attempt);
    assert.equal(sub.status, 'submitted');
    assert.equal(await loadLatestSubmittedAttempt(SAMPLE_MATH_TEST.id), null);
    assert.deepEqual(await loadBestScoresByTest(), {});

    // Quota error must also be swallowed gracefully
    setMockLocalStorage(createMemoryStorage({ throwOnSet: true }));
    await saveDraftAttempt(attempt);
    const sub2 = await submitCermatAttempt(SAMPLE_MATH_TEST, attempt);
    assert.equal(sub2.status, 'submitted');

    // Catalog returns static CERMAT_TESTS array for guest
    const catalog = await loadUserTestCatalog();
    assert.ok(Array.isArray(catalog));
  });
});

// =============================================================================
// 3. REAL FIRESTORE EMULATOR RULES TESTS (optional — skipped if no emulator)
// =============================================================================
describe(
  'CERMAT Firestore Security Rules (Emulator)',
  { skip: !hasEmulator },
  () => {
    let testEnv: RulesTestEnvironment;

    before(async () => {
      setLogLevel('error');
      const { host, port } = parseEmulatorHostPort(emulatorHostRaw);
      const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
      testEnv = await initializeTestEnvironment({
        projectId: 'proedu-cermat-rules-test',
        firestore: { host, port, rules },
      });
    });

    after(async () => {
      if (testEnv) {
        await testEnv.cleanup();
      }
    });

    beforeEach(async () => {
      await testEnv.clearFirestore();
    });

    const unauthDb = () => testEnv.unauthenticatedContext().firestore();
    const studentDb = (uid = 'student_alice') =>
      testEnv.authenticatedContext(uid, { role: 'free', email: `${uid}@example.com` }).firestore();
    const teacherDb = (uid = 'teacher_1') =>
      testEnv.authenticatedContext(uid, { role: 'teacher', email: `${uid}@example.com` }).firestore();

    const nowIso = '2026-12-02T16:00:00.000Z';

    const buildAttemptDoc = (uid: string, overrides: Record<string, unknown> = {}) => ({
      id: 'cermat_attempt_1',
      uid,
      testId: 'cermat-ma-2026-1',
      subject: 'ma',
      mode: 'exam',
      status: 'in_progress',
      answers: {},
      flaggedQuestionIds: [],
      selfAssessments: {},
      checkedQuestionIds: [],
      remainingSeconds: 4200,
      elapsedSeconds: 0,
      score: 0,
      maxScore: 50,
      percentage: 0,
      startedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      ...overrides,
    });

    test('cermatTests restricts direct Firestore reads and writes to teachers only (students must use backend API)', async () => {
      const publicTest = {
        id: 'cermat-cj-2026-1',
        slug: 'cermat-cj-2026-1',
        title: 'Český jazyk 2026 – 1. řádný termín',
        subject: 'cj',
        year: 2026,
        termLabel: '2026 – 1. řádný termín',
        officialQuestionCount: 30,
        maxPoints: 50,
        timeLimitMinutes: 60,
        description: 'Didaktický test',
        isPublic: true,
        isHidden: false,
        isLinkOnly: false,
        parentContexts: [],
        questions: [],
        createdBy: 'teacher_1',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await assertSucceeds(setDoc(doc(teacherDb(), 'cermatTests', 'cermat-cj-2026-1'), publicTest));
      // Direct Firestore read is denied to both students and guests so Premium & link-only gating cannot be bypassed
      await assertFails(getDoc(doc(studentDb(), 'cermatTests', 'cermat-cj-2026-1')));
      await assertFails(getDoc(doc(unauthDb(), 'cermatTests', 'cermat-cj-2026-1')));
      await assertSucceeds(getDoc(doc(teacherDb(), 'cermatTests', 'cermat-cj-2026-1')));

      // Student cannot write or delete cermatTests
      await assertFails(setDoc(doc(studentDb(), 'cermatTests', 'hacked'), publicTest));
      await assertFails(updateDoc(doc(studentDb(), 'cermatTests', 'cermat-cj-2026-1'), { title: 'Hacked' }));
      await assertFails(deleteDoc(doc(studentDb(), 'cermatTests', 'cermat-cj-2026-1')));

      // Teacher can save link-only fields (isLinkOnly + shareToken)
      await assertSucceeds(
        updateDoc(doc(teacherDb(), 'cermatTests', 'cermat-cj-2026-1'), {
          isPublic: false,
          isHidden: false,
          isLinkOnly: true,
          shareToken: 'abc123XYZ_secretToken9876',
          updatedAt: nowIso,
        })
      );
      await assertFails(getDoc(doc(studentDb(), 'cermatTests', 'cermat-cj-2026-1')));
      await assertSucceeds(getDoc(doc(teacherDb(), 'cermatTests', 'cermat-cj-2026-1')));
    });

    test('cermatTestAttempts enforces strict owner CRUD, blocks cross-user access, and rejects immutable edits', async () => {
      const aliceRef = doc(studentDb('student_alice'), 'cermatTestAttempts', 'cermat_attempt_1');
      const bobRef = doc(studentDb('student_bob'), 'cermatTestAttempts', 'cermat_attempt_1');

      // Unauthenticated create/read denied
      await assertFails(setDoc(doc(unauthDb(), 'cermatTestAttempts', 'cermat_attempt_1'), buildAttemptDoc('student_alice')));

      // Cross-user UID spoofing on create denied
      await assertFails(setDoc(bobRef, buildAttemptDoc('student_alice')));

      // Owner create succeeds
      await assertSucceeds(setDoc(aliceRef, buildAttemptDoc('student_alice')));
      await assertSucceeds(getDoc(aliceRef));

      // Teacher can read student attempt, Bob cannot
      await assertSucceeds(getDoc(doc(teacherDb(), 'cermatTestAttempts', 'cermat_attempt_1')));
      await assertFails(getDoc(bobRef));
      await assertFails(updateDoc(bobRef, { score: 50 }));
      await assertFails(deleteDoc(bobRef));

      // Owner can update in-progress answers & timer
      await assertSucceeds(
        updateDoc(aliceRef, {
          answers: { q1: { type: 'single_choice', selectedKey: 'B' } },
          flaggedQuestionIds: ['q2'],
          remainingSeconds: 4000,
          elapsedSeconds: 200,
          updatedAt: '2026-12-02T16:03:20.000Z',
        })
      );

      // Immutable fields cannot be changed
      await assertFails(updateDoc(aliceRef, { uid: 'student_bob' }));
      await assertFails(updateDoc(aliceRef, { testId: 'other-test' }));
      await assertFails(updateDoc(aliceRef, { subject: 'cj' }));
      await assertFails(updateDoc(aliceRef, { mode: 'training' }));
      await assertFails(updateDoc(aliceRef, { createdAt: '2026-01-01T00:00:00.000Z' }));
      await assertFails(updateDoc(aliceRef, { startedAt: '2026-01-01T00:00:00.000Z' }));

      // Invalid bounds / unexpected fields denied
      await assertFails(updateDoc(aliceRef, { score: 150 }));
      await assertFails(updateDoc(aliceRef, { unexpectedField: true }));
    });

    test('cermatTestAttempts blocks post-submit answer/status tampering while allowing post-submit selfAssessment update', async () => {
      const aliceRef = doc(studentDb('student_alice'), 'cermatTestAttempts', 'cermat_attempt_submit');
      await assertSucceeds(setDoc(aliceRef, buildAttemptDoc('student_alice', { id: 'cermat_attempt_submit' })));

      // Transition in_progress -> submitted succeeds
      await assertSucceeds(
        updateDoc(aliceRef, {
          status: 'submitted',
          answers: { q1: { type: 'single_choice', selectedKey: 'B' } },
          score: 30,
          percentage: 60,
          questionResults: { q1: { questionId: 'q1', type: 'single_choice', earnedPoints: 2, maxPoints: 2, status: 'correct' } },
          submittedAt: '2026-12-02T16:30:00.000Z',
          updatedAt: '2026-12-02T16:30:00.000Z',
        })
      );

      // Post-submit tampering MUST FAIL
      await assertFails(updateDoc(aliceRef, { status: 'in_progress', updatedAt: '2026-12-02T16:31:00.000Z' }));
      await assertFails(
        updateDoc(aliceRef, {
          answers: { q1: { type: 'single_choice', selectedKey: 'C' } },
          updatedAt: '2026-12-02T16:31:00.000Z',
        })
      );
      await assertFails(updateDoc(aliceRef, { elapsedSeconds: 10, updatedAt: '2026-12-02T16:31:00.000Z' }));
      await assertFails(updateDoc(aliceRef, { submittedAt: '2026-12-02T17:00:00.000Z' }));

      // Post-submit self-assessment partial update MUST SUCCEED
      await assertSucceeds(
        updateDoc(aliceRef, {
          selfAssessments: { q12: { r1: true, r2: true } },
          score: 33,
          percentage: 66,
          questionResults: {
            q1: { questionId: 'q1', type: 'single_choice', earnedPoints: 2, maxPoints: 2, status: 'correct' },
            q12: { questionId: 'q12', type: 'geometry_construction', earnedPoints: 3, maxPoints: 3, status: 'correct' },
          },
          updatedAt: '2026-12-02T16:32:00.000Z',
        })
      );

      // Owner can delete own attempt
      await assertSucceeds(deleteDoc(aliceRef));
    });
  }
);
