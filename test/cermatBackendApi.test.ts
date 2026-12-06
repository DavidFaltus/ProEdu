import { describe, test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { CERMAT_TESTS } from '../src/data/cermatTests';
import { CERMAT_MATH_FORMULAS } from '../src/data/cermatFormulas';
import type { CermatTest } from '../src/types/cermat';
import {
  loadCermatFormulas,
  loadCermatTestById,
  loadUserTestCatalog,
} from '../src/services/cermatTestService';
import {
  filterPublicCermatTests,
  hasDangerousMarkup,
  registerCermatRoutes,
  sortCermatTests,
  validateCermatFormulaSections,
  validateCermatTestPayload,
} from '../server/cermatRoutes.js';

// ---------------------------------------------------------------------------
// Minimal in-memory Firestore mock supporting doc/get/set/delete & where()
// ---------------------------------------------------------------------------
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
        assert.equal(op, '==', 'Mock Firestore only supports == operator');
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

function buildAllSevenTypesTest(overrides: Partial<CermatTest> = {}): CermatTest {
  return {
    id: 'test-all-7-types',
    slug: 'test-all-7-types',
    title: 'Kompletní test všech 7 typů úloh',
    subject: 'ma',
    year: 2026,
    termLabel: '2026 – 1. řádný termín',
    officialQuestionCount: 7,
    maxPoints: 20,
    timeLimitMinutes: 70,
    description: 'Test obsahuje všechny podporované typy úloh CERMAT.',
    isPublic: true,
    isHidden: false,
    parentContexts: [
      {
        id: 'ctx-1',
        label: 'VÝCHOZÍ TEXT A OBRÁZEK K ÚLOZE 1',
        title: 'Geometrický náčrt',
        htmlContent: '<p><strong>(1)</strong> Na obrázku je trojúhelník $ABC$ s odvěsnami $a &lt; b$.</p>',
        footnotes: [{ marker: '*1', text: 'Poznámka k zadání.' }],
        svgMarkup:
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect x="0" y="0" width="200" height="100" fill="#fff"/><circle cx="100" cy="50" r="30" stroke="#1E1B18" fill="none"/></svg>',
        isIllustrativeImage: true,
        questionNumbers: [1],
      },
    ],
    questions: [
      {
        id: 'q1',
        number: 1,
        displayNumber: '1',
        parentContextId: 'ctx-1',
        type: 'single_choice',
        prompt: 'Vyberte správnou možnost.',
        maxPoints: 2,
        options: [
          { key: 'A', text: 'První' },
          { key: 'B', text: 'Druhá' },
          { key: 'C', text: 'Třetí' },
          { key: 'D', text: 'Čtvrtá' },
        ],
        correctKey: 'B',
        solutionSteps: ['Správná je možnost B.'],
      },
      {
        id: 'q2',
        number: 2,
        displayNumber: '2',
        type: 'true_false_group',
        prompt: 'Rozhodněte o pravdivosti tvrzení.',
        maxPoints: 2,
        statements: [
          { id: '2.1', subNumber: '2.1', text: '$2 + 2 = 4$', correct: true },
          { id: '2.2', subNumber: '2.2', text: '$2 + 2 = 5$', correct: false },
        ],
        scoringRules: { pointsByCorrectCount: { 2: 2, 1: 1 } },
        solutionSteps: ['2.1 ANO, 2.2 NE.'],
      },
      {
        id: 'q3',
        number: 3,
        displayNumber: '3',
        type: 'matching',
        prompt: 'Přiřaďte hodnoty.',
        maxPoints: 2,
        choices: [
          { key: 'A', text: '10' },
          { key: 'B', text: '20' },
          { key: 'C', text: '30' },
        ],
        items: [
          { id: '3.1', subNumber: '3.1', prompt: '$5 \\cdot 2$', correctChoiceKey: 'A' },
          { id: '3.2', subNumber: '3.2', prompt: '$10 \\cdot 2$', correctChoiceKey: 'B' },
        ],
        allowDuplicateChoices: false,
        pointsPerCorrect: 1,
        solutionSteps: ['3.1 -> A, 3.2 -> B.'],
      },
      {
        id: 'q4',
        number: 4,
        displayNumber: '4',
        type: 'ordering',
        prompt: 'Seřaďte kroky.',
        maxPoints: 3,
        blocks: [
          { key: 'A', text: 'Krok 1' },
          { key: 'B', text: 'Krok 2' },
          { key: 'C', text: 'Krok 3' },
        ],
        correctOrder: ['A', 'B', 'C'],
        scoringRules: { fullPoints: 3, adjacentPairPoints: { 1: 1 } },
        solutionSteps: ['Pořadí A, B, C.'],
      },
      {
        id: 'q5',
        number: 5,
        displayNumber: '5',
        type: 'short_text_input',
        prompt: 'Doplňte výsledky.',
        maxPoints: 2,
        showMathToolbar: true,
        fields: [
          {
            id: '5.1',
            subNumber: '5.1',
            label: 'Výsledek',
            suffix: 'cm',
            acceptedAnswers: ['12', '12,0'],
            evaluationMode: 'math',
          },
        ],
        scoringRules: { pointsPerCorrect: 2 },
        solutionSteps: ['Výsledek je 12 cm.'],
      },
      {
        id: 'q6',
        number: 6,
        displayNumber: '6',
        type: 'open_math_step_by_step',
        prompt: 'Vyřešte rovnici $2x - 4 = 10$.',
        maxPoints: 4,
        allowNotesWorkspace: true,
        resultFields: [
          { id: 'res-x', label: 'Hodnota $x$', acceptedAnswers: ['7'], evaluationMode: 'math' },
        ],
        intermediateChecks: [
          { id: 'step-1', label: 'Hodnota $2x$', acceptedAnswers: ['14'], points: 1 },
        ],
        scoringRules: { pointsPerResultField: 3, allRequiredForFullPoints: true },
        solutionSteps: ['2x = 14', 'x = 7'],
      },
      {
        id: 'q7',
        number: 7,
        displayNumber: '7',
        type: 'geometry_construction',
        prompt: 'Sestrojte trojúhelník $ABC$.',
        instructions: 'Rýsujte na papír pomocí kružítka a pravítka.',
        maxPoints: 5,
        printableDiagramSvg:
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><line x1="20" y1="90" x2="200" y2="90" stroke="#1E1B18" stroke-width="2"/></svg>',
        solutionDiagramSvg:
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 120"><polygon points="20,90 200,90 110,20" fill="none" stroke="#2B44B8" stroke-width="2"/></svg>',
        controlSubquestion: {
          prompt: 'Kolik existuje řešení v jedné polorovině?',
          inputType: 'number',
          acceptedAnswers: ['1'],
          points: 1,
        },
        selfAssessmentRubric: [
          { id: 'r1', criterion: 'Sestrojena strana AB', points: 2 },
          { id: 'r2', criterion: 'Sestrojen vrchol C a obtažen trojúhelník', points: 2 },
        ],
        solutionSteps: ['Narýsujte AB a oblouky pro vrchol C.'],
      },
    ],
    ...overrides,
  };
}

// =============================================================================
// 1. PURE VALIDATOR TESTS (7 question types, static tests, XSS rejection)
// =============================================================================
describe('CERMAT server payload validation & XSS protection', () => {
  test('accepts valid payload containing all 7 question types and inline SVGs', () => {
    const testPayload = buildAllSevenTypesTest();
    const res = validateCermatTestPayload(testPayload);
    assert.equal(res.ok, true, res.ok ? '' : res.error);
    assert.equal(res.value.questions.length, 7);
    assert.equal(res.value.parentContexts.length, 1);
  });

  test('accepts all built-in static CERMAT_TESTS and CERMAT_MATH_FORMULAS', () => {
    assert.ok(CERMAT_TESTS.length >= 3);
    for (const staticTest of CERMAT_TESTS) {
      const res = validateCermatTestPayload(staticTest);
      assert.equal(res.ok, true, `Static test ${staticTest.id} failed validation: ${res.ok ? '' : res.error}`);
    }
    const fRes = validateCermatFormulaSections(CERMAT_MATH_FORMULAS);
    assert.equal(fRes.ok, true, `Static formulas failed validation: ${fRes.ok ? '' : fRes.error}`);
  });

  test('rejects XSS (<script>, onload=, onerror=, <style>, javascript:) in SVG, HTML, and text fields', () => {
    assert.equal(hasDangerousMarkup('<script>alert(1)</script>'), true);
    assert.equal(hasDangerousMarkup('<svg onload="alert(1)"></svg>'), true);
    assert.equal(hasDangerousMarkup('<img src=x onerror=alert(1)>'), true);
    assert.equal(hasDangerousMarkup('<a href="javascript:alert(1)">x</a>'), true);
    assert.equal(hasDangerousMarkup('Vypočítejte $a < b$ pro $x > 0$'), false);

    // 1. <script> inside parentContext svgMarkup
    const withScriptSvg = buildAllSevenTypesTest();
    withScriptSvg.parentContexts[0].svgMarkup =
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="10" height="10"/></svg>';
    assert.equal(validateCermatTestPayload(withScriptSvg).ok, false);

    // 2. onload= inside geometry printableDiagramSvg
    const withOnloadSvg = buildAllSevenTypesTest();
    (withOnloadSvg.questions[6] as Extract<CermatTest['questions'][number], { type: 'geometry_construction' }>).printableDiagramSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" onload="fetch(\'https://evil.test\')"><line x1="0" y1="0" x2="10" y2="10"/></svg>';
    assert.equal(validateCermatTestPayload(withOnloadSvg).ok, false);

    // 3. <script> inside parentContext htmlContent
    const withScriptHtml = buildAllSevenTypesTest();
    withScriptHtml.parentContexts[0].htmlContent = '<p>Text</p><script>document.cookie</script>';
    assert.equal(validateCermatTestPayload(withScriptHtml).ok, false);

    // 4. onerror= inside question prompt
    const withOnerrorPrompt = buildAllSevenTypesTest();
    withOnerrorPrompt.questions[0].prompt = '<img src="x" onerror="alert(1)">';
    assert.equal(validateCermatTestPayload(withOnerrorPrompt).ok, false);

    // 5. javascript: URL inside imageUrl
    const withJsUrl = buildAllSevenTypesTest();
    withJsUrl.questions[0].imageUrl = 'javascript:alert(1)';
    assert.equal(validateCermatTestPayload(withJsUrl).ok, false);

    // 6. <script> inside formulas
    const badFormulas = [
      {
        id: 'sec-1',
        title: 'Test',
        items: [{ label: 'Vzorec', formula: '<script>alert(1)</script>' }],
      },
    ];
    assert.equal(validateCermatFormulaSections(badFormulas).ok, false);
  });

  test('rejects invalid subject, empty title, negative/zero points, bad question type, and invalid ID', () => {
    assert.equal(validateCermatTestPayload(buildAllSevenTypesTest({ subject: 'en' as 'cj' })).ok, false);
    assert.equal(validateCermatTestPayload(buildAllSevenTypesTest({ title: '   ' })).ok, false);
    assert.equal(validateCermatTestPayload(buildAllSevenTypesTest({ maxPoints: -5 })).ok, false);
    assert.equal(validateCermatTestPayload(buildAllSevenTypesTest({ maxPoints: 0 })).ok, false);
    assert.equal(validateCermatTestPayload(buildAllSevenTypesTest({ id: '../evil' })).ok, false);

    const badQuestionPoints = buildAllSevenTypesTest();
    badQuestionPoints.questions[0].maxPoints = -1;
    assert.equal(validateCermatTestPayload(badQuestionPoints).ok, false);

    const badQuestionType = buildAllSevenTypesTest();
    (badQuestionType.questions[0] as unknown as { type: string }).type = 'essay_hack';
    assert.equal(validateCermatTestPayload(badQuestionType).ok, false);
  });

  test('filterPublicCermatTests excludes non-public and hidden tests and sorts year DESC, subject ASC, title ASC', () => {
    const items = [
      buildAllSevenTypesTest({ id: 'a', slug: 'a', subject: 'ma', year: 2025, title: 'B', isPublic: true, isHidden: false }),
      buildAllSevenTypesTest({ id: 'b', slug: 'b', subject: 'cj', year: 2026, title: 'C', isPublic: true, isHidden: false }),
      buildAllSevenTypesTest({ id: 'c', slug: 'c', subject: 'ma', year: 2026, title: 'A', isPublic: true, isHidden: false }),
      buildAllSevenTypesTest({ id: 'd', slug: 'd', subject: 'cj', year: 2026, title: 'Hidden', isPublic: true, isHidden: true }),
      buildAllSevenTypesTest({ id: 'e', slug: 'e', subject: 'ma', year: 2026, title: 'Draft', isPublic: false, isHidden: false }),
    ];

    const pub = filterPublicCermatTests(items);
    assert.deepEqual(
      pub.map((t) => t.id),
      ['b', 'c', 'a']
    );

    const allSorted = sortCermatTests(items);
    assert.equal(allSorted.length, 5);
    assert.equal(allSorted[0].year, 2026);
  });
});

// =============================================================================
// 2. EXPRESS ROUTE HANDLER INTEGRATION TESTS (in-memory Firestore + real HTTP)
// =============================================================================
describe('CERMAT Express API endpoints (public filtering, auth, CRUD, seed, formulas)', () => {
  const mockDb = createMemoryFirestore();
  let baseUrl = '';
  let server: ReturnType<express.Express['listen']>;

  const authTokens: Record<
    string,
    { uid: string; role: string; email: string; enrolledCourseIds?: string[] }
  > = {
    'teacher-token': { uid: 'teacher_uid_1', role: 'teacher', email: 'ucitel@ucitel.cz' },
    'student-token': { uid: 'student_uid_1', role: 'free', email: 'student@student.cz' },
    'premium-token': { uid: 'premium_uid_1', role: 'premium', email: 'premium@student.cz' },
    'course-token': {
      uid: 'course_uid_1',
      role: 'free',
      email: 'kurz@student.cz',
      enrolledCourseIds: ['course-combo'],
    },
  };

  before(async () => {
    const app = express();
    app.use(express.json({ limit: '2mb' }));

    const optionalAuth: express.RequestHandler = (req, res, next) => {
      const h = req.headers.authorization || '';
      if (!h) {
        (req as unknown as { user: unknown }).user = null;
        return next();
      }
      const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
      const user = authTokens[token];
      if (!user) {
        return res.status(401).json({ error: 'Neplatný token.' });
      }
      (req as unknown as { user: unknown }).user = user;
      return next();
    };

    const requireAuth: express.RequestHandler = (req, res, next) => {
      const h = req.headers.authorization || '';
      const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
      const user = authTokens[token];
      if (!user) {
        return res.status(401).json({ error: 'Chybí nebo je neplatný přihlašovací token.' });
      }
      (req as unknown as { user: unknown }).user = user;
      return next();
    };

    const requireTeacher: express.RequestHandler = (req, res, next) => {
      const u = (req as unknown as { user?: { role?: string } }).user;
      if (u?.role !== 'teacher') {
        return res.status(403).json({ error: 'Tato akce je dostupná jen učiteli.' });
      }
      return next();
    };

    registerCermatRoutes(app, {
      db: mockDb,
      requireAuth,
      requireTeacher,
      optionalAuth,
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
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

  beforeEach(() => {
    mockDb.clear();
  });

  test('enforces 401/403 on all teacher-only admin endpoints', async () => {
    const sample = buildAllSevenTypesTest();
    const adminCalls: Array<[string, string, unknown?]> = [
      ['GET', '/api/admin/cermat-tests'],
      ['POST', '/api/admin/cermat-tests', sample],
      ['PUT', `/api/admin/cermat-tests/${sample.id}`, sample],
      ['DELETE', `/api/admin/cermat-tests/${sample.id}`],
      ['POST', '/api/admin/cermat-tests/seed', { tests: [sample] }],
      ['PUT', '/api/admin/cermat-formulas', { sections: CERMAT_MATH_FORMULAS }],
    ];

    for (const [method, url, body] of adminCalls) {
      // Unauthenticated -> 401
      const unauthRes = await fetch(`${baseUrl}${url}`, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(unauthRes.status, 401, `${method} ${url} should return 401 without token`);

      // Student -> 403
      const studentRes = await fetch(`${baseUrl}${url}`, {
        method,
        headers: {
          Authorization: 'Bearer student-token',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(studentRes.status, 403, `${method} ${url} should return 403 for non-teacher`);
    }
  });

  test('teacher CRUD, public/hidden visibility filtering, and slug/id lookup work end-to-end', async () => {
    const publicTest = buildAllSevenTypesTest({
      id: 'ma-2026-pub',
      slug: 'ma-2026-pub-slug',
      isPublic: true,
      isHidden: false,
    });
    const hiddenTest = buildAllSevenTypesTest({
      id: 'ma-2026-hidden',
      slug: 'ma-2026-hidden',
      isPublic: true,
      isHidden: true,
    });
    const draftTest = buildAllSevenTypesTest({
      id: 'cj-2026-draft',
      slug: 'cj-2026-draft',
      subject: 'cj',
      isPublic: false,
      isHidden: false,
    });

    // Create 3 tests as teacher
    for (const t of [publicTest, hiddenTest, draftTest]) {
      const createRes = await fetch(`${baseUrl}/api/admin/cermat-tests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer teacher-token',
        },
        body: JSON.stringify(t),
      });
      assert.equal(createRes.status, 201);
      const created = (await createRes.json()) as { test: CermatTest };
      assert.equal(created.test.createdBy, 'teacher_uid_1');
      assert.ok(created.test.createdAt);
      assert.ok(created.test.updatedAt);
    }

    // Duplicate ID -> 409
    const dupRes = await fetch(`${baseUrl}/api/admin/cermat-tests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer teacher-token',
      },
      body: JSON.stringify(publicTest),
    });
    assert.equal(dupRes.status, 409);

    // Public GET /api/cermat-tests returns ONLY public non-hidden test;
    // for guest/free users, tests are marked locked and questions/parentContexts are stripped
    const guestListRes = await fetch(`${baseUrl}/api/cermat-tests`);
    assert.equal(guestListRes.status, 200);
    const guestList = (await guestListRes.json()) as {
      tests: CermatTest[];
      seeded: boolean;
      source: string;
      locked: boolean;
    };
    assert.equal(guestList.seeded, true);
    assert.equal(guestList.source, 'firestore');
    assert.equal(guestList.locked, true);
    assert.deepEqual(
      guestList.tests.map((t) => t.id),
      ['ma-2026-pub']
    );
    assert.equal(guestList.tests[0].locked, true);
    assert.deepEqual(guestList.tests[0].questions, []);
    assert.deepEqual(guestList.tests[0].parentContexts, []);
    assert.equal(guestList.tests[0].questionCount, publicTest.questions.length);

    // Free student also gets locked catalog preview
    const freeListRes = await fetch(`${baseUrl}/api/cermat-tests`, {
      headers: { Authorization: 'Bearer student-token' },
    });
    assert.equal(freeListRes.status, 200);
    const freeList = (await freeListRes.json()) as { tests: CermatTest[]; locked: boolean };
    assert.equal(freeList.locked, true);
    assert.equal(freeList.tests[0].locked, true);
    assert.deepEqual(freeList.tests[0].questions, []);

    // Premium user and enrolled course student get unlocked catalog
    for (const token of ['premium-token', 'course-token', 'teacher-token']) {
      const paidListRes = await fetch(`${baseUrl}/api/cermat-tests`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(paidListRes.status, 200);
      const paidList = (await paidListRes.json()) as { tests: CermatTest[]; locked: boolean };
      assert.equal(paidList.locked, false);
      assert.equal(paidList.tests[0].locked, false);
      assert.equal(paidList.tests[0].questions.length, publicTest.questions.length);
    }

    // Admin GET returns all 3 tests
    const adminListRes = await fetch(`${baseUrl}/api/admin/cermat-tests`, {
      headers: { Authorization: 'Bearer teacher-token' },
    });
    assert.equal(adminListRes.status, 200);
    const adminList = (await adminListRes.json()) as { tests: CermatTest[]; seeded: boolean };
    assert.equal(adminList.tests.length, 3);

    // Public catalog test detail is gated by Premium: guest & free get 403 PREMIUM_REQUIRED
    const guestDetailRes = await fetch(`${baseUrl}/api/cermat-tests/ma-2026-pub-slug`);
    assert.equal(guestDetailRes.status, 403);
    const guestDetailBody = (await guestDetailRes.json()) as { code?: string; locked?: boolean };
    assert.equal(guestDetailBody.code, 'PREMIUM_REQUIRED');
    assert.equal(guestDetailBody.locked, true);

    const freeDetailRes = await fetch(`${baseUrl}/api/cermat-tests/ma-2026-pub`, {
      headers: { Authorization: 'Bearer student-token' },
    });
    assert.equal(freeDetailRes.status, 403);
    const freeDetailBody = (await freeDetailRes.json()) as { code?: string };
    assert.equal(freeDetailBody.code, 'PREMIUM_REQUIRED');

    // Premium, course, and teacher users can open by slug or ID
    for (const token of ['premium-token', 'course-token', 'teacher-token']) {
      const bySlugRes = await fetch(`${baseUrl}/api/cermat-tests/ma-2026-pub-slug`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(bySlugRes.status, 200);
      const bySlug = (await bySlugRes.json()) as { test: CermatTest };
      assert.equal(bySlug.test.id, 'ma-2026-pub');
      assert.equal(bySlug.test.questions.length, publicTest.questions.length);
    }

    // Hidden & draft tests return 404 to guest, free & premium, but 200 to teacher
    assert.equal((await fetch(`${baseUrl}/api/cermat-tests/ma-2026-hidden`)).status, 404);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/cermat-tests/cj-2026-draft`, {
          headers: { Authorization: 'Bearer student-token' },
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/cermat-tests/cj-2026-draft`, {
          headers: { Authorization: 'Bearer premium-token' },
        })
      ).status,
      404
    );
    const teacherPreview = await fetch(`${baseUrl}/api/cermat-tests/ma-2026-hidden`, {
      headers: { Authorization: 'Bearer teacher-token' },
    });
    assert.equal(teacherPreview.status, 200);

    // PUT preserves original createdAt/createdBy
    const originalCreatedAt = (
      (await (
        await fetch(`${baseUrl}/api/cermat-tests/ma-2026-pub`, {
          headers: { Authorization: 'Bearer teacher-token' },
        })
      ).json()) as { test: CermatTest }
    ).test.createdAt;
    const updateRes = await fetch(`${baseUrl}/api/admin/cermat-tests/ma-2026-pub`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer teacher-token',
      },
      body: JSON.stringify({ ...publicTest, title: 'Upravený název testu' }),
    });
    assert.equal(updateRes.status, 200);
    const updated = (await updateRes.json()) as { test: CermatTest };
    assert.equal(updated.test.title, 'Upravený název testu');
    assert.equal(updated.test.createdAt, originalCreatedAt);
    assert.equal(updated.test.createdBy, 'teacher_uid_1');

    // DELETE removes test and keeps seeded: true
    const delRes = await fetch(`${baseUrl}/api/admin/cermat-tests/ma-2026-pub`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer teacher-token' },
    });
    assert.equal(delRes.status, 200);
    const afterDel = (await (await fetch(`${baseUrl}/api/cermat-tests`)).json()) as {
      tests: CermatTest[];
      seeded: boolean;
    };
    assert.equal(afterDel.seeded, true);
    assert.equal(afterDel.tests.length, 0);
  });

  test('link-only tests are hidden from catalog, require valid token + sign-in (no Premium needed), and support token rotation', async () => {
    const linkOnlyPayload = buildAllSevenTypesTest({
      id: 'ma-2026-link-only',
      slug: 'ma-2026-link-only',
      isPublic: true, // Server must force isPublic=false when isLinkOnly=true
      isHidden: false,
      isLinkOnly: true,
    });

    const createRes = await fetch(`${baseUrl}/api/admin/cermat-tests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer teacher-token',
      },
      body: JSON.stringify(linkOnlyPayload),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { test: CermatTest };
    assert.equal(created.test.isLinkOnly, true);
    assert.equal(created.test.isPublic, false);
    assert.equal(created.test.isHidden, false);
    assert.ok(created.test.shareToken && created.test.shareToken.length >= 16);
    const token1 = created.test.shareToken!;

    // Must NOT appear in /api/cermat-tests catalog (even for Premium or teacher on public catalog)
    for (const headers of [
      undefined,
      { Authorization: 'Bearer student-token' },
      { Authorization: 'Bearer premium-token' },
    ]) {
      const listRes = await fetch(`${baseUrl}/api/cermat-tests`, { headers });
      assert.equal(listRes.status, 200);
      const list = (await listRes.json()) as { tests: CermatTest[] };
      assert.equal(list.tests.length, 0);
    }

    // Without token or with invalid token -> 404 (even for signed-in premium student)
    assert.equal((await fetch(`${baseUrl}/api/cermat-tests/ma-2026-link-only`)).status, 404);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/cermat-tests/ma-2026-link-only?token=wrong-token-12345678`, {
          headers: { Authorization: 'Bearer premium-token' },
        })
      ).status,
      404
    );

    // Valid token for unauthenticated guest -> 401 AUTH_REQUIRED (prompts sign-in)
    const guestWithTokenRes = await fetch(
      `${baseUrl}/api/cermat-tests/ma-2026-link-only?token=${encodeURIComponent(token1)}`
    );
    assert.equal(guestWithTokenRes.status, 401);
    const guestWithTokenBody = (await guestWithTokenRes.json()) as {
      code?: string;
      requiresAuth?: boolean;
      testMeta?: { id: string; title: string };
    };
    assert.equal(guestWithTokenBody.code, 'AUTH_REQUIRED');
    assert.equal(guestWithTokenBody.requiresAuth, true);
    assert.equal(guestWithTokenBody.testMeta?.id, 'ma-2026-link-only');

    // Valid token for signed-in FREE student (without Premium!) -> 200 OK, shareToken stripped
    const freeWithTokenRes = await fetch(
      `${baseUrl}/api/cermat-tests/ma-2026-link-only?token=${encodeURIComponent(token1)}`,
      { headers: { Authorization: 'Bearer student-token' } }
    );
    assert.equal(freeWithTokenRes.status, 200);
    const freeWithTokenBody = (await freeWithTokenRes.json()) as { test: CermatTest };
    assert.equal(freeWithTokenBody.test.id, 'ma-2026-link-only');
    assert.equal(freeWithTokenBody.test.questions.length, linkOnlyPayload.questions.length);
    assert.equal(freeWithTokenBody.test.shareToken, undefined);

    // Teacher can preview link-only test even without token
    const teacherRes = await fetch(`${baseUrl}/api/cermat-tests/ma-2026-link-only`, {
      headers: { Authorization: 'Bearer teacher-token' },
    });
    assert.equal(teacherRes.status, 200);

    // Updating title without regenerateShareToken preserves existing shareToken
    const keepTokenRes = await fetch(`${baseUrl}/api/admin/cermat-tests/ma-2026-link-only`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer teacher-token',
      },
      body: JSON.stringify({
        ...created.test,
        title: 'Aktualizovaný tajný test',
        shareToken: undefined,
      }),
    });
    assert.equal(keepTokenRes.status, 200);
    const kept = (await keepTokenRes.json()) as { test: CermatTest };
    assert.equal(kept.test.shareToken, token1);

    // Rotating shareToken invalidates old link and activates new link
    const rotateRes = await fetch(`${baseUrl}/api/admin/cermat-tests/ma-2026-link-only`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer teacher-token',
      },
      body: JSON.stringify({
        ...kept.test,
        regenerateShareToken: true,
      }),
    });
    assert.equal(rotateRes.status, 200);
    const rotated = (await rotateRes.json()) as { test: CermatTest };
    const token2 = rotated.test.shareToken!;
    assert.ok(token2 && token2 !== token1);

    // Old token now fails with 404, new token works with 200
    assert.equal(
      (
        await fetch(
          `${baseUrl}/api/cermat-tests/ma-2026-link-only?token=${encodeURIComponent(token1)}`,
          { headers: { Authorization: 'Bearer student-token' } }
        )
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(
          `${baseUrl}/api/cermat-tests/ma-2026-link-only?token=${encodeURIComponent(token2)}`,
          { headers: { Authorization: 'Bearer student-token' } }
        )
      ).status,
      200
    );

    // Switching off link-only clears shareToken and blocks access via old link
    const hideRes = await fetch(`${baseUrl}/api/admin/cermat-tests/ma-2026-link-only`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer teacher-token',
      },
      body: JSON.stringify({
        ...rotated.test,
        isLinkOnly: false,
        isHidden: true,
        isPublic: false,
      }),
    });
    assert.equal(hideRes.status, 200);
    const hidden = (await hideRes.json()) as { test: CermatTest };
    assert.equal(hidden.test.shareToken, undefined);
    assert.equal(
      (
        await fetch(
          `${baseUrl}/api/cermat-tests/ma-2026-link-only?token=${encodeURIComponent(token2)}`,
          { headers: { Authorization: 'Bearer student-token' } }
        )
      ).status,
      404
    );
  });

  test('seed endpoint imports missing tests & formulas, skips existing, and supports overwrite', async () => {
    const seedRes1 = await fetch(`${baseUrl}/api/admin/cermat-tests/seed`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer teacher-token',
      },
      body: JSON.stringify({
        tests: CERMAT_TESTS,
        formulas: CERMAT_MATH_FORMULAS,
        overwrite: false,
      }),
    });
    assert.equal(seedRes1.status, 200);
    const body1 = (await seedRes1.json()) as {
      importedTests: number;
      skippedTests: number;
      seededFormulas: boolean;
    };
    assert.equal(body1.importedTests, CERMAT_TESTS.length);
    assert.equal(body1.skippedTests, 0);
    assert.equal(body1.seededFormulas, true);

    // Second seed without overwrite skips all
    const seedRes2 = await fetch(`${baseUrl}/api/admin/cermat-tests/seed`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer teacher-token',
      },
      body: JSON.stringify({
        tests: CERMAT_TESTS,
        formulas: CERMAT_MATH_FORMULAS,
        overwrite: false,
      }),
    });
    const body2 = (await seedRes2.json()) as {
      importedTests: number;
      skippedTests: number;
      seededFormulas: boolean;
    };
    assert.equal(body2.importedTests, 0);
    assert.equal(body2.skippedTests, CERMAT_TESTS.length);
    assert.equal(body2.seededFormulas, false);

    // GET /api/cermat-formulas returns seeded sections
    const formulasRes = await fetch(`${baseUrl}/api/cermat-formulas`);
    assert.equal(formulasRes.status, 200);
    const formulasData = (await formulasRes.json()) as { sections: unknown[]; updatedAt: string };
    assert.equal(formulasData.sections.length, CERMAT_MATH_FORMULAS.length);
    assert.ok(formulasData.updatedAt);

    // PUT /api/admin/cermat-formulas updates sections
    const putFormulas = await fetch(`${baseUrl}/api/admin/cermat-formulas`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer teacher-token',
      },
      body: JSON.stringify({ sections: [CERMAT_MATH_FORMULAS[0]] }),
    });
    assert.equal(putFormulas.status, 200);
    const updatedFormulas = (await (await fetch(`${baseUrl}/api/cermat-formulas`)).json()) as {
      sections: unknown[];
    };
    assert.equal(updatedFormulas.sections.length, 1);
  });
});

// =============================================================================
// 3. FRONTEND SERVICE FALLBACK & SEEDING BEHAVIOR TESTS
// =============================================================================
describe('cermatTestService API integration & graceful fallback', () => {
  const originalFetch = globalThis.fetch;

  after(() => {
    globalThis.fetch = originalFetch;
  });

  test('loadUserTestCatalog respects seeded:true empty catalog vs unseeded fallback', async () => {
    // Seeded === true with empty tests must return [] (do not resurrect deleted defaults)
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ tests: [], seeded: true, source: 'firestore' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
    const emptySeeded = await loadUserTestCatalog();
    assert.deepEqual(emptySeeded, []);

    // Seeded === false with empty tests falls back to static CERMAT_TESTS
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ tests: [], seeded: false, source: 'firestore' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
    const unseededFallback = await loadUserTestCatalog();
    assert.equal(unseededFallback.length, CERMAT_TESTS.length);

    // Network failure falls back to static CERMAT_TESTS
    globalThis.fetch = (async () => {
      throw new Error('Offline');
    }) as typeof fetch;
    const offlineFallback = await loadUserTestCatalog();
    assert.equal(offlineFallback.length, CERMAT_TESTS.length);
  });

  test('loadCermatTestById falls back to static only when unseeded or offline', async () => {
    const staticId = CERMAT_TESTS[0].id;

    // 200 with { test: null, seeded: false } (unseeded catalog, no console 404) -> returns static test
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ test: null, seeded: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
    const fromUnseeded200 = await loadCermatTestById(staticId);
    assert.equal(fromUnseeded200?.id, staticId);

    // 404 with seeded:false -> returns static test
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: 'Not found', seeded: false }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
    const fromStatic = await loadCermatTestById(staticId);
    assert.equal(fromStatic?.id, staticId);

    // 404 with seeded:true -> returns null (deleted/hidden test does not resurrect)
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: 'Not found', seeded: true }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
    const hiddenOrDeleted = await loadCermatTestById(staticId);
    assert.equal(hiddenOrDeleted, null);
  });

  test('loadCermatFormulas returns API sections when present and falls back to static when null', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ sections: null, updatedAt: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
    const fallbackFormulas = await loadCermatFormulas();
    assert.equal(fallbackFormulas.length, CERMAT_MATH_FORMULAS.length);

    const customSection = [CERMAT_MATH_FORMULAS[0]];
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ sections: customSection, updatedAt: '2026-12-02T18:00:00.000Z' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
    const apiFormulas = await loadCermatFormulas();
    assert.equal(apiFormulas.length, 1);
    assert.equal(apiFormulas[0].id, customSection[0].id);
  });
});

// =============================================================================
// 4. FIRESTORE RULES STRUCTURAL CHECK
// =============================================================================
describe('CERMAT firestore.rules security checks', () => {
  test('defines cermatFormulas & cermatConfig rules with zero open allow read/write: if true', () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

    assert.ok(rules.includes('match /cermatFormulas/{docId}'), 'Missing match /cermatFormulas/{docId}');
    assert.ok(
      rules.includes('allow read: if isAuthenticated() || isTeacher();'),
      'cermatFormulas must require authenticated or teacher read'
    );
    assert.ok(
      rules.includes('function isValidCermatFormulasWrite(data)'),
      'Missing isValidCermatFormulasWrite(data) validator'
    );
    assert.ok(rules.includes('match /cermatConfig/{docId}'), 'Missing backend-only match /cermatConfig/{docId}');
    assert.ok(rules.includes('function isValidCermatTestWrite(data)'), 'Missing isValidCermatTestWrite(data)');
    assert.equal(
      /allow\s+(read|write|read\s*,\s*write)\s*:\s*if\s+true\b/.test(rules),
      false,
      'firestore.rules must NEVER contain allow read/write: if true'
    );
  });
});
