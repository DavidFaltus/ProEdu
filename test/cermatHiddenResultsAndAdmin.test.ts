import { describe, test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { registerCermatRoutes } from '../server/cermatRoutes.js';
import { evaluateCermatTest as evaluateServer } from '../server/utils/cermatEvaluator.js';
import { evaluateCermatTest as evaluateClient } from '../src/utils/cermatEvaluator';
import type { CermatTest } from '../src/types/cermat';

function createMemoryFirestore() {
  const collections = new Map<string, Map<string, Record<string, unknown>>>();

  const getColMap = (name: string) => {
    let map = collections.get(name);
    if (!map) {
      map = new Map();
      collections.set(name, map);
    }
    return map;
  };

  const makeDocSnap = (id: string, data: Record<string, unknown> | undefined) => ({
    id,
    exists: data !== undefined,
    data: () => (data ? structuredClone(data) : undefined),
  });

  const makeCollectionRef = (name: string) => {
    const colMap = getColMap(name);
    return {
      doc(id: string) {
        return {
          id,
          async get() {
            return makeDocSnap(id, colMap.get(id));
          },
          async set(data: Record<string, unknown>, options?: { merge?: boolean }) {
            if (options?.merge && colMap.has(id)) {
              colMap.set(id, { ...colMap.get(id)!, ...structuredClone(data) });
            } else {
              colMap.set(id, structuredClone(data));
            }
          },
          async delete() {
            colMap.delete(id);
          },
        };
      },
      async get() {
        const docs = Array.from(colMap.entries()).map(([id, data]) => makeDocSnap(id, data));
        return { empty: docs.length === 0, docs };
      },
      where(field: string, op: string, value: unknown) {
        assert.equal(op, '==');
        const queryDocs = (limitCount?: number) => {
          const matched: Array<ReturnType<typeof makeDocSnap>> = [];
          for (const [id, data] of colMap.entries()) {
            if (data[field] === value) {
              matched.push(makeDocSnap(id, data));
              if (limitCount !== undefined && matched.length >= limitCount) break;
            }
          }
          return { empty: matched.length === 0, docs: matched };
        };
        return {
          limit(n: number) {
            return {
              async get() {
                return queryDocs(n);
              },
            };
          },
          async get() {
            return queryDocs();
          },
        };
      },
    };
  };

  return {
    collection: makeCollectionRef,
    clear() {
      collections.clear();
    },
  };
}

function buildHiddenResultsTest(overrides: Partial<CermatTest> = {}): CermatTest {
  return {
    id: 'cj-hidden-test-1',
    slug: 'cj-hidden-test-1',
    title: 'Český jazyk – Skrytý výsledek',
    subject: 'cj',
    year: 2026,
    termLabel: '2026 – zkušební test',
    officialQuestionCount: 2,
    maxPoints: 5,
    timeLimitMinutes: 60,
    description: 'Test se skrytými výsledky a neuspořádanou množinou.',
    isPublic: true,
    isHidden: false,
    hideResultsForStudents: true,
    parentContexts: [],
    questions: [
      {
        id: 'q1',
        number: 1,
        displayNumber: '1',
        type: 'single_choice',
        prompt: 'Vyber správné písmeno.',
        maxPoints: 2,
        hint: 'Tajná nápověda',
        options: [
          { key: 'A', text: 'Možnost A' },
          { key: 'B', text: 'Možnost B' },
        ],
        correctKey: 'B',
        solutionSteps: ['Správná je možnost B.'],
        solutionSummary: 'Odpověď: B',
      },
      {
        id: 'q2',
        number: 2,
        displayNumber: '2',
        type: 'short_text_input',
        prompt: 'Napiš tři opravená slova v libovolném pořadí.',
        maxPoints: 3,
        unorderedSet: true,
        scoringRules: { pointsPerCorrect: 1 },
        fields: [
          {
            id: '2.1',
            subNumber: '2.1',
            label: '1. slovo',
            acceptedAnswers: ['jablko'],
            evaluationMode: 'text',
          },
          {
            id: '2.2',
            subNumber: '2.2',
            label: '2. slovo',
            acceptedAnswers: ['hruška'],
            evaluationMode: 'text',
          },
          {
            id: '2.3',
            subNumber: '2.3',
            label: '3. slovo',
            acceptedAnswers: ['švestka'],
            evaluationMode: 'text',
          },
        ],
        solutionSteps: ['Slova jsou jablko, hruška, švestka.'],
      },
    ],
    ...overrides,
  };
}

describe('CERMAT hidden results, server-side submit, unorderedSet & admin attempts grading', () => {
  const memDb = createMemoryFirestore();
  let server: ReturnType<express.Express['listen']>;
  let baseUrl = '';

  const TOKENS: Record<string, { uid: string; role: string; email: string; name: string }> = {
    teacher: { uid: 'teacher-1', role: 'teacher', email: 'ucitel@ucitel.cz', name: 'Pan Učitel' },
    student: { uid: 'student-1', role: 'premium', email: 'student@student.cz', name: 'Jan Novák' },
    otherStudent: { uid: 'student-2', role: 'premium', email: 'petr@student.cz', name: 'Petr Svoboda' },
  };

  before(async () => {
    const app = express();
    app.use(express.json({ limit: '2mb' }));

    const parseUser = (req: express.Request) => {
      const auth = String(req.headers.authorization || '');
      const tok = auth.replace(/^Bearer\s+/i, '').trim();
      return TOKENS[tok] || null;
    };

    const optionalAuth: express.RequestHandler = (req, _res, next) => {
      (req as unknown as { user?: unknown }).user = parseUser(req);
      next();
    };
    const requireAuth: express.RequestHandler = (req, res, next) => {
      const u = parseUser(req);
      if (!u) return res.status(401).json({ error: 'Unauthorized' });
      (req as unknown as { user?: unknown }).user = u;
      next();
    };
    const requireTeacher: express.RequestHandler = (req, res, next) => {
      const u = (req as unknown as { user?: { role?: string } }).user;
      if (!u || u.role !== 'teacher') return res.status(403).json({ error: 'Forbidden' });
      next();
    };

    registerCermatRoutes(app, {
      db: memDb,
      requireAuth,
      requireTeacher,
      optionalAuth,
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  beforeEach(async () => {
    memDb.clear();
    await memDb.collection('users').doc('student-1').set({
      name: 'Jan Novák',
      email: 'student@student.cz',
      role: 'premium',
    });
    await memDb.collection('users').doc('teacher-1').set({
      name: 'Pan Učitel',
      email: 'ucitel@ucitel.cz',
      role: 'teacher',
    });
    await memDb.collection('cermatConfig').doc('catalog').set({ seeded: true });
  });

  test('client and server evaluators give full points for swapped unorderedSet answers', () => {
    const testDef = buildHiddenResultsTest();
    const swappedAnswers = {
      q1: { type: 'single_choice' as const, selectedKey: 'B' },
      q2: {
        type: 'short_text_input' as const,
        values: {
          '2.1': 'švestka',
          '2.2': 'jablko',
          '2.3': 'hruška',
        },
      },
    };

    const clientRes = evaluateClient(testDef, swappedAnswers);
    const serverRes = evaluateServer(testDef, swappedAnswers);

    assert.equal(clientRes.totalEarnedPoints, 5);
    assert.equal(clientRes.percentage, 100);
    assert.equal(clientRes.questionResults.q2.subResults?.['2.1']?.isCorrect, true);
    assert.equal(clientRes.questionResults.q2.subResults?.['2.1']?.expectedValue, 'švestka');
    assert.equal(clientRes.questionResults.q2.subResults?.['2.2']?.expectedValue, 'jablko');
    assert.equal(clientRes.questionResults.q2.subResults?.['2.3']?.expectedValue, 'hruška');

    assert.equal(serverRes.totalEarnedPoints, 5);
    assert.equal(serverRes.percentage, 100);
    assert.deepEqual(serverRes.questionResults.q2.subResults, clientRes.questionResults.q2.subResults);
  });

  test('hideResultsForStudents strips answers for students, evaluates on server, and unlocks when turned off', async () => {
    const testDef = buildHiddenResultsTest();
    const createRes = await fetch(`${baseUrl}/api/admin/cermat-tests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer teacher',
      },
      body: JSON.stringify(testDef),
    });
    assert.equal(createRes.status, 201);

    // 1. Student fetches detail -> answer keys, hints, solutions must be stripped!
    const detailRes = await fetch(`${baseUrl}/api/cermat-tests/${testDef.id}`, {
      headers: { Authorization: 'Bearer student' },
    });
    assert.equal(detailRes.status, 200);
    const detailData = (await detailRes.json()) as { test: CermatTest };
    assert.equal(detailData.test.hideResultsForStudents, true);
    const q1 = detailData.test.questions[0];
    assert.equal(q1.type, 'single_choice');
    assert.equal(q1.correctKey, '');
    assert.deepEqual(q1.solutionSteps, []);
    assert.equal(q1.hint, undefined);

    // 2. Student submits swapped unordered answers + correct q1 -> server evaluates 5/5, returns stripped response
    const submitRes = await fetch(`${baseUrl}/api/cermat-tests/${testDef.id}/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer student',
      },
      body: JSON.stringify({
        attemptId: 'att-student-1',
        mode: 'exam',
        answers: {
          q1: { type: 'single_choice', selectedKey: 'B' },
          q2: {
            type: 'short_text_input',
            values: { '2.1': 'hruška', '2.2': 'švestka', '2.3': 'jablko' },
          },
        },
        elapsedSeconds: 420,
        remainingSeconds: 3180,
      }),
    });
    assert.equal(submitRes.status, 200);
    const submitData = (await submitRes.json()) as {
      attempt: Record<string, unknown>;
      resultsHidden: boolean;
    };
    assert.equal(submitData.resultsHidden, true);
    assert.equal(submitData.attempt.score, 0);
    assert.equal(submitData.attempt.percentage, 0);
    assert.equal(submitData.attempt.questionResults, undefined);

    // 3. Student's /my-best-scores hides actual score
    const bestRes = await fetch(`${baseUrl}/api/cermat-tests/my-best-scores`, {
      headers: { Authorization: 'Bearer student' },
    });
    assert.equal(bestRes.status, 200);
    const bestData = (await bestRes.json()) as {
      bestByTest: Record<string, { bestScore: number; resultsHidden: boolean; attemptsCount: number }>;
    };
    assert.equal(bestData.bestByTest[testDef.id].resultsHidden, true);
    assert.equal(bestData.bestByTest[testDef.id].bestScore, 0);
    assert.equal(bestData.bestByTest[testDef.id].attemptsCount, 1);

    // 4. Student cannot access admin attempts endpoints (403)
    const forbiddenList = await fetch(`${baseUrl}/api/admin/cermat-attempts`, {
      headers: { Authorization: 'Bearer student' },
    });
    assert.equal(forbiddenList.status, 403);

    // 5. Teacher sees full evaluated attempt (5/5 = 100%) in admin list & detail
    const adminListRes = await fetch(`${baseUrl}/api/admin/cermat-attempts`, {
      headers: { Authorization: 'Bearer teacher' },
    });
    assert.equal(adminListRes.status, 200);
    const adminListData = (await adminListRes.json()) as {
      attempts: Array<{ id: string; score: number; percentage: number; studentName: string }>;
    };
    assert.equal(adminListData.attempts.length, 1);
    assert.equal(adminListData.attempts[0].id, 'att-student-1');
    assert.equal(adminListData.attempts[0].score, 5);
    assert.equal(adminListData.attempts[0].percentage, 100);
    assert.equal(adminListData.attempts[0].studentName, 'Jan Novák');

    // 6. Teacher manually adjusts q2 points to 2.5 and adds overall feedback
    const patchRes = await fetch(`${baseUrl}/api/admin/cermat-attempts/att-student-1`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer teacher',
      },
      body: JSON.stringify({
        questionOverrides: {
          q2: { earnedPoints: 2.5, teacherNote: 'Drobný překlep, strženo 0,5 b.' },
        },
        teacherFeedback: 'Výborná práce!',
      }),
    });
    assert.equal(patchRes.status, 200);
    const patchData = (await patchRes.json()) as {
      attempt: { score: number; percentage: number; teacherFeedback: string };
    };
    assert.equal(patchData.attempt.score, 4.5);
    assert.equal(patchData.attempt.percentage, 90);
    assert.equal(patchData.attempt.teacherFeedback, 'Výborná práce!');

    // 7. Teacher turns hideResultsForStudents OFF -> student immediately sees real score (4.5/5) + feedback!
    const updateTestRes = await fetch(`${baseUrl}/api/admin/cermat-tests/${testDef.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer teacher',
      },
      body: JSON.stringify({ ...testDef, hideResultsForStudents: false }),
    });
    assert.equal(updateTestRes.status, 200);

    const unlockedRes = await fetch(`${baseUrl}/api/cermat-tests/${testDef.id}/my-attempt?attemptId=att-student-1`, {
      headers: { Authorization: 'Bearer student' },
    });
    assert.equal(unlockedRes.status, 200);
    const unlockedData = (await unlockedRes.json()) as {
      attempt: { score: number; percentage: number; teacherFeedback: string };
      resultsHidden: boolean;
    };
    assert.equal(unlockedData.resultsHidden, false);
    assert.equal(unlockedData.attempt.score, 4.5);
    assert.equal(unlockedData.attempt.percentage, 90);
    assert.equal(unlockedData.attempt.teacherFeedback, 'Výborná práce!');

    // 8. Teacher deletes the attempt
    const deleteRes = await fetch(`${baseUrl}/api/admin/cermat-attempts/att-student-1`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer teacher' },
    });
    assert.equal(deleteRes.status, 200);

    const afterDeleteRes = await fetch(`${baseUrl}/api/admin/cermat-attempts`, {
      headers: { Authorization: 'Bearer teacher' },
    });
    const afterDeleteData = (await afterDeleteRes.json()) as { attempts: unknown[] };
    assert.equal(afterDeleteData.attempts.length, 0);
  });

  test('teacher can upload raster image via /api/admin/cermat-images, serve via /api/cermat-images/:id, and save in parentContext', async () => {
    // 1x1 valid PNG binary
    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const pngDataUrl = `data:image/png;base64,${pngBase64}`;

    // Student cannot upload (403)
    const studentUpload = await fetch(`${baseUrl}/api/admin/cermat-images`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer student',
      },
      body: JSON.stringify({ dataUrl: pngDataUrl, scope: 'context', itemId: 'ctx-1' }),
    });
    assert.equal(studentUpload.status, 403);

    // Fake non-PNG magic bytes rejected (400)
    const spoofedUpload = await fetch(`${baseUrl}/api/admin/cermat-images`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer teacher',
      },
      body: JSON.stringify({
        dataUrl: `data:image/png;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`,
        scope: 'context',
        itemId: 'ctx-1',
      }),
    });
    assert.equal(spoofedUpload.status, 400);

    // Teacher uploads valid PNG -> 201
    const uploadRes = await fetch(`${baseUrl}/api/admin/cermat-images`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer teacher',
      },
      body: JSON.stringify({ dataUrl: pngDataUrl, scope: 'context', itemId: 'ctx-1' }),
    });
    assert.equal(uploadRes.status, 201);
    const uploaded = (await uploadRes.json()) as { url: string; imageId: string; contentType: string };
    assert.match(uploaded.url, /^\/api\/cermat-images\/cimg_/);
    assert.equal(uploaded.contentType, 'image/png');

    // Fetch uploaded image -> 200 + binary PNG + nosniff
    const imgRes = await fetch(`${baseUrl}${uploaded.url}`);
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('content-type'), 'image/png');
    assert.equal(imgRes.headers.get('x-content-type-options'), 'nosniff');
    const fetchedBuf = Buffer.from(await imgRes.arrayBuffer());
    assert.deepEqual(fetchedBuf, Buffer.from(pngBase64, 'base64'));

    // Save test referencing uploaded /api/cermat-images/... URL in parentContext
    const testWithContextImg = buildHiddenResultsTest({
      id: 'cj-img-test-1',
      slug: 'cj-img-test-1',
      parentContexts: [
        {
          id: 'ctx-1',
          label: 'VÝCHOZÍ OBRÁZEK',
          imageUrl: uploaded.url,
          questionNumbers: [1],
        },
      ],
    });
    const saveRes = await fetch(`${baseUrl}/api/admin/cermat-tests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer teacher',
      },
      body: JSON.stringify(testWithContextImg),
    });
    assert.equal(saveRes.status, 201);
  });
});
