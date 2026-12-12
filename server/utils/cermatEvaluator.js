/**
 * Server-side 1:1 ESM JS port of `src/utils/cermatEvaluator.ts`
 * + security helpers to strip answer keys / solutions when `hideResultsForStudents === true`.
 *
 * ZERO eval / Function — deterministic safe recursive-descent AST evaluator.
 */

import {
  evaluateStudentAnswer,
  normalizeCaseSensitiveTextAnswer,
  normalizeMathAnswer,
  parseFraction,
} from './mathEvaluator.js';

const MAX_RAW_INPUT_LENGTH = 512;
const MAX_EXPR_LENGTH = 256;
const MAX_TOKENS = 128;
const MAX_AST_DEPTH = 24;
const MAX_VARIABLES = 4;
const MAX_EXPONENT_ABS = 20;
const RELATIVE_TOLERANCE = 1e-8;
const MIN_FINITE_SAMPLES = 4;

const SUPERSCRIPT_MAP = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁻': '-',
};

const SAMPLE_POINTS = [
  [1.3719, 2.7183, 0.6181, 3.3166],
  [2.2361, 0.7854, 4.1231, 1.618],
  [0.4321, 3.6056, 1.7321, 2.4495],
  [3.1623, 1.4142, 2.8284, 0.866],
  [0.9127, 4.4721, 3.873, 1.2599],
  [4.7958, 1.9129, 0.3142, 2.6458],
  [-1.3719, 2.1544, -0.7321, 3.1123],
  [-2.6458, -1.7321, 2.2361, -0.5774],
  [1.618, -3.3166, -1.4142, 2.7183],
  [-0.6181, -2.4495, -3.1623, -1.9129],
];

function roundPoints(value) {
  return Math.round(value * 100) / 100;
}

function clampPoints(value, maxPoints) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(maxPoints, roundPoints(value)));
}

export function deriveQuestionStatus(answered, earnedPoints, maxPoints) {
  if (!answered) return 'unanswered';
  if (maxPoints > 0 && earnedPoints >= maxPoints) return 'correct';
  if (earnedPoints > 0) return 'partial';
  return 'incorrect';
}

function exceedsMaxParenDepth(expr, maxDepth) {
  let depth = 0;
  for (let i = 0; i < expr.length; i++) {
    if (expr[i] === '(') {
      depth++;
      if (depth > maxDepth) return true;
    } else if (expr[i] === ')') {
      depth--;
      if (depth < 0) return true;
    }
  }
  return false;
}

function stripBalancedOuterParens(expr) {
  let s = expr;
  let stripped = 0;
  while (s.length >= 2 && s.startsWith('(') && s.endsWith(')') && stripped < MAX_AST_DEPTH) {
    let depth = 0;
    let wrapsWhole = true;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') depth--;
      if (depth === 0 && i < s.length - 1) {
        wrapsWhole = false;
        break;
      }
    }
    if (!wrapsWhole || depth !== 0) break;
    s = s.slice(1, -1);
    stripped++;
  }
  return s;
}

function replaceLatexCommandBraces(input, pattern, replacer) {
  let current = input;
  for (let pass = 0; pass < 8; pass++) {
    const next = current.replace(pattern, replacer);
    if (next === current) break;
    current = next;
  }
  return current;
}

export function normalizeCermatMathExpression(raw) {
  if (typeof raw !== 'string') return '';
  if (raw.length > MAX_RAW_INPUT_LENGTH) return '';

  let s = raw.trim();
  if (!s) return '';

  s = s.replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '').trim();

  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (run) => {
    const mapped = Array.from(run)
      .map((ch) => SUPERSCRIPT_MAP[ch] ?? '')
      .join('');
    if (!mapped) return '';
    return mapped.length === 1 ? `^${mapped}` : `^(${mapped})`;
  });

  s = s
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/[\u00B7\u22C5\u00D7]/g, '*')
    .replace(/\u00F7/g, '/')
    .replace(/[πΠ]/g, 'pi');

  s = s
    .replace(/\\left\b|\\right\b/g, '')
    .replace(/\\(?:quad|qquad|,|;|!| )/g, '')
    .replace(/\{,\}/g, '.')
    .replace(/\\(?:cdot|times)\b/g, '*')
    .replace(/\\div\b/g, '/')
    .replace(/\\pi\b/g, 'pi');

  s = replaceLatexCommandBraces(
    s,
    /\\[dt]?frac\{([^{}]+)\}\{([^{}]+)\}/g,
    (_, num, den) => `((${num})/(${den}))`
  );

  s = replaceLatexCommandBraces(
    s,
    /\\sqrt\{([^{}]+)\}/g,
    (_, inner) => `sqrt(${inner})`
  );

  s = replaceLatexCommandBraces(
    s,
    /\^\{([^{}]+)\}/g,
    (_, exp) => (exp.length === 1 ? `^${exp}` : `^(${exp})`)
  );

  s = s.replace(/√\s*\(/g, 'sqrt(');
  s = s.replace(/√\s*(pi|\d+(?:[.,]\d+)?|[a-zA-Z])/gi, 'sqrt($1)');
  s = s.replace(/\[/g, '(').replace(/\]/g, ')');
  s = s.toLowerCase().replace(/\s+/g, '').replace(/,/g, '.');

  if (!s || s.length > MAX_EXPR_LENGTH || exceedsMaxParenDepth(s, MAX_AST_DEPTH)) return '';

  return stripBalancedOuterParens(s);
}

function tokenizeMathExpr(expr) {
  if (!expr || expr.length > MAX_EXPR_LENGTH) return null;

  const tokens = [];
  let i = 0;

  while (i < expr.length) {
    if (tokens.length >= MAX_TOKENS) return null;
    const ch = expr[i];

    if (
      (ch >= '0' && ch <= '9') ||
      (ch === '.' && i + 1 < expr.length && expr[i + 1] >= '0' && expr[i + 1] <= '9')
    ) {
      const start = i;
      let dotCount = 0;
      while (i < expr.length && ((expr[i] >= '0' && expr[i] <= '9') || expr[i] === '.')) {
        if (expr[i] === '.') dotCount++;
        i++;
      }
      if (dotCount > 1) return null;
      const rawNum = expr.slice(start, i);
      const intPart = rawNum.split('.')[0];
      if (rawNum.length > 32 || intPart.length > 15) return null;
      const num = Number(rawNum);
      if (!Number.isFinite(num)) return null;
      tokens.push({ type: 'num', value: num });
      continue;
    }

    if (expr.startsWith('sqrt', i)) {
      tokens.push({ type: 'func', name: 'sqrt' });
      i += 4;
      continue;
    }
    if (expr.startsWith('pi', i)) {
      tokens.push({ type: 'const', value: Math.PI });
      i += 2;
      continue;
    }

    if (ch >= 'a' && ch <= 'z') {
      tokens.push({ type: 'var', name: ch });
      i++;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'op', op: ch });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }

    return null;
  }

  return tokens.length > 0 ? tokens : null;
}

function canStartImplicitFactor(token) {
  if (!token) return false;
  return (
    token.type === 'var' ||
    token.type === 'const' ||
    token.type === 'func' ||
    token.type === 'lparen' ||
    token.type === 'num'
  );
}

function parseMathAst(expr) {
  const tokens = tokenizeMathExpr(expr);
  if (!tokens) return null;

  let pos = 0;
  const variables = new Set();

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseAdd = (depth) => {
    if (depth > MAX_AST_DEPTH) return null;
    let left = parseMul(depth + 1);
    if (!left) return null;

    while (true) {
      const tok = peek();
      if (tok && tok.type === 'op' && (tok.op === '+' || tok.op === '-')) {
        consume();
        const right = parseMul(depth + 1);
        if (!right) return null;
        left = { kind: 'binary', op: tok.op, left, right };
      } else {
        break;
      }
    }
    return left;
  };

  const parseMul = (depth) => {
    if (depth > MAX_AST_DEPTH) return null;
    let left = parseUnary(depth + 1);
    if (!left) return null;

    while (true) {
      const tok = peek();
      if (tok && tok.type === 'op' && (tok.op === '*' || tok.op === '/')) {
        consume();
        const right = parseUnary(depth + 1);
        if (!right) return null;
        left = { kind: 'binary', op: tok.op, left, right };
      } else if (canStartImplicitFactor(tok)) {
        const right = parsePow(depth + 1);
        if (!right) return null;
        left = { kind: 'binary', op: '*', left, right };
      } else {
        break;
      }
    }
    return left;
  };

  const parseUnary = (depth) => {
    if (depth > MAX_AST_DEPTH) return null;
    const tok = peek();
    if (tok && tok.type === 'op' && (tok.op === '+' || tok.op === '-')) {
      consume();
      const arg = parseUnary(depth + 1);
      if (!arg) return null;
      return { kind: 'unary', op: tok.op, arg };
    }
    return parsePow(depth + 1);
  };

  const parsePow = (depth) => {
    if (depth > MAX_AST_DEPTH) return null;
    const base = parsePrimary(depth + 1);
    if (!base) return null;

    const tok = peek();
    if (tok && tok.type === 'op' && tok.op === '^') {
      consume();
      const exp = parseUnary(depth + 1);
      if (!exp) return null;
      return { kind: 'binary', op: '^', left: base, right: exp };
    }
    return base;
  };

  const parsePrimary = (depth) => {
    if (depth > MAX_AST_DEPTH) return null;
    const tok = peek();
    if (!tok) return null;

    if (tok.type === 'num' || tok.type === 'const') {
      consume();
      return { kind: 'num', value: tok.value };
    }

    if (tok.type === 'var') {
      consume();
      variables.add(tok.name);
      if (variables.size > MAX_VARIABLES) return null;
      return { kind: 'var', name: tok.name };
    }

    if (tok.type === 'func' && tok.name === 'sqrt') {
      consume();
      const next = peek();
      if (next && next.type === 'lparen') {
        consume();
        const inner = parseAdd(depth + 1);
        if (!inner) return null;
        const close = peek();
        if (!close || close.type !== 'rparen') return null;
        consume();
        return { kind: 'call', name: 'sqrt', arg: inner };
      }
      const atom = parsePrimary(depth + 1);
      if (!atom) return null;
      return { kind: 'call', name: 'sqrt', arg: atom };
    }

    if (tok.type === 'lparen') {
      consume();
      const inner = parseAdd(depth + 1);
      if (!inner) return null;
      const close = peek();
      if (!close || close.type !== 'rparen') return null;
      consume();
      return inner;
    }

    return null;
  };

  const ast = parseAdd(0);
  if (!ast || pos !== tokens.length) return null;
  return { ast, variables };
}

function evalMathAst(node, env, depth = 0) {
  if (depth > MAX_AST_DEPTH + 4) return NaN;

  switch (node.kind) {
    case 'num':
      return node.value;
    case 'var':
      return env[node.name] ?? NaN;
    case 'unary': {
      const val = evalMathAst(node.arg, env, depth + 1);
      if (!Number.isFinite(val)) return NaN;
      return node.op === '-' ? -val : val;
    }
    case 'call': {
      const val = evalMathAst(node.arg, env, depth + 1);
      if (!Number.isFinite(val) || val < 0) return NaN;
      return Math.sqrt(val);
    }
    case 'binary': {
      const left = evalMathAst(node.left, env, depth + 1);
      const right = evalMathAst(node.right, env, depth + 1);
      if (!Number.isFinite(left) || !Number.isFinite(right)) return NaN;

      switch (node.op) {
        case '+':
          return left + right;
        case '-':
          return left - right;
        case '*':
          return left * right;
        case '/':
          if (Math.abs(right) < 1e-15) return NaN;
          return left / right;
        case '^': {
          if (Math.abs(right) > MAX_EXPONENT_ABS) return NaN;
          if (left < 0 && !Number.isInteger(right)) return NaN;
          const result = Math.pow(left, right);
          return Number.isFinite(result) ? result : NaN;
        }
      }
    }
  }
  return NaN;
}

function splitLeadingAssignment(expr) {
  const match = expr.match(/^([a-z])=([^=]+)$/);
  if (!match) return { lhs: null, rhs: expr };
  return { lhs: match[1], rhs: stripBalancedOuterParens(match[2]) };
}

function numbersNearlyEqual(a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= RELATIVE_TOLERANCE * scale;
}

function isParsedMathAstWellDefined(parsed) {
  const vars = Array.from(parsed.variables).sort();
  if (vars.length > MAX_VARIABLES) return false;
  if (vars.length === 0) {
    return Number.isFinite(evalMathAst(parsed.ast, {}));
  }
  let finiteCount = 0;
  for (const row of SAMPLE_POINTS) {
    const env = {};
    for (let idx = 0; idx < vars.length; idx++) {
      env[vars[idx]] = row[idx];
    }
    if (Number.isFinite(evalMathAst(parsed.ast, env))) {
      finiteCount++;
      if (finiteCount >= MIN_FINITE_SAMPLES) return true;
    }
  }
  return false;
}

export function areMathExpressionsEquivalent(userInput, accepted) {
  if (typeof userInput !== 'string' || typeof accepted !== 'string') return false;
  if (!userInput.trim() || !accepted.trim()) return false;
  if (userInput.length > MAX_RAW_INPUT_LENGTH || accepted.length > MAX_RAW_INPUT_LENGTH) {
    return false;
  }

  const normUser = normalizeCermatMathExpression(userInput);
  const normAccepted = normalizeCermatMathExpression(accepted);
  if (!normUser || !normAccepted) return false;

  const userAssign = splitLeadingAssignment(normUser);
  const accAssign = splitLeadingAssignment(normAccepted);
  if (userAssign.lhs && accAssign.lhs && userAssign.lhs !== accAssign.lhs) {
    return false;
  }

  const cleanUser = userAssign.rhs;
  const cleanAccepted = accAssign.rhs;
  if (!cleanUser || !cleanAccepted) return false;

  if (cleanUser === cleanAccepted) {
    const parsed = parseMathAst(cleanUser);
    return parsed ? isParsedMathAstWellDefined(parsed) : true;
  }

  if (
    !cleanUser.includes('=') &&
    !cleanAccepted.includes('=') &&
    !cleanAccepted.includes(';') &&
    !cleanAccepted.includes('|')
  ) {
    const baseUser = normalizeMathAnswer(cleanUser);
    const baseAccepted = normalizeMathAnswer(cleanAccepted);
    if (baseUser && baseAccepted) {
      const uFrac = parseFraction(baseUser);
      const aFrac = parseFraction(baseAccepted);
      if (uFrac && aFrac && numbersNearlyEqual(uFrac.value, aFrac.value)) {
        return true;
      }
      if (evaluateStudentAnswer(cleanUser, cleanAccepted).isCorrect) {
        return true;
      }
    }
  }

  const parsedUser = parseMathAst(cleanUser);
  const parsedAccepted = parseMathAst(cleanAccepted);
  if (!parsedUser || !parsedAccepted) return false;

  const varUnion = Array.from(
    new Set([...parsedUser.variables, ...parsedAccepted.variables])
  ).sort();
  if (varUnion.length > MAX_VARIABLES) return false;

  if (varUnion.length === 0) {
    const uVal = evalMathAst(parsedUser.ast, {});
    const aVal = evalMathAst(parsedAccepted.ast, {});
    return numbersNearlyEqual(uVal, aVal);
  }

  let matchedFiniteSamples = 0;
  for (const row of SAMPLE_POINTS) {
    const env = {};
    for (let idx = 0; idx < varUnion.length; idx++) {
      env[varUnion[idx]] = row[idx];
    }
    const uVal = evalMathAst(parsedUser.ast, env);
    const aVal = evalMathAst(parsedAccepted.ast, env);

    const uFinite = Number.isFinite(uVal);
    const aFinite = Number.isFinite(aVal);
    if (uFinite !== aFinite) return false;
    if (!uFinite && !aFinite) continue;

    if (!numbersNearlyEqual(uVal, aVal)) return false;
    matchedFiniteSamples++;
  }

  return matchedFiniteSamples >= MIN_FINITE_SAMPLES;
}

function normalizeTextValue(raw, caseSensitive) {
  const normalized = normalizeCaseSensitiveTextAnswer(raw);
  return caseSensitive ? normalized : normalized.toLocaleLowerCase('cs-CZ');
}

function matchesShortTextField(rawValue, field) {
  if (typeof rawValue !== 'string' || !rawValue.trim()) return false;
  const accepted = Array.isArray(field.acceptedAnswers) ? field.acceptedAnswers : [];
  if (field.evaluationMode === 'math') {
    return accepted.some((acc) => areMathExpressionsEquivalent(rawValue, acc));
  }
  const caseSensitive = Boolean(field.caseSensitive);
  const userNorm = normalizeTextValue(rawValue, caseSensitive);
  if (!userNorm) return false;
  return accepted.some((acc) => normalizeTextValue(acc, caseSensitive) === userNorm);
}

export function isQuestionAnswered(question, answer) {
  if (!answer || answer.type !== question.type) return false;

  switch (question.type) {
    case 'single_choice':
      return typeof answer.selectedKey === 'string' && answer.selectedKey.trim().length > 0;
    case 'true_false_group':
      return (question.statements || []).some(
        (stmt) => typeof answer.values?.[stmt.id] === 'boolean'
      );
    case 'matching':
      return (question.items || []).some(
        (item) =>
          typeof answer.matches?.[item.id] === 'string' && answer.matches[item.id].trim().length > 0
      );
    case 'ordering':
      return Array.isArray(answer.order) && answer.order.length > 0;
    case 'short_text_input':
      return (question.fields || []).some(
        (field) =>
          typeof answer.values?.[field.id] === 'string' && answer.values[field.id].trim().length > 0
      );
    case 'open_math_step_by_step': {
      const hasResult = (question.resultFields || []).some(
        (field) =>
          typeof answer.results?.[field.id] === 'string' &&
          answer.results[field.id].trim().length > 0
      );
      if (hasResult) return true;
      return (question.intermediateChecks || []).some(
        (check) =>
          typeof answer.intermediate?.[check.id] === 'string' &&
          answer.intermediate[check.id].trim().length > 0
      );
    }
    case 'geometry_construction':
      return (
        Boolean(answer.completedOnPaper) ||
        (typeof answer.controlAnswer === 'string' && answer.controlAnswer.trim().length > 0)
      );
    default:
      return false;
  }
}

function evaluateSingleChoice(question, answer) {
  const selected =
    typeof answer?.selectedKey === 'string' ? answer.selectedKey.trim().toUpperCase() : '';
  const expected = String(question.correctKey || '').trim().toUpperCase();
  const answered = selected.length > 0;
  const isCorrect = answered && selected === expected;
  const earnedPoints = isCorrect ? question.maxPoints : 0;

  return {
    questionId: question.id,
    type: question.type,
    earnedPoints,
    maxPoints: question.maxPoints,
    status: deriveQuestionStatus(answered, earnedPoints, question.maxPoints),
    subResults: {
      [question.id]: {
        isCorrect,
        userValue: selected || undefined,
        expectedValue: expected,
      },
    },
  };
}

function evaluateTrueFalseGroup(question, answer) {
  const answered = isQuestionAnswered(question, answer);
  const subResults = {};
  let correctCount = 0;

  for (const stmt of question.statements || []) {
    const rawVal = answer?.values?.[stmt.id];
    const hasVal = typeof rawVal === 'boolean';
    const isCorrect = hasVal && rawVal === stmt.correct;
    if (isCorrect) correctCount++;

    subResults[stmt.id] = {
      isCorrect,
      userValue: hasVal ? (rawVal ? 'ANO' : 'NE') : undefined,
      expectedValue: stmt.correct ? 'ANO' : 'NE',
    };
  }

  const map = question.scoringRules?.pointsByCorrectCount || {};
  const rawPoints = answered ? (map[correctCount] ?? map[String(correctCount)] ?? 0) : 0;
  const earnedPoints = clampPoints(Number(rawPoints) || 0, question.maxPoints);

  return {
    questionId: question.id,
    type: question.type,
    earnedPoints,
    maxPoints: question.maxPoints,
    status: deriveQuestionStatus(answered, earnedPoints, question.maxPoints),
    subResults,
  };
}

function evaluateMatching(question, answer) {
  const answered = isQuestionAnswered(question, answer);
  const pointsPerCorrect = question.pointsPerCorrect ?? 1;
  const subResults = {};

  const choiceCounts = new Map();
  if (answered) {
    for (const item of question.items || []) {
      const rawChoice = answer?.matches?.[item.id];
      if (typeof rawChoice === 'string' && rawChoice.trim()) {
        const key = rawChoice.trim().toUpperCase();
        choiceCounts.set(key, (choiceCounts.get(key) ?? 0) + 1);
      }
    }
  }

  let correctCount = 0;
  let hasDuplicateViolation = false;

  for (const item of question.items || []) {
    const rawChoice = answer?.matches?.[item.id];
    const normalizedChoice = typeof rawChoice === 'string' ? rawChoice.trim().toUpperCase() : '';
    const expectedChoice = String(item.correctChoiceKey || '').trim().toUpperCase();

    const isDuplicate =
      !question.allowDuplicateChoices &&
      normalizedChoice.length > 0 &&
      (choiceCounts.get(normalizedChoice) ?? 0) > 1;

    if (isDuplicate) hasDuplicateViolation = true;

    const isCorrect = !isDuplicate && normalizedChoice.length > 0 && normalizedChoice === expectedChoice;
    if (isCorrect) correctCount++;

    subResults[item.id] = {
      isCorrect,
      userValue: normalizedChoice || undefined,
      expectedValue: expectedChoice,
    };
  }

  const earnedPoints = answered
    ? clampPoints(correctCount * pointsPerCorrect, question.maxPoints)
    : 0;

  return {
    questionId: question.id,
    type: question.type,
    earnedPoints,
    maxPoints: question.maxPoints,
    status: deriveQuestionStatus(answered, earnedPoints, question.maxPoints),
    subResults,
    ...(hasDuplicateViolation
      ? { feedback: 'Každou možnost lze v této úloze přiřadit nejvýše jednou.' }
      : {}),
  };
}

function evaluateOrdering(question, answer) {
  const userOrder = Array.isArray(answer?.order)
    ? answer.order.map((k) => String(k).trim().toUpperCase()).filter(Boolean)
    : [];
  const correctOrder = (question.correctOrder || []).map((k) => String(k).trim().toUpperCase());
  const answered = userOrder.length > 0;

  const subResults = {};
  for (let i = 0; i < correctOrder.length; i++) {
    const userKey = userOrder[i];
    const expectedKey = correctOrder[i];
    subResults[String(i + 1)] = {
      isCorrect: userKey === expectedKey,
      userValue: userKey,
      expectedValue: expectedKey,
    };
  }

  if (!answered) {
    return {
      questionId: question.id,
      type: question.type,
      earnedPoints: 0,
      maxPoints: question.maxPoints,
      status: 'unanswered',
      subResults,
    };
  }

  const fullPoints = question.scoringRules?.fullPoints ?? question.maxPoints;
  const isExact =
    userOrder.length === correctOrder.length &&
    correctOrder.every((key, idx) => userOrder[idx] === key);

  if (isExact) {
    const earnedPoints = clampPoints(fullPoints, question.maxPoints);
    return {
      questionId: question.id,
      type: question.type,
      earnedPoints,
      maxPoints: question.maxPoints,
      status: deriveQuestionStatus(true, earnedPoints, question.maxPoints),
      subResults,
    };
  }

  const expectedPairs = new Set();
  for (let i = 0; i < correctOrder.length - 1; i++) {
    expectedPairs.add(`${correctOrder[i]}->${correctOrder[i + 1]}`);
  }

  const keyCounts = new Map();
  for (const key of userOrder) {
    keyCounts.set(key, (keyCounts.get(key) ?? 0) + 1);
  }

  const matchedPairs = new Set();
  for (let i = 0; i < userOrder.length - 1; i++) {
    const a = userOrder[i];
    const b = userOrder[i + 1];
    if ((keyCounts.get(a) ?? 0) === 1 && (keyCounts.get(b) ?? 0) === 1) {
      const pairKey = `${a}->${b}`;
      if (expectedPairs.has(pairKey)) {
        matchedPairs.add(pairKey);
      }
    }
  }

  const adjMap = question.scoringRules?.adjacentPairPoints || {};
  const partialPoints = adjMap[matchedPairs.size] ?? adjMap[String(matchedPairs.size)] ?? 0;
  const earnedPoints = clampPoints(Number(partialPoints) || 0, question.maxPoints);

  return {
    questionId: question.id,
    type: question.type,
    earnedPoints,
    maxPoints: question.maxPoints,
    status: deriveQuestionStatus(true, earnedPoints, question.maxPoints),
    subResults,
    ...(earnedPoints > 0
      ? { feedback: `Správně zařazené sousední dvojice: ${matchedPairs.size}.` }
      : {}),
  };
}

function findMaxUnorderedMatches(userEntries, expectedFields) {
  const matchExpectedToUser = new Map();

  const tryAugment = (userIdx, visitedExpected) => {
    const entry = userEntries[userIdx];
    for (let expIdx = 0; expIdx < expectedFields.length; expIdx++) {
      if (visitedExpected.has(expIdx)) continue;
      if (!matchesShortTextField(entry.rawValue, expectedFields[expIdx])) continue;

      visitedExpected.add(expIdx);
      const prevUserIdx = matchExpectedToUser.get(expIdx);
      if (prevUserIdx === undefined || tryAugment(prevUserIdx, visitedExpected)) {
        matchExpectedToUser.set(expIdx, userIdx);
        return true;
      }
    }
    return false;
  };

  for (let userIdx = 0; userIdx < userEntries.length; userIdx++) {
    tryAugment(userIdx, new Set());
  }

  return matchExpectedToUser;
}

function evaluateShortTextInput(question, answer) {
  const fields = Array.isArray(question.fields) ? question.fields : [];
  const answered = isQuestionAnswered(question, answer);
  const subResults = {};
  const rules = question.scoringRules;

  if (!answered) {
    for (const field of fields) {
      subResults[field.id] = {
        isCorrect: false,
        userValue: undefined,
        expectedValue: field.acceptedAnswers?.[0],
      };
    }
    return {
      questionId: question.id,
      type: question.type,
      earnedPoints: 0,
      maxPoints: question.maxPoints,
      status: 'unanswered',
      subResults,
    };
  }

  let correctCount = 0;
  let wrongFilledCount = 0;
  let missingCount = 0;

  if (question.unorderedSet) {
    const nonEmptyEntries = [];
    for (let i = 0; i < fields.length; i++) {
      const field = fields[i];
      const rawVal = answer?.values?.[field.id] ?? '';
      if (typeof rawVal === 'string' && rawVal.trim().length > 0) {
        nonEmptyEntries.push({ fieldIdx: i, fieldId: field.id, rawValue: rawVal });
      }
    }

    const matchExpectedToUser = findMaxUnorderedMatches(nonEmptyEntries, fields);
    const matchedFieldIdxToExpIdx = new Map();
    for (const [expIdx, userIdx] of matchExpectedToUser.entries()) {
      matchedFieldIdxToExpIdx.set(nonEmptyEntries[userIdx].fieldIdx, expIdx);
    }

    const unmatchedExpectedIndices = [];
    for (let i = 0; i < fields.length; i++) {
      if (!matchExpectedToUser.has(i)) {
        unmatchedExpectedIndices.push(i);
      }
    }

    correctCount = matchExpectedToUser.size;
    wrongFilledCount = nonEmptyEntries.length - correctCount;
    missingCount = fields.length - correctCount;

    let unmatchedCursor = 0;
    for (let i = 0; i < fields.length; i++) {
      const field = fields[i];
      const rawVal = answer?.values?.[field.id] ?? '';
      const trimmedVal = typeof rawVal === 'string' ? rawVal.trim() : '';
      const matchedExpIdx = matchedFieldIdxToExpIdx.get(i);

      if (matchedExpIdx !== undefined) {
        subResults[field.id] = {
          isCorrect: true,
          userValue: trimmedVal,
          expectedValue: fields[matchedExpIdx].acceptedAnswers?.[0],
        };
      } else {
        const fallbackExpIdx = unmatchedExpectedIndices[unmatchedCursor++];
        const expectedField = fallbackExpIdx !== undefined ? fields[fallbackExpIdx] : field;
        subResults[field.id] = {
          isCorrect: false,
          userValue: trimmedVal || undefined,
          expectedValue: expectedField.acceptedAnswers?.[0],
        };
      }
    }
  } else {
    for (const field of fields) {
      const rawVal = answer?.values?.[field.id] ?? '';
      const trimmedVal = typeof rawVal === 'string' ? rawVal.trim() : '';
      const isCorrect = matchesShortTextField(rawVal, field);

      if (isCorrect) correctCount++;
      else if (trimmedVal.length > 0) wrongFilledCount++;
      else missingCount++;

      subResults[field.id] = {
        isCorrect,
        userValue: trimmedVal || undefined,
        expectedValue: field.acceptedAnswers?.[0],
      };
    }
  }

  let rawPoints;
  if (rules?.pointsByCorrectCount) {
    const map = rules.pointsByCorrectCount;
    rawPoints = Number(map[correctCount] ?? map[String(correctCount)] ?? 0) || 0;
  } else {
    const defaultPerField = fields.length > 0 ? question.maxPoints / fields.length : 0;
    const pointsPerCorrect = rules?.pointsPerCorrect ?? defaultPerField;
    rawPoints = correctCount * pointsPerCorrect;
  }

  const penalty =
    wrongFilledCount * (rules?.penaltyPerExtra ?? 0) +
    missingCount * (rules?.penaltyPerMissing ?? 0);

  const earnedPoints = clampPoints(Math.max(0, rawPoints - penalty), question.maxPoints);

  return {
    questionId: question.id,
    type: question.type,
    earnedPoints,
    maxPoints: question.maxPoints,
    status: deriveQuestionStatus(true, earnedPoints, question.maxPoints),
    subResults,
  };
}

function evaluateOpenMathStepByStep(question, answer) {
  const answered = isQuestionAnswered(question, answer);
  const subResults = {};
  const resultFields = Array.isArray(question.resultFields) ? question.resultFields : [];

  let correctResultsCount = 0;
  for (const field of resultFields) {
    const rawVal = answer?.results?.[field.id] ?? '';
    const trimmedVal = typeof rawVal === 'string' ? rawVal.trim() : '';
    const mode = field.evaluationMode ?? 'math';
    const accepted = Array.isArray(field.acceptedAnswers) ? field.acceptedAnswers : [];
    const isCorrect =
      trimmedVal.length > 0 &&
      (mode === 'math'
        ? accepted.some((acc) => areMathExpressionsEquivalent(trimmedVal, acc))
        : accepted.some(
            (acc) => normalizeTextValue(trimmedVal, false) === normalizeTextValue(acc, false)
          ));

    if (isCorrect) correctResultsCount++;

    subResults[field.id] = {
      isCorrect,
      userValue: trimmedVal || undefined,
      expectedValue: accepted[0],
    };
  }

  let intermediatePoints = 0;
  for (const check of question.intermediateChecks || []) {
    const rawVal = answer?.intermediate?.[check.id] ?? '';
    const trimmedVal = typeof rawVal === 'string' ? rawVal.trim() : '';
    const accepted = Array.isArray(check.acceptedAnswers) ? check.acceptedAnswers : [];
    const isCorrect =
      trimmedVal.length > 0 && accepted.some((acc) => areMathExpressionsEquivalent(trimmedVal, acc));

    if (isCorrect) intermediatePoints += Math.max(0, check.points);

    subResults[check.id] = {
      isCorrect,
      userValue: trimmedVal || undefined,
      expectedValue: accepted[0],
    };
  }

  if (!answered) {
    return {
      questionId: question.id,
      type: question.type,
      earnedPoints: 0,
      maxPoints: question.maxPoints,
      status: 'unanswered',
      subResults,
    };
  }

  const rules = question.scoringRules;
  const totalResultFields = resultFields.length;
  const allResultsCorrect = totalResultFields > 0 && correctResultsCount === totalResultFields;

  let rawPoints = 0;
  if (rules?.allRequiredForFullPoints) {
    if (allResultsCorrect) {
      rawPoints = question.maxPoints;
    } else {
      const partialFromResults =
        rules.pointsPerResultField !== undefined
          ? correctResultsCount * rules.pointsPerResultField
          : 0;
      rawPoints = partialFromResults + intermediatePoints;
    }
  } else if (rules?.pointsPerResultField !== undefined) {
    rawPoints = correctResultsCount * rules.pointsPerResultField + intermediatePoints;
  } else {
    const resultShare =
      totalResultFields > 0 ? (correctResultsCount * question.maxPoints) / totalResultFields : 0;
    rawPoints = allResultsCorrect ? question.maxPoints : resultShare + intermediatePoints;
  }

  const earnedPoints = clampPoints(rawPoints, question.maxPoints);

  return {
    questionId: question.id,
    type: question.type,
    earnedPoints,
    maxPoints: question.maxPoints,
    status: deriveQuestionStatus(true, earnedPoints, question.maxPoints),
    subResults,
  };
}

function evaluateGeometryConstruction(question, answer, selfAssessment) {
  const subResults = {};
  let autoPoints = 0;

  const control = question.controlSubquestion;
  if (control) {
    const rawControl = typeof answer?.controlAnswer === 'string' ? answer.controlAnswer.trim() : '';
    let isControlCorrect = false;
    let expectedDisplay = '';

    if (control.inputType === 'single_choice') {
      expectedDisplay = (control.correctKey ?? '').trim().toUpperCase();
      isControlCorrect =
        rawControl.length > 0 &&
        expectedDisplay.length > 0 &&
        rawControl.toUpperCase() === expectedDisplay;
    } else {
      expectedDisplay = control.acceptedAnswers?.[0] ?? '';
      isControlCorrect =
        rawControl.length > 0 &&
        (control.acceptedAnswers?.some((acc) => areMathExpressionsEquivalent(rawControl, acc)) ??
          false);
    }

    if (isControlCorrect) autoPoints = Math.max(0, control.points);

    subResults['control'] = {
      isCorrect: isControlCorrect,
      userValue: rawControl || undefined,
      expectedValue: expectedDisplay || undefined,
    };
  }

  const rubric = Array.isArray(question.selfAssessmentRubric) ? question.selfAssessmentRubric : [];
  const hasRubric = rubric.length > 0;
  const rubricMaxPoints = rubric.reduce((sum, item) => sum + Math.max(0, item.points), 0);

  let selfAssessedPoints = 0;
  if (selfAssessment !== undefined && selfAssessment !== null && typeof selfAssessment === 'object') {
    let rawSelfPoints = 0;
    for (const item of rubric) {
      const achieved = Boolean(selfAssessment[item.id]);
      if (achieved) rawSelfPoints += Math.max(0, item.points);
      subResults[item.id] = {
        isCorrect: achieved,
        userValue: achieved ? 'Splněno' : 'Nesplněno',
        expectedValue: 'Splněno',
      };
    }
    selfAssessedPoints = clampPoints(rawSelfPoints, rubricMaxPoints);
  }

  const clampedAutoPoints = clampPoints(autoPoints, question.maxPoints);
  const earnedPoints = clampPoints(clampedAutoPoints + selfAssessedPoints, question.maxPoints);

  const isPendingSelfAssessment = hasRubric && (selfAssessment === undefined || selfAssessment === null);
  const answered = isQuestionAnswered(question, answer) || selfAssessment !== undefined;

  const status = isPendingSelfAssessment
    ? 'pending_self_assessment'
    : deriveQuestionStatus(answered, earnedPoints, question.maxPoints);

  return {
    questionId: question.id,
    type: question.type,
    earnedPoints,
    maxPoints: question.maxPoints,
    status,
    ...(Object.keys(subResults).length > 0 ? { subResults } : {}),
    requiresSelfAssessment: hasRubric,
    autoPoints: clampedAutoPoints,
    selfAssessedPoints,
    ...(isPendingSelfAssessment
      ? { feedback: 'Konstrukční úlohu ohodnoť podle vzorového řešení a kritérií sebehodnocení.' }
      : {}),
  };
}

export function evaluateCermatQuestion(question, answer, selfAssessment) {
  const typedAnswer = answer && answer.type === question.type ? answer : undefined;

  switch (question.type) {
    case 'single_choice':
      return evaluateSingleChoice(question, typedAnswer);
    case 'true_false_group':
      return evaluateTrueFalseGroup(question, typedAnswer);
    case 'matching':
      return evaluateMatching(question, typedAnswer);
    case 'ordering':
      return evaluateOrdering(question, typedAnswer);
    case 'short_text_input':
      return evaluateShortTextInput(question, typedAnswer);
    case 'open_math_step_by_step':
      return evaluateOpenMathStepByStep(question, typedAnswer);
    case 'geometry_construction':
      return evaluateGeometryConstruction(question, typedAnswer, selfAssessment);
    default:
      return {
        questionId: question.id,
        type: question.type,
        earnedPoints: 0,
        maxPoints: question.maxPoints || 0,
        status: 'unanswered',
      };
  }
}

export function evaluateCermatTest(test, answers = {}, selfAssessments = {}) {
  const questionResults = {};
  let rawTotalEarned = 0;
  let answeredCount = 0;
  let hasPendingSelfAssessment = false;

  const questions = Array.isArray(test?.questions) ? test.questions : [];
  for (const question of questions) {
    const userAnswer = answers?.[question.id];
    const selfAssess = selfAssessments?.[question.id];
    if (isQuestionAnswered(question, userAnswer)) {
      answeredCount++;
    }
    const result = evaluateCermatQuestion(question, userAnswer, selfAssess);
    questionResults[question.id] = result;
    rawTotalEarned += result.earnedPoints;
    if (result.status === 'pending_self_assessment') {
      hasPendingSelfAssessment = true;
    }
  }

  const computedMax = questions.reduce((sum, q) => sum + Math.max(0, Number(q.maxPoints) || 0), 0);
  const maxPoints = Number(test?.maxPoints) > 0 ? Number(test.maxPoints) : computedMax;
  const totalEarnedPoints = clampPoints(rawTotalEarned, maxPoints);
  const percentage = maxPoints > 0 ? Math.round((totalEarnedPoints / maxPoints) * 100) : 0;

  return {
    testId: test.id,
    totalEarnedPoints,
    maxPoints,
    percentage,
    questionResults,
    answeredCount,
    totalQuestions: questions.length,
    hasPendingSelfAssessment,
  };
}

/**
 * Strips all answer keys, solutions, hints, and solution diagrams from a test
 * before sending it to a non-teacher student when `test.hideResultsForStudents === true`.
 */
export function stripAnswersForHiddenResultsTest(test) {
  if (!test || typeof test !== 'object') return test;
  const questions = Array.isArray(test.questions) ? test.questions : [];
  const sanitizedQuestions = questions.map((q) => {
    const base = {
      ...q,
      hint: undefined,
      solutionSteps: [],
      solutionSummary: undefined,
    };

    switch (q.type) {
      case 'single_choice':
        return { ...base, correctKey: '' };
      case 'true_false_group':
        return {
          ...base,
          statements: (q.statements || []).map((st) => ({
            id: st.id,
            subNumber: st.subNumber,
            text: st.text,
            correct: false,
          })),
        };
      case 'matching':
        return {
          ...base,
          items: (q.items || []).map((it) => ({
            id: it.id,
            subNumber: it.subNumber,
            prompt: it.prompt,
            correctChoiceKey: '',
          })),
        };
      case 'ordering':
        return { ...base, correctOrder: [] };
      case 'short_text_input':
        return {
          ...base,
          fields: (q.fields || []).map((f) => ({
            ...f,
            acceptedAnswers: [],
          })),
        };
      case 'open_math_step_by_step':
        return {
          ...base,
          resultFields: (q.resultFields || []).map((rf) => ({
            ...rf,
            acceptedAnswers: [],
          })),
          intermediateChecks: (q.intermediateChecks || []).map((ic) => ({
            ...ic,
            acceptedAnswers: [],
          })),
        };
      case 'geometry_construction':
        return {
          ...base,
          solutionDiagramSvg: undefined,
          controlSubquestion: q.controlSubquestion
            ? {
                ...q.controlSubquestion,
                correctKey: undefined,
                acceptedAnswers: [],
              }
            : undefined,
        };
      default:
        return base;
    }
  });

  return {
    ...test,
    questions: sanitizedQuestions,
  };
}

/**
 * Strips score, percentage, questionResults, and teacher notes from an attempt
 * before returning it to a student when the test hides results.
 */
export function stripHiddenAttemptForStudent(attempt) {
  if (!attempt || typeof attempt !== 'object') return attempt;
  return {
    id: attempt.id,
    uid: attempt.uid,
    testId: attempt.testId,
    subject: attempt.subject,
    mode: attempt.mode,
    status: attempt.status,
    answers: attempt.answers || {},
    flaggedQuestionIds: attempt.flaggedQuestionIds || [],
    selfAssessments: {},
    checkedQuestionIds: [],
    remainingSeconds: attempt.remainingSeconds ?? 0,
    elapsedSeconds: attempt.elapsedSeconds ?? 0,
    score: 0,
    maxScore: attempt.maxScore ?? 50,
    percentage: 0,
    resultsHidden: true,
    startedAt: attempt.startedAt,
    updatedAt: attempt.updatedAt,
    submittedAt: attempt.submittedAt,
    createdAt: attempt.createdAt,
  };
}
