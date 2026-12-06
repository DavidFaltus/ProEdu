import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  CERMAT_TESTS,
  CERMAT_TEST_CJ_2026_1,
  CERMAT_TEST_MA_2025_1,
  CERMAT_TEST_MA_2026_1,
  getAvailableCermatTerms,
  getCermatTestById,
  getCermatTestsBySubject,
} from '../src/data/cermatTests';
import { evaluateCermatQuestion, evaluateCermatTest } from '../src/utils/cermatEvaluator';
import type {
  CermatQuestion,
  CermatQuestionType,
  CermatSelfAssessment,
  CermatTest,
  CermatUserAnswer,
} from '../src/types/cermat';

const ALL_QUESTION_TYPES: CermatQuestionType[] = [
  'single_choice',
  'true_false_group',
  'matching',
  'ordering',
  'short_text_input',
  'open_math_step_by_step',
  'geometry_construction',
];

const FORBIDDEN_UI_STRINGS = [
  'SVG náhled',
  'SVG Náhled',
  'SVG přehled',
  'svg přehled',
  'SVG grafika',
  'Obsahuje SVG',
  'Náhled SVG',
  'SVG výuka',
];

function buildPerfectAnswers(test: CermatTest): {
  answers: Record<string, CermatUserAnswer>;
  selfAssessments: Record<string, CermatSelfAssessment>;
} {
  const answers: Record<string, CermatUserAnswer> = {};
  const selfAssessments: Record<string, CermatSelfAssessment> = {};

  for (const q of test.questions) {
    switch (q.type) {
      case 'single_choice':
        answers[q.id] = { type: 'single_choice', selectedKey: q.correctKey };
        break;
      case 'true_false_group': {
        const values: Record<string, boolean> = {};
        for (const stmt of q.statements) {
          values[stmt.id] = stmt.correct;
        }
        answers[q.id] = { type: 'true_false_group', values };
        break;
      }
      case 'matching': {
        const matches: Record<string, string> = {};
        for (const item of q.items) {
          matches[item.id] = item.correctChoiceKey;
        }
        answers[q.id] = { type: 'matching', matches };
        break;
      }
      case 'ordering':
        answers[q.id] = { type: 'ordering', order: [...q.correctOrder] };
        break;
      case 'short_text_input': {
        const values: Record<string, string> = {};
        for (const field of q.fields) {
          values[field.id] = field.acceptedAnswers[0];
        }
        answers[q.id] = { type: 'short_text_input', values };
        break;
      }
      case 'open_math_step_by_step': {
        const results: Record<string, string> = {};
        for (const field of q.resultFields) {
          results[field.id] = field.acceptedAnswers[0];
        }
        answers[q.id] = { type: 'open_math_step_by_step', results };
        break;
      }
      case 'geometry_construction': {
        const control = q.controlSubquestion;
        const controlAnswer =
          control?.inputType === 'single_choice'
            ? control.correctKey
            : control?.acceptedAnswers?.[0];
        answers[q.id] = {
          type: 'geometry_construction',
          completedOnPaper: true,
          controlAnswer,
        };
        const rubric: CermatSelfAssessment = {};
        for (const item of q.selfAssessmentRubric) {
          rubric[item.id] = true;
        }
        selfAssessments[q.id] = rubric;
        break;
      }
    }
  }

  return { answers, selfAssessments };
}

function collectSvgStrings(test: CermatTest): string[] {
  const svgs: string[] = [];
  for (const ctx of test.parentContexts) {
    if (ctx.svgMarkup) svgs.push(ctx.svgMarkup);
  }
  for (const q of test.questions) {
    if (q.svgMarkup) svgs.push(q.svgMarkup);
    if (q.type === 'geometry_construction') {
      if (q.printableDiagramSvg) svgs.push(q.printableDiagramSvg);
      if (q.solutionDiagramSvg) svgs.push(q.solutionDiagramSvg);
    }
  }
  return svgs;
}

describe('CERMAT tests static catalog & API', () => {
  it('exports all 3 expected tests and supports lookup/filtering helpers', () => {
    assert.equal(CERMAT_TESTS.length, 3);
    assert.equal(getCermatTestById('cj-2026-riadny-1')?.id, CERMAT_TEST_CJ_2026_1.id);
    assert.equal(getCermatTestById('ma-2026-riadny-1')?.id, CERMAT_TEST_MA_2026_1.id);
    assert.equal(getCermatTestById('ma-2025-riadny-1')?.id, CERMAT_TEST_MA_2025_1.id);
    assert.equal(getCermatTestById('non-existent'), undefined);

    assert.equal(getCermatTestsBySubject().length, 3);
    assert.equal(getCermatTestsBySubject('cj').length, 1);
    assert.equal(getCermatTestsBySubject('ma').length, 2);

    const terms = getAvailableCermatTerms();
    assert.ok(terms.includes('2026 – 1. řádný termín'));
    assert.ok(terms.includes('2025 – 1. řádný termín'));
    assert.equal(terms.length, 2);
  });
});

describe('CERMAT tests structural & scoring integrity', () => {
  for (const test of CERMAT_TESTS) {
    it(`${test.id}: matches officialQuestionCount, exact 50 maxPoints, sequential numbers, unique IDs`, () => {
      assert.equal(test.questions.length, test.officialQuestionCount);
      assert.equal(test.maxPoints, 50);

      const sumPoints = test.questions.reduce((acc, q) => acc + q.maxPoints, 0);
      assert.equal(sumPoints, test.maxPoints, `Point sum for ${test.id} must equal 50`);

      const ids = new Set<string>();
      const contextIds = new Set(test.parentContexts.map((c) => c.id));

      test.questions.forEach((q, idx) => {
        assert.equal(q.number, idx + 1, `Question ${q.id} must have sequential number ${idx + 1}`);
        assert.ok(!ids.has(q.id), `Duplicate question id ${q.id}`);
        ids.add(q.id);

        assert.ok(q.solutionSteps.length > 0, `Question ${q.id} must include solutionSteps`);

        if (q.parentContextId) {
          assert.ok(
            contextIds.has(q.parentContextId),
            `Question ${q.id} references missing parentContextId ${q.parentContextId}`
          );
        }
      });

      for (const ctx of test.parentContexts) {
        assert.ok(ctx.questionNumbers.length > 0, `Context ${ctx.id} must list questionNumbers`);
        for (const num of ctx.questionNumbers) {
          const matchingQ = test.questions.find((q) => q.number === num);
          assert.ok(matchingQ, `Context ${ctx.id} references unknown question number ${num}`);
          assert.equal(
            matchingQ.parentContextId,
            ctx.id,
            `Question ${matchingQ.id} must link back to context ${ctx.id}`
          );
        }
      }
    });

    it(`${test.id}: contains zero forbidden SVG constructs or UI contract strings`, () => {
      const serialized = JSON.stringify(test);
      for (const forbidden of FORBIDDEN_UI_STRINGS) {
        assert.ok(
          !serialized.includes(forbidden),
          `${test.id} must not contain forbidden UI contract string "${forbidden}"`
        );
      }

      const svgs = collectSvgStrings(test);
      for (const svg of svgs) {
        const lower = svg.toLowerCase();
        assert.ok(!lower.includes('<style'), `SVG in ${test.id} must not contain <style>`);
        assert.ok(!lower.includes('<script'), `SVG in ${test.id} must not contain <script>`);
        assert.ok(!lower.includes('<animate'), `SVG in ${test.id} must not contain SMIL <animate>`);
        assert.ok(!/url\s*\(/i.test(svg), `SVG in ${test.id} must not contain url(...)`);
        assert.ok(!/\son[a-z]+\s*=/i.test(svg), `SVG in ${test.id} must not contain inline on* handlers`);
        assert.ok(svg.includes('<svg') && svg.includes('viewBox='), `SVG in ${test.id} must have viewBox`);
      }
    });

    it(`${test.id}: geometry construction points match control + rubric and include diagrams`, () => {
      const geoQuestions = test.questions.filter((q) => q.type === 'geometry_construction');
      if (test.subject === 'ma') {
        assert.ok(
          geoQuestions.length >= 2,
          `MA test ${test.id} must have at least 2 geometry_construction tasks`
        );
      }
      for (const q of geoQuestions) {
        if (q.type !== 'geometry_construction') continue;
        const controlPts = q.controlSubquestion?.points ?? 0;
        const rubricPts = q.selfAssessmentRubric.reduce((sum, r) => sum + r.points, 0);
        assert.equal(
          controlPts + rubricPts,
          q.maxPoints,
          `${q.id}: control (${controlPts}) + rubric (${rubricPts}) must equal maxPoints (${q.maxPoints})`
        );
        assert.ok(q.printableDiagramSvg, `${q.id} must include printableDiagramSvg`);
        assert.ok(q.solutionDiagramSvg, `${q.id} must include solutionDiagramSvg`);
        assert.equal(q.isIllustrativeImage, true, `${q.id} must set isIllustrativeImage: true`);
      }
    });

    it(`${test.id}: perfect answers + full self-assessment evaluate to 50/50 (100%)`, () => {
      const { answers, selfAssessments } = buildPerfectAnswers(test);
      const evaluation = evaluateCermatTest(test, answers, selfAssessments);

      assert.equal(evaluation.maxPoints, 50);
      assert.equal(evaluation.totalEarnedPoints, 50);
      assert.equal(evaluation.percentage, 100);
      assert.equal(evaluation.answeredCount, test.questions.length);
      assert.equal(evaluation.hasPendingSelfAssessment, false);

      for (const q of test.questions) {
        const res = evaluation.questionResults[q.id];
        assert.equal(res.earnedPoints, q.maxPoints, `${q.id} should earn full ${q.maxPoints} pts`);
        assert.equal(res.status, 'correct', `${q.id} should have status 'correct'`);
      }
    });
  }

  it('covers all 7 CermatQuestionTypes and key ČJ/MA format nuances across CERMAT_TESTS', () => {
    const seenTypes = new Set<CermatQuestionType>();
    let hasDuplicateMatching = false;
    let hasUniqueMatching = false;
    let hasCaseSensitiveUnorderedShortText = false;

    for (const test of CERMAT_TESTS) {
      for (const q of test.questions) {
        seenTypes.add(q.type);
        if (q.type === 'matching') {
          if (q.allowDuplicateChoices) hasDuplicateMatching = true;
          else hasUniqueMatching = true;
        }
        if (
          q.type === 'short_text_input' &&
          q.unorderedSet &&
          q.fields.some((f) => f.caseSensitive)
        ) {
          hasCaseSensitiveUnorderedShortText = true;
        }
      }
    }

    for (const t of ALL_QUESTION_TYPES) {
      assert.ok(seenTypes.has(t), `Missing question type "${t}" across CERMAT_TESTS`);
    }
    assert.ok(hasUniqueMatching, 'Must include matching with allowDuplicateChoices: false');
    assert.ok(hasDuplicateMatching, 'Must include matching with allowDuplicateChoices: true');
    assert.ok(
      hasCaseSensitiveUnorderedShortText,
      'Must include case-sensitive unorderedSet short_text_input (ČJ orthography)'
    );
  });

  it('evaluates realistic alternative student inputs (math equivalence & unordered ČJ spelling)', () => {
    // MA 2026 Q2: decimal 0,5 equivalent to 1/2
    const ma26q2 = CERMAT_TEST_MA_2026_1.questions.find((q) => q.id === 'ma26-q2') as CermatQuestion;
    const q2Res = evaluateCermatQuestion(ma26q2, {
      type: 'short_text_input',
      values: { '2.1': '0,5', '2.2': '4/2' },
    });
    assert.equal(q2Res.earnedPoints, 2);

    // MA 2026 Q3: commuted factorization (1+4n)(1-4n)
    const ma26q3 = CERMAT_TEST_MA_2026_1.questions.find((q) => q.id === 'ma26-q3') as CermatQuestion;
    const q3Res = evaluateCermatQuestion(ma26q3, {
      type: 'short_text_input',
      values: { '3.1': '(1+4n)(1-4n)', '3.2': '9 + 8x', '3.3': '4b² + 9a²' },
    });
    assert.equal(q3Res.earnedPoints, 3);

    // MA 2026 Q16: equivalent formula 4(n+1)
    const ma26q16 = CERMAT_TEST_MA_2026_1.questions.find((q) => q.id === 'ma26-q16') as CermatQuestion;
    const q16Res = evaluateCermatQuestion(ma26q16, {
      type: 'open_math_step_by_step',
      results: { '16.1': '44', '16.2': '225', '16.3': '4(n+1)' },
    });
    assert.equal(q16Res.earnedPoints, 6);

    // ČJ 2026 Q16: unordered spelling corrections, case-sensitive + extra wrong word penalty
    const cj26q16 = CERMAT_TEST_CJ_2026_1.questions.find((q) => q.id === 'cj26-q16') as CermatQuestion;
    const cj16Full = evaluateCermatQuestion(cj26q16, {
      type: 'short_text_input',
      values: {
        '16.1': 'výjimku',
        '16.2': 'vítězství',
        '16.3': 'rozuměl',
        '16.4': 'zúčastnili',
      },
    });
    assert.equal(cj16Full.earnedPoints, 4);

    // Wrong capitalization on one word + 3 correct => 3 - 1 penalty = 2 pts
    const cj16Penalty = evaluateCermatQuestion(cj26q16, {
      type: 'short_text_input',
      values: {
        '16.1': 'Výjimku',
        '16.2': 'vítězství',
        '16.3': 'rozuměl',
        '16.4': 'zúčastnili',
      },
    });
    assert.equal(cj16Penalty.earnedPoints, 2);
  });
});
