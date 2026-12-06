import { test } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

import {
  areMathExpressionsEquivalent,
  evaluateCermatQuestion,
  evaluateCermatTest,
  isQuestionAnswered,
  normalizeCermatMathExpression,
} from '../src/utils/cermatEvaluator.ts';
import { CERMAT_MATH_FORMULAS } from '../src/data/cermatFormulas.ts';
import type {
  CermatGeometryConstructionQuestion,
  CermatMatchingQuestion,
  CermatOpenMathStepByStepQuestion,
  CermatOrderingQuestion,
  CermatShortTextInputQuestion,
  CermatSingleChoiceQuestion,
  CermatTest,
  CermatTrueFalseGroupQuestion,
} from '../src/types/cermat.ts';

// ---------------------------------------------------------------------------
// 1. Math normalization & algebraic equivalence
// ---------------------------------------------------------------------------

test('normalizeCermatMathExpression normalizes whitespace, commas, unicode operators, superscripts, and LaTeX', () => {
  assert.equal(normalizeCermatMathExpression('  0,5  '), '0.5');
  assert.equal(normalizeCermatMathExpression('$3{,}14$'), '3.14');
  assert.equal(normalizeCermatMathExpression('1 − 16n²'), '1-16n^2');
  assert.equal(normalizeCermatMathExpression('2 · π · r'), '2*pi*r');
  assert.equal(normalizeCermatMathExpression('$\\frac{1}{2}$'), '(1)/(2)');
  assert.equal(normalizeCermatMathExpression('√2 + √π'), 'sqrt(2)+sqrt(pi)');
  assert.equal(normalizeCermatMathExpression('(1 - 4n)(1 + 4n)'), '(1-4n)(1+4n)');
});

test('areMathExpressionsEquivalent handles numeric, fraction, decimal, pi, sqrt, and algebraic equivalences', () => {
  // Numeric & fraction equivalences
  assert.equal(areMathExpressionsEquivalent('1/2', '0,5'), true);
  assert.equal(areMathExpressionsEquivalent('0,5', '1/2'), true);
  assert.equal(areMathExpressionsEquivalent('0.5', '1/2'), true);
  assert.equal(areMathExpressionsEquivalent('$\\frac{3}{4}$', '0,75'), true);
  assert.equal(areMathExpressionsEquivalent('−3/4', '-0,75'), true);
  assert.equal(areMathExpressionsEquivalent('1 250', '1250'), true);
  assert.equal(areMathExpressionsEquivalent('x = 5', '5'), true);
  assert.equal(areMathExpressionsEquivalent('5', 'x = 5'), true);
  assert.equal(areMathExpressionsEquivalent('y = 5', 'x = 5'), false);

  // Algebraic equivalence: factoring, commutativity, distribution
  assert.equal(areMathExpressionsEquivalent('(1-4n)(1+4n)', '(1+4n)(1-4n)'), true);
  assert.equal(areMathExpressionsEquivalent('(1-4n)(1+4n)', '1-16n^2'), true);
  assert.equal(areMathExpressionsEquivalent('1 − 16n²', '(1 + 4n) · (1 − 4n)'), true);
  assert.equal(areMathExpressionsEquivalent('(a + b)^2', 'a^2 + 2ab + b^2'), true);
  assert.equal(areMathExpressionsEquivalent('(a - b)^2', 'b^2 - 2ba + a^2'), true);
  assert.equal(areMathExpressionsEquivalent('3 - 2x^2', '-2x^2 + 3'), true);
  assert.equal(areMathExpressionsEquivalent('(-x)^2', 'x^2'), true);
  assert.equal(areMathExpressionsEquivalent('-x^2', 'x^2'), false);
  assert.equal(areMathExpressionsEquivalent('(1-4n)(1-4n)', '1-16n^2'), false);

  // Pi & square roots
  assert.equal(areMathExpressionsEquivalent('2\\pi', '2π'), true);
  assert.equal(areMathExpressionsEquivalent('2pi', 'π * 2'), true);
  assert.equal(areMathExpressionsEquivalent('3,14', '\\pi'), false);
  assert.equal(areMathExpressionsEquivalent('√2 + √8', '3\\sqrt{2}'), true);
  assert.equal(areMathExpressionsEquivalent('1/2 + 1/3', '5/6'), true);

  // Reject wrong / mismatched variables / garbage
  assert.equal(areMathExpressionsEquivalent('x + 1', 'y + 1'), false);
  assert.equal(areMathExpressionsEquivalent('10 cm', '10 m'), false);
  assert.equal(areMathExpressionsEquivalent('42abc', '42'), false);
  assert.equal(areMathExpressionsEquivalent('1/0', '1/0'), false);
  assert.equal(areMathExpressionsEquivalent('', '0'), false);
});

test('areMathExpressionsEquivalent resists pathological / DoS payloads in <50ms', () => {
  const malicious = [
    '2^1024',
    '1/2^1024',
    '('.repeat(100) + 'x' + ')'.repeat(100),
    'x+'.repeat(300) + '1',
    'a+b+c+d+e+f',
    '9'.repeat(300),
  ];

  const start = performance.now();
  for (const payload of malicious) {
    assert.equal(areMathExpressionsEquivalent(payload, '1'), false);
    assert.equal(areMathExpressionsEquivalent(payload, 'x'), false);
  }
  const elapsed = performance.now() - start;
  assert.ok(elapsed < 50, `DoS checks should complete in <50ms (took ${elapsed.toFixed(2)}ms)`);
});

// ---------------------------------------------------------------------------
// 2. Type 1: single_choice
// ---------------------------------------------------------------------------

test('Type 1 (single_choice): evaluates correct, incorrect, and unanswered states', () => {
  const q: CermatSingleChoiceQuestion = {
    id: 'cj-q1',
    number: 1,
    displayNumber: '1',
    type: 'single_choice',
    prompt: 'Které z následujících tvrzení odpovídá výchozímu textu?',
    maxPoints: 2,
    options: [
      { key: 'A', text: 'Možnost A' },
      { key: 'B', text: 'Možnost B' },
      { key: 'C', text: 'Možnost C' },
      { key: 'D', text: 'Možnost D' },
    ],
    correctKey: 'C',
    solutionSteps: ['Správná je možnost C.'],
  };

  assert.equal(isQuestionAnswered(q, undefined), false);
  assert.equal(isQuestionAnswered(q, { type: 'single_choice', selectedKey: null }), false);
  assert.equal(isQuestionAnswered(q, { type: 'single_choice', selectedKey: 'C' }), true);

  const unanswered = evaluateCermatQuestion(q);
  assert.equal(unanswered.status, 'unanswered');
  assert.equal(unanswered.earnedPoints, 0);

  const correct = evaluateCermatQuestion(q, { type: 'single_choice', selectedKey: 'c' });
  assert.equal(correct.status, 'correct');
  assert.equal(correct.earnedPoints, 2);

  const wrong = evaluateCermatQuestion(q, { type: 'single_choice', selectedKey: 'A' });
  assert.equal(wrong.status, 'incorrect');
  assert.equal(wrong.earnedPoints, 0);
});

// ---------------------------------------------------------------------------
// 3. Type 2: true_false_group (both 4-item ČJ table & 3-item MA table)
// ---------------------------------------------------------------------------

test('Type 2 (true_false_group): supports 4-statement (4/4=2, 3/4=1) and 3-statement (3/3=4, 2/3=2, 1/3=1) scoring', () => {
  const q4: CermatTrueFalseGroupQuestion = {
    id: 'cj-q2',
    number: 2,
    displayNumber: '2',
    type: 'true_false_group',
    prompt: 'Rozhodněte o každém z následujících tvrzení, zda je pravdivé (A), či nikoli (N).',
    maxPoints: 2,
    statements: [
      { id: '2.1', subNumber: '2.1', text: 'Tvrzení 1', correct: true },
      { id: '2.2', subNumber: '2.2', text: 'Tvrzení 2', correct: false },
      { id: '2.3', subNumber: '2.3', text: 'Tvrzení 3', correct: true },
      { id: '2.4', subNumber: '2.4', text: 'Tvrzení 4', correct: false },
    ],
    scoringRules: { pointsByCorrectCount: { 4: 2, 3: 1 } },
    solutionSteps: ['2.1 A, 2.2 N, 2.3 A, 2.4 N'],
  };

  // Unanswered
  assert.equal(evaluateCermatQuestion(q4).status, 'unanswered');
  // 4/4 -> 2 pts
  const res4 = evaluateCermatQuestion(q4, {
    type: 'true_false_group',
    values: { '2.1': true, '2.2': false, '2.3': true, '2.4': false },
  });
  assert.equal(res4.earnedPoints, 2);
  assert.equal(res4.status, 'correct');

  // 3/4 -> 1 pt (partial)
  const res3 = evaluateCermatQuestion(q4, {
    type: 'true_false_group',
    values: { '2.1': true, '2.2': false, '2.3': true, '2.4': true },
  });
  assert.equal(res3.earnedPoints, 1);
  assert.equal(res3.status, 'partial');

  // 2/4 -> 0 pts (incorrect)
  const res2 = evaluateCermatQuestion(q4, {
    type: 'true_false_group',
    values: { '2.1': true, '2.2': false, '2.3': false, '2.4': true },
  });
  assert.equal(res2.earnedPoints, 0);
  assert.equal(res2.status, 'incorrect');

  // 3-statement MA scoring table: 3/3=4, 2/3=2, 1/3=1
  const q3: CermatTrueFalseGroupQuestion = {
    id: 'ma-q11',
    number: 11,
    displayNumber: '11',
    type: 'true_false_group',
    prompt: 'Rozhodněte o každém tvrzení, zda je pravdivé (A), či nikoli (N).',
    maxPoints: 4,
    statements: [
      { id: '11.1', subNumber: '11.1', text: 'T1', correct: true },
      { id: '11.2', subNumber: '11.2', text: 'T2', correct: true },
      { id: '11.3', subNumber: '11.3', text: 'T3', correct: false },
    ],
    scoringRules: { pointsByCorrectCount: { 3: 4, 2: 2, 1: 1 } },
    solutionSteps: ['11.1 A, 11.2 A, 11.3 N'],
  };

  assert.equal(
    evaluateCermatQuestion(q3, {
      type: 'true_false_group',
      values: { '11.1': true, '11.2': true, '11.3': false },
    }).earnedPoints,
    4
  );
  assert.equal(
    evaluateCermatQuestion(q3, {
      type: 'true_false_group',
      values: { '11.1': true, '11.2': true, '11.3': true },
    }).earnedPoints,
    2
  );
  assert.equal(
    evaluateCermatQuestion(q3, {
      type: 'true_false_group',
      values: { '11.1': true, '11.2': false, '11.3': true },
    }).earnedPoints,
    1
  );
});

// ---------------------------------------------------------------------------
// 4. Type 3: matching (unique vs duplicate choices)
// ---------------------------------------------------------------------------

test('Type 3 (matching): enforces unique choices when allowDuplicateChoices is false and allows repeats when true', () => {
  const uniqueQ: CermatMatchingQuestion = {
    id: 'cj-q15',
    number: 15,
    displayNumber: '15',
    type: 'matching',
    prompt: 'Přiřaďte k jednotlivým větám odpovídající jazykový prostředek (každou možnost nejvýše jednou).',
    maxPoints: 3,
    choices: [
      { key: 'A', text: 'Metafora' },
      { key: 'B', text: 'Personifikace' },
      { key: 'C', text: 'Přirovnání' },
      { key: 'D', text: 'Eufemismus' },
    ],
    items: [
      { id: '15.1', subNumber: '15.1', prompt: 'Položka 1', correctChoiceKey: 'A' },
      { id: '15.2', subNumber: '15.2', prompt: 'Položka 2', correctChoiceKey: 'B' },
      { id: '15.3', subNumber: '15.3', prompt: 'Položka 3', correctChoiceKey: 'C' },
    ],
    allowDuplicateChoices: false,
    pointsPerCorrect: 1,
    solutionSteps: ['15.1 A, 15.2 B, 15.3 C'],
  };

  // All correct unique
  const full = evaluateCermatQuestion(uniqueQ, {
    type: 'matching',
    matches: { '15.1': 'A', '15.2': 'B', '15.3': 'C' },
  });
  assert.equal(full.earnedPoints, 3);
  assert.equal(full.status, 'correct');

  // Duplicate 'A' violates uniqueness — neither 'A' item gets points, only unique 'C' scores 1 pt
  const dup = evaluateCermatQuestion(uniqueQ, {
    type: 'matching',
    matches: { '15.1': 'A', '15.2': 'A', '15.3': 'C' },
  });
  assert.equal(dup.earnedPoints, 1);
  assert.equal(dup.status, 'partial');
  assert.equal(dup.subResults?.['15.1'].isCorrect, false);
  assert.equal(dup.subResults?.['15.2'].isCorrect, false);
  assert.equal(dup.subResults?.['15.3'].isCorrect, true);
  assert.ok(dup.feedback);

  // allowDuplicateChoices: true
  const dupAllowedQ: CermatMatchingQuestion = {
    ...uniqueQ,
    id: 'ma-q15',
    items: [
      { id: '15.1', subNumber: '15.1', prompt: 'Položka 1', correctChoiceKey: 'A' },
      { id: '15.2', subNumber: '15.2', prompt: 'Položka 2', correctChoiceKey: 'A' },
      { id: '15.3', subNumber: '15.3', prompt: 'Položka 3', correctChoiceKey: 'C' },
    ],
    allowDuplicateChoices: true,
    pointsPerCorrect: 2,
    maxPoints: 6,
  };

  const dupAllowedRes = evaluateCermatQuestion(dupAllowedQ, {
    type: 'matching',
    matches: { '15.1': 'A', '15.2': 'A', '15.3': 'C' },
  });
  assert.equal(dupAllowedRes.earnedPoints, 6);
  assert.equal(dupAllowedRes.status, 'correct');
});

// ---------------------------------------------------------------------------
// 5. Type 4: ordering (exact sequence + adjacent pairs + anti-farming)
// ---------------------------------------------------------------------------

test('Type 4 (ordering): awards full points on exact order, partial points on adjacent pairs, and blocks duplicate farming', () => {
  const q: CermatOrderingQuestion = {
    id: 'cj-q20',
    number: 20,
    displayNumber: '20',
    type: 'ordering',
    prompt: 'Seřaďte části textu (A–F) tak, aby na sebe logicky navazovaly.',
    maxPoints: 3,
    blocks: [
      { key: 'A', text: 'Část A' },
      { key: 'B', text: 'Část B' },
      { key: 'C', text: 'Část C' },
      { key: 'D', text: 'Část D' },
      { key: 'E', text: 'Část E' },
      { key: 'F', text: 'Část F' },
    ],
    correctOrder: ['C', 'A', 'E', 'B', 'F', 'D'],
    scoringRules: {
      fullPoints: 3,
      adjacentPairPoints: { 4: 2, 3: 1 },
    },
    solutionSteps: ['Správné pořadí: C–A–E–B–F–D'],
  };

  // Exact match -> 3 pts
  const exact = evaluateCermatQuestion(q, {
    type: 'ordering',
    order: ['C', 'A', 'E', 'B', 'F', 'D'],
  });
  assert.equal(exact.earnedPoints, 3);
  assert.equal(exact.status, 'correct');

  // 3 adjacent pairs: C->A, A->E, B->F (swapped E/B? wait: [C, A, E, D, B, F] has C->A, A->E, B->F = 3 pairs)
  const partial3 = evaluateCermatQuestion(q, {
    type: 'ordering',
    order: ['C', 'A', 'E', 'D', 'B', 'F'],
  });
  assert.equal(partial3.earnedPoints, 1);
  assert.equal(partial3.status, 'partial');

  // 4 adjacent pairs: [A, E, B, F, D, C] has A->E, E->B, B->F, F->D = 4 pairs
  const partial4 = evaluateCermatQuestion(q, {
    type: 'ordering',
    order: ['A', 'E', 'B', 'F', 'D', 'C'],
  });
  assert.equal(partial4.earnedPoints, 2);
  assert.equal(partial4.status, 'partial');

  // Anti-farming: repeating pairs with duplicate keys must NOT grant points
  const farming = evaluateCermatQuestion(q, {
    type: 'ordering',
    order: ['C', 'A', 'E', 'C', 'A', 'E'],
  });
  assert.equal(farming.earnedPoints, 0);
  assert.equal(farming.status, 'incorrect');
});

// ---------------------------------------------------------------------------
// 6. Type 5: short_text_input (case-sensitive ČJ + unordered set with penalties + math fields)
// ---------------------------------------------------------------------------

test('Type 5 (short_text_input): enforces case-sensitive ČJ spelling and unordered set penalty rules', () => {
  const caseSensitiveQ: CermatShortTextInputQuestion = {
    id: 'cj-q7',
    number: 7,
    displayNumber: '7',
    type: 'short_text_input',
    prompt: 'Vypište z textu vlastní jméno přesně s velkým písmenem.',
    maxPoints: 2,
    fields: [
      {
        id: '7.1',
        label: '1. výraz',
        acceptedAnswers: ['Karlův most'],
        caseSensitive: true,
        evaluationMode: 'text',
      },
      {
        id: '7.2',
        label: '2. výraz',
        acceptedAnswers: ['výjimka'],
        caseSensitive: false,
        evaluationMode: 'text',
      },
    ],
    scoringRules: { pointsPerCorrect: 1 },
    solutionSteps: ['Karlův most, výjimka'],
  };

  // Lowercase fails case-sensitive field 7.1, uppercase succeeds case-insensitive field 7.2
  const caseRes = evaluateCermatQuestion(caseSensitiveQ, {
    type: 'short_text_input',
    values: { '7.1': 'karlův most', '7.2': 'VÝJIMKA' },
  });
  assert.equal(caseRes.earnedPoints, 1);
  assert.equal(caseRes.subResults?.['7.1'].isCorrect, false);
  assert.equal(caseRes.subResults?.['7.2'].isCorrect, true);

  // Unordered 4-word proofreading task with CERMAT -1 penalty per wrong word
  const proofreadingQ: CermatShortTextInputQuestion = {
    id: 'cj-q22',
    number: 22,
    displayNumber: '22',
    type: 'short_text_input',
    prompt: 'Najděte v textu 4 pravopisné chyby a napište slova pravopisně správně.',
    maxPoints: 4,
    unorderedSet: true,
    fields: [
      { id: 'w1', acceptedAnswers: ['výjimka'], caseSensitive: false, evaluationMode: 'text' },
      { id: 'w2', acceptedAnswers: ['shlédli', 'zhlédli'], caseSensitive: false, evaluationMode: 'text' },
      { id: 'w3', acceptedAnswers: ['nejjasnější'], caseSensitive: false, evaluationMode: 'text' },
      { id: 'w4', acceptedAnswers: ['oběť'], caseSensitive: false, evaluationMode: 'text' },
    ],
    scoringRules: {
      pointsPerCorrect: 1,
      penaltyPerExtra: 1,
    },
    solutionSteps: ['výjimka, zhlédli, nejjasnější, oběť'],
  };

  // Any order, all 4 correct -> 4 pts
  const all4 = evaluateCermatQuestion(proofreadingQ, {
    type: 'short_text_input',
    values: { w1: 'oběť', w2: 'nejjasnější', w3: 'výjimka', w4: 'zhlédli' },
  });
  assert.equal(all4.earnedPoints, 4);
  assert.equal(all4.status, 'correct');

  // 3 correct + 1 wrong -> 3 - 1 = 2 pts
  const threePlusOneWrong = evaluateCermatQuestion(proofreadingQ, {
    type: 'short_text_input',
    values: { w1: 'oběť', w2: 'výjimka', w3: 'zhlédli', w4: 'špatné' },
  });
  assert.equal(threePlusOneWrong.earnedPoints, 2);
  assert.equal(threePlusOneWrong.status, 'partial');

  // 3 correct + 1 blank -> 3 - 0 = 3 pts (no extra wrong word penalty)
  const threePlusBlank = evaluateCermatQuestion(proofreadingQ, {
    type: 'short_text_input',
    values: { w1: 'oběť', w2: 'výjimka', w3: 'zhlédli', w4: '' },
  });
  assert.equal(threePlusBlank.earnedPoints, 3);
  assert.equal(threePlusBlank.status, 'partial');

  // Duplicate correct word only counts once; duplicate incurs penaltyPerExtra (2 correct, 1 duplicate wrong -> 2 - 1 = 1 pt)
  const duplicateWord = evaluateCermatQuestion(proofreadingQ, {
    type: 'short_text_input',
    values: { w1: 'výjimka', w2: 'výjimka', w3: 'oběť', w4: '' },
  });
  assert.equal(duplicateWord.earnedPoints, 1);

  // Floor at 0 (1 correct, 3 wrong -> max(0, 1 - 3) = 0)
  const floorZero = evaluateCermatQuestion(proofreadingQ, {
    type: 'short_text_input',
    values: { w1: 'výjimka', w2: 'a', w3: 'b', w4: 'c' },
  });
  assert.equal(floorZero.earnedPoints, 0);
  assert.equal(floorZero.status, 'incorrect');
});

test('Type 5 (short_text_input): evaluates math fields with algebraic equivalence', () => {
  const mathShortQ: CermatShortTextInputQuestion = {
    id: 'ma-q4',
    number: 4,
    displayNumber: '4',
    type: 'short_text_input',
    prompt: 'Rozložte výraz $1 - 16n^2$ na součin.',
    maxPoints: 2,
    showMathToolbar: true,
    fields: [
      {
        id: '4.1',
        label: 'Rozklad',
        acceptedAnswers: ['(1-4n)(1+4n)'],
        evaluationMode: 'math',
      },
    ],
    solutionSteps: ['Použijeme vzorec $a^2 - b^2 = (a-b)(a+b)$.'],
  };

  const eqRes = evaluateCermatQuestion(mathShortQ, {
    type: 'short_text_input',
    values: { '4.1': '(1 + 4n)(1 − 4n)' },
  });
  assert.equal(eqRes.earnedPoints, 2);
  assert.equal(eqRes.status, 'correct');
});

// ---------------------------------------------------------------------------
// 7. Type 6: open_math_step_by_step (system of equations + intermediate checks)
// ---------------------------------------------------------------------------

test('Type 6 (open_math_step_by_step): evaluates system of equations with partial & intermediate credit and clamping', () => {
  const systemQ: CermatOpenMathStepByStepQuestion = {
    id: 'ma-q5',
    number: 5,
    displayNumber: '5',
    type: 'open_math_step_by_step',
    prompt: 'Vyřešte soustavu rovnic: $2x + y = 7$ a $x - y = 2$.',
    maxPoints: 4,
    allowNotesWorkspace: true,
    resultFields: [
      { id: 'x', label: 'x =', acceptedAnswers: ['3'], evaluationMode: 'math' },
      { id: 'y', label: 'y =', acceptedAnswers: ['1'], evaluationMode: 'math' },
    ],
    intermediateChecks: [
      { id: 'sum_eq', label: 'Po sečtení rovnic: 3x =', acceptedAnswers: ['9'], points: 1 },
    ],
    scoringRules: {
      pointsPerResultField: 2,
      allRequiredForFullPoints: false,
    },
    solutionSteps: ['Sečteme rovnice: $3x = 9 \\Rightarrow x = 3$, pak $y = 1$.'],
  };

  // Both results correct -> 4 pts (clamped to maxPoints even with intermediate check)
  const full = evaluateCermatQuestion(systemQ, {
    type: 'open_math_step_by_step',
    results: { x: '3', y: '1' },
    intermediate: { sum_eq: '9' },
    notes: '3x = 9',
  });
  assert.equal(full.earnedPoints, 4);
  assert.equal(full.status, 'correct');

  // Only x correct (2 pts) + intermediate check (1 pt) = 3 pts
  const partial = evaluateCermatQuestion(systemQ, {
    type: 'open_math_step_by_step',
    results: { x: '3', y: '0' },
    intermediate: { sum_eq: '9' },
  });
  assert.equal(partial.earnedPoints, 3);
  assert.equal(partial.status, 'partial');

  // Both results wrong, only intermediate check right -> 1 pt
  const onlyIntermediate = evaluateCermatQuestion(systemQ, {
    type: 'open_math_step_by_step',
    results: { x: '4', y: '2' },
    intermediate: { sum_eq: '9' },
  });
  assert.equal(onlyIntermediate.earnedPoints, 1);
  assert.equal(onlyIntermediate.status, 'partial');
});

// ---------------------------------------------------------------------------
// 8. Type 7: geometry_construction (control subquestion + self-assessment + clamping)
// ---------------------------------------------------------------------------

test('Type 7 (geometry_construction): evaluates control subquestion, pending self-assessment, and clamps rubric points', () => {
  const geoQ: CermatGeometryConstructionQuestion = {
    id: 'ma-q9',
    number: 9,
    displayNumber: '9',
    type: 'geometry_construction',
    prompt: 'Sestrojte rovnoramenný trojúhelník ABC se základnou AB.',
    instructions: 'Rýsujte na papír pomocí kružítka a pravítka.',
    maxPoints: 3,
    controlSubquestion: {
      prompt: 'Kolik různých řešení má úloha v polorovině nad přímkou AB?',
      inputType: 'number',
      acceptedAnswers: ['2'],
      points: 1,
    },
    selfAssessmentRubric: [
      { id: 'r1', criterion: 'Správná konstrukce osy úsečky AB', points: 1 },
      { id: 'r2', criterion: 'Správně sestrojený vrchol C a obtáhnutí trojúhelníku', points: 2 },
    ],
    solutionSteps: ['Sestrojte osu úsečky AB a kružnici o poloměru ramene.'],
  };

  // Before self-assessment -> pending_self_assessment, autoPoints counted
  const pending = evaluateCermatQuestion(geoQ, {
    type: 'geometry_construction',
    controlAnswer: '2',
    completedOnPaper: true,
  });
  assert.equal(pending.status, 'pending_self_assessment');
  assert.equal(pending.requiresSelfAssessment, true);
  assert.equal(pending.autoPoints, 1);
  assert.equal(pending.selfAssessedPoints, 0);
  assert.equal(pending.earnedPoints, 1);

  // After full self-assessment: control (1) + r1 (1) + r2 (2) = 4, clamped to maxPoints (3)
  const clamped = evaluateCermatQuestion(
    geoQ,
    { type: 'geometry_construction', controlAnswer: '2', completedOnPaper: true },
    { r1: true, r2: true }
  );
  assert.equal(clamped.status, 'correct');
  assert.equal(clamped.autoPoints, 1);
  assert.equal(clamped.selfAssessedPoints, 3);
  assert.equal(clamped.earnedPoints, 3);

  // Partial self-assessment with wrong control answer -> 1 pt (partial)
  const partial = evaluateCermatQuestion(
    geoQ,
    { type: 'geometry_construction', controlAnswer: '1', completedOnPaper: true },
    { r1: true, r2: false }
  );
  assert.equal(partial.status, 'partial');
  assert.equal(partial.autoPoints, 0);
  assert.equal(partial.selfAssessedPoints, 1);
  assert.equal(partial.earnedPoints, 1);
});

// ---------------------------------------------------------------------------
// 9. Whole test evaluation & formula reference data sanity checks
// ---------------------------------------------------------------------------

test('evaluateCermatTest aggregates scores, answeredCount, percentage, and pending self-assessment flag', () => {
  const sampleTest: CermatTest = {
    id: 'test-ma-mini',
    slug: 'ma-mini',
    title: 'Mini test MA',
    subject: 'ma',
    year: 2025,
    termLabel: '1. řádný termín',
    officialQuestionCount: 2,
    maxPoints: 5,
    timeLimitMinutes: 70,
    description: 'Ukázkový mini test',
    isPublic: true,
    parentContexts: [],
    questions: [
      {
        id: 'q1',
        number: 1,
        displayNumber: '1',
        type: 'single_choice',
        prompt: 'Vyber A',
        maxPoints: 2,
        options: [
          { key: 'A', text: 'Ano' },
          { key: 'B', text: 'Ne' },
        ],
        correctKey: 'A',
        solutionSteps: ['A'],
      },
      {
        id: 'q2',
        number: 2,
        displayNumber: '2',
        type: 'geometry_construction',
        prompt: 'Sestroj čtverec',
        instructions: 'Na papír.',
        maxPoints: 3,
        selfAssessmentRubric: [{ id: 'c1', criterion: 'Sestrojeno správně', points: 3 }],
        solutionSteps: ['Krok 1'],
      },
    ],
  };

  const beforeSelf = evaluateCermatTest(sampleTest, {
    q1: { type: 'single_choice', selectedKey: 'A' },
  });
  assert.equal(beforeSelf.totalEarnedPoints, 2);
  assert.equal(beforeSelf.maxPoints, 5);
  assert.equal(beforeSelf.percentage, 40);
  assert.equal(beforeSelf.answeredCount, 1);
  assert.equal(beforeSelf.totalQuestions, 2);
  assert.equal(beforeSelf.hasPendingSelfAssessment, true);

  const afterSelf = evaluateCermatTest(
    sampleTest,
    {
      q1: { type: 'single_choice', selectedKey: 'A' },
      q2: { type: 'geometry_construction', completedOnPaper: true },
    },
    { q2: { c1: true } }
  );
  assert.equal(afterSelf.totalEarnedPoints, 5);
  assert.equal(afterSelf.percentage, 100);
  assert.equal(afterSelf.answeredCount, 2);
  assert.equal(afterSelf.hasPendingSelfAssessment, false);
});

test('CERMAT_MATH_FORMULAS exports all 6 required sections with KaTeX-wrapped formulas', () => {
  assert.equal(CERMAT_MATH_FORMULAS.length, 6);
  const powers = CERMAT_MATH_FORMULAS.find((s) => s.id === 'powers-11-20');
  assert.ok(powers, 'powers-11-20 section must exist');
  assert.equal(powers.items.length, 10);
  for (const section of CERMAT_MATH_FORMULAS) {
    assert.ok(section.title.length > 0);
    assert.ok(section.items.length > 0);
    for (const item of section.items) {
      assert.ok(item.label.length > 0);
      assert.ok(
        item.formula.startsWith('$') && item.formula.endsWith('$'),
        `Formula "${item.formula}" should be wrapped in $...$ for KaTeX`
      );
    }
  }
});
