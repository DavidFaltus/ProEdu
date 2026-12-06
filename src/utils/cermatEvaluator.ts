import type {
  CermatGeometryConstructionAnswer,
  CermatGeometryConstructionQuestion,
  CermatMatchingAnswer,
  CermatMatchingQuestion,
  CermatOpenMathStepByStepAnswer,
  CermatOpenMathStepByStepQuestion,
  CermatOrderingAnswer,
  CermatOrderingQuestion,
  CermatQuestion,
  CermatQuestionEvaluation,
  CermatQuestionStatus,
  CermatSelfAssessment,
  CermatShortTextField,
  CermatShortTextInputAnswer,
  CermatShortTextInputQuestion,
  CermatSingleChoiceAnswer,
  CermatSingleChoiceQuestion,
  CermatSubResult,
  CermatTest,
  CermatTestEvaluation,
  CermatTrueFalseGroupAnswer,
  CermatTrueFalseGroupQuestion,
  CermatUserAnswer,
} from '../types/cermat';
import {
  evaluateStudentAnswer,
  normalizeCaseSensitiveTextAnswer,
  normalizeMathAnswer,
  parseFraction,
} from './mathEvaluator';

// ---------------------------------------------------------------------------
// Safety & DoS bounds for algebraic expression parsing / evaluation
// ---------------------------------------------------------------------------

const MAX_RAW_INPUT_LENGTH = 512;
const MAX_EXPR_LENGTH = 256;
const MAX_TOKENS = 128;
const MAX_AST_DEPTH = 24;
const MAX_VARIABLES = 4;
const MAX_EXPONENT_ABS = 20;
const RELATIVE_TOLERANCE = 1e-8;
const MIN_FINITE_SAMPLES = 4;

const SUPERSCRIPT_MAP: Record<string, string> = {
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

/**
 * Deterministic multi-variable sample points (6 all-positive rows + 4 mixed-sign rows)
 * chosen with non-integer, mutually uncorrelated values so algebraic equivalence holds
 * across domains (including sqrt) without using eval/Function.
 */
const SAMPLE_POINTS: ReadonlyArray<ReadonlyArray<number>> = [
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

// ---------------------------------------------------------------------------
// Internal helpers: text & math normalization
// ---------------------------------------------------------------------------

function roundPoints(value: number): number {
  return Math.round(value * 100) / 100;
}

function clampPoints(value: number, maxPoints: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(maxPoints, roundPoints(value)));
}

function deriveStatus(
  answered: boolean,
  earnedPoints: number,
  maxPoints: number
): CermatQuestionStatus {
  if (!answered) return 'unanswered';
  if (maxPoints > 0 && earnedPoints >= maxPoints) return 'correct';
  if (earnedPoints > 0) return 'partial';
  return 'incorrect';
}

function exceedsMaxParenDepth(expr: string, maxDepth: number): boolean {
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

function stripBalancedOuterParens(expr: string): string {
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

function replaceLatexCommandBraces(
  input: string,
  pattern: RegExp,
  replacer: (...args: string[]) => string
): string {
  let current = input;
  for (let pass = 0; pass < 8; pass++) {
    const next = current.replace(pattern, replacer);
    if (next === current) break;
    current = next;
  }
  return current;
}

/**
 * Normalizes a CERMAT mathematical expression into a canonical ASCII math representation:
 * - strips wrapping `$` / `$$` and whitespace
 * - converts decimal commas (`0,5`, `3{,}14`) to dots (`0.5`, `3.14`)
 * - normalizes Unicode operators (`−`, `–`, `·`, `×`, `÷`), superscripts (`²`, `³`), `√`, and `π`/`\pi`
 * - expands LaTeX `\frac`, `\dfrac`, `\tfrac`, `\sqrt`, `\cdot`, `\times`, `\left`/`\right`
 */
export function normalizeCermatMathExpression(raw: string): string {
  if (typeof raw !== 'string') return '';
  if (raw.length > MAX_RAW_INPUT_LENGTH) return '';

  let s = raw.trim();
  if (!s) return '';

  // Strip wrapping $$...$$ or $...$
  s = s.replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '').trim();

  // Convert Unicode superscript runs (e.g. n² -> n^2, 10⁻² -> 10^(-2))
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (run) => {
    const mapped = Array.from(run)
      .map((ch) => SUPERSCRIPT_MAP[ch] ?? '')
      .join('');
    if (!mapped) return '';
    return mapped.length === 1 ? `^${mapped}` : `^(${mapped})`;
  });

  // Normalize Unicode signs & symbols
  s = s
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/[\u00B7\u22C5\u00D7]/g, '*')
    .replace(/\u00F7/g, '/')
    .replace(/[πΠ]/g, 'pi');

  // Normalize LaTeX spacing and delimiters
  s = s
    .replace(/\\left\b|\\right\b/g, '')
    .replace(/\\(?:quad|qquad|,|;|!| )/g, '')
    .replace(/\{,\}/g, '.')
    .replace(/\\(?:cdot|times)\b/g, '*')
    .replace(/\\div\b/g, '/')
    .replace(/\\pi\b/g, 'pi');

  // Convert LaTeX \frac / \dfrac / \tfrac (bounded passes for nested fractions)
  s = replaceLatexCommandBraces(
    s,
    /\\[dt]?frac\{([^{}]+)\}\{([^{}]+)\}/g,
    (_, num, den) => `((${num})/(${den}))`
  );

  // Convert LaTeX \sqrt{...}
  s = replaceLatexCommandBraces(
    s,
    /\\sqrt\{([^{}]+)\}/g,
    (_, inner) => `sqrt(${inner})`
  );

  // Convert exponent braces ^{...}
  s = replaceLatexCommandBraces(
    s,
    /\^\{([^{}]+)\}/g,
    (_, exp) => (exp.length === 1 ? `^${exp}` : `^(${exp})`)
  );

  // Convert Unicode radical √
  s = s.replace(/√\s*\(/g, 'sqrt(');
  s = s.replace(/√\s*(pi|\d+(?:[.,]\d+)?|[a-zA-Z])/gi, 'sqrt($1)');

  // Replace square brackets with parentheses
  s = s.replace(/\[/g, '(').replace(/\]/g, ')');

  // Lowercase, remove whitespace, decimal comma -> dot
  s = s.toLowerCase().replace(/\s+/g, '').replace(/,/g, '.');

  if (!s || s.length > MAX_EXPR_LENGTH || exceedsMaxParenDepth(s, MAX_AST_DEPTH)) return '';

  return stripBalancedOuterParens(s);
}

// ---------------------------------------------------------------------------
// Safe recursive-descent math AST parser & evaluator (ZERO eval/Function)
// ---------------------------------------------------------------------------

type MathToken =
  | { type: 'num'; value: number }
  | { type: 'const'; value: number }
  | { type: 'var'; name: string }
  | { type: 'func'; name: 'sqrt' }
  | { type: 'op'; op: '+' | '-' | '*' | '/' | '^' }
  | { type: 'lparen' }
  | { type: 'rparen' };

type MathAstNode =
  | { kind: 'num'; value: number }
  | { kind: 'var'; name: string }
  | { kind: 'unary'; op: '+' | '-'; arg: MathAstNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '^'; left: MathAstNode; right: MathAstNode }
  | { kind: 'call'; name: 'sqrt'; arg: MathAstNode };

function tokenizeMathExpr(expr: string): MathToken[] | null {
  if (!expr || expr.length > MAX_EXPR_LENGTH) return null;

  const tokens: MathToken[] = [];
  let i = 0;

  while (i < expr.length) {
    if (tokens.length >= MAX_TOKENS) return null;
    const ch = expr[i];

    // Number literal
    if ((ch >= '0' && ch <= '9') || (ch === '.' && i + 1 < expr.length && expr[i + 1] >= '0' && expr[i + 1] <= '9')) {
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

    // Functions & constants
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

    // Single-letter variable (enables implicit multiplication like 2ab or 16n^2)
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

    // Unknown character (e.g. unit symbol or text)
    return null;
  }

  return tokens.length > 0 ? tokens : null;
}

function canStartImplicitFactor(token: MathToken | undefined): boolean {
  if (!token) return false;
  return (
    token.type === 'var' ||
    token.type === 'const' ||
    token.type === 'func' ||
    token.type === 'lparen' ||
    token.type === 'num'
  );
}

function parseMathAst(expr: string): { ast: MathAstNode; variables: Set<string> } | null {
  const tokens = tokenizeMathExpr(expr);
  if (!tokens) return null;

  let pos = 0;
  const variables = new Set<string>();

  const peek = (): MathToken | undefined => tokens[pos];
  const consume = (): MathToken => tokens[pos++];

  const parseAdd = (depth: number): MathAstNode | null => {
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

  const parseMul = (depth: number): MathAstNode | null => {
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

  const parseUnary = (depth: number): MathAstNode | null => {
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

  const parsePow = (depth: number): MathAstNode | null => {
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

  const parsePrimary = (depth: number): MathAstNode | null => {
    if (depth > MAX_AST_DEPTH) return null;
    const tok = peek();
    if (!tok) return null;

    if (tok.type === 'num') {
      consume();
      return { kind: 'num', value: tok.value };
    }

    if (tok.type === 'const') {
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

function evalMathAst(node: MathAstNode, env: Record<string, number>, depth = 0): number {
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
}

function splitLeadingAssignment(expr: string): { lhs: string | null; rhs: string } {
  const match = expr.match(/^([a-z])=([^=]+)$/);
  if (!match) return { lhs: null, rhs: expr };
  return { lhs: match[1], rhs: stripBalancedOuterParens(match[2]) };
}

function numbersNearlyEqual(a: number, b: number): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= RELATIVE_TOLERANCE * scale;
}

function isParsedMathAstWellDefined(parsed: { ast: MathAstNode; variables: Set<string> }): boolean {
  const vars = Array.from(parsed.variables).sort();
  if (vars.length > MAX_VARIABLES) return false;
  if (vars.length === 0) {
    return Number.isFinite(evalMathAst(parsed.ast, {}));
  }
  let finiteCount = 0;
  for (const row of SAMPLE_POINTS) {
    const env: Record<string, number> = {};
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

/**
 * Checks whether a student's math input is mathematically equivalent to an accepted answer.
 *
 * Composes `mathEvaluator.ts` (`normalizeMathAnswer`, `parseFraction`, `evaluateStudentAnswer`)
 * and adds safe, deterministic multi-point algebraic equivalence checking with zero `eval`/`Function`.
 */
export function areMathExpressionsEquivalent(userInput: string, accepted: string): boolean {
  if (typeof userInput !== 'string' || typeof accepted !== 'string') return false;
  if (!userInput.trim() || !accepted.trim()) return false;
  if (userInput.length > MAX_RAW_INPUT_LENGTH || accepted.length > MAX_RAW_INPUT_LENGTH) {
    return false;
  }

  const normUser = normalizeCermatMathExpression(userInput);
  const normAccepted = normalizeCermatMathExpression(accepted);
  if (!normUser || !normAccepted) return false;

  // 1. Safely handle optional leading variable assignment (e.g. "x = 5" vs "5")
  const userAssign = splitLeadingAssignment(normUser);
  const accAssign = splitLeadingAssignment(normAccepted);
  if (userAssign.lhs && accAssign.lhs && userAssign.lhs !== accAssign.lhs) {
    return false;
  }

  const cleanUser = userAssign.rhs;
  const cleanAccepted = accAssign.rhs;
  if (!cleanUser || !cleanAccepted) return false;

  // 2. Direct normalized equality (rejecting undefined math expressions like 1/0 or 2^1024)
  if (cleanUser === cleanAccepted) {
    const parsed = parseMathAst(cleanUser);
    return parsed ? isParsedMathAstWellDefined(parsed) : true;
  }

  // 3. Compose DoS-hardened helpers from mathEvaluator.ts for numbers & fractions
  if (!cleanUser.includes('=') && !cleanAccepted.includes('=') && !cleanAccepted.includes(';') && !cleanAccepted.includes('|')) {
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

  // 4. Safe AST-based numeric & algebraic equivalence sampling
  const parsedUser = parseMathAst(cleanUser);
  const parsedAccepted = parseMathAst(cleanAccepted);
  if (!parsedUser || !parsedAccepted) return false;

  const varUnion = Array.from(new Set([...parsedUser.variables, ...parsedAccepted.variables])).sort();
  if (varUnion.length > MAX_VARIABLES) return false;

  if (varUnion.length === 0) {
    const uVal = evalMathAst(parsedUser.ast, {});
    const aVal = evalMathAst(parsedAccepted.ast, {});
    return numbersNearlyEqual(uVal, aVal);
  }

  let matchedFiniteSamples = 0;
  for (const row of SAMPLE_POINTS) {
    const env: Record<string, number> = {};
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

// ---------------------------------------------------------------------------
// Text matching helper
// ---------------------------------------------------------------------------

function normalizeTextValue(raw: string, caseSensitive: boolean): string {
  const normalized = normalizeCaseSensitiveTextAnswer(raw);
  return caseSensitive ? normalized : normalized.toLocaleLowerCase('cs-CZ');
}

function matchesShortTextField(rawValue: string, field: CermatShortTextField): boolean {
  if (typeof rawValue !== 'string' || !rawValue.trim()) return false;
  if (field.evaluationMode === 'math') {
    return field.acceptedAnswers.some((accepted) => areMathExpressionsEquivalent(rawValue, accepted));
  }
  const caseSensitive = Boolean(field.caseSensitive);
  const userNorm = normalizeTextValue(rawValue, caseSensitive);
  if (!userNorm) return false;
  return field.acceptedAnswers.some((accepted) => normalizeTextValue(accepted, caseSensitive) === userNorm);
}

// ---------------------------------------------------------------------------
// Public API: isQuestionAnswered
// ---------------------------------------------------------------------------

export function isQuestionAnswered(question: CermatQuestion, answer?: CermatUserAnswer): boolean {
  if (!answer || answer.type !== question.type) return false;

  switch (question.type) {
    case 'single_choice': {
      const a = answer as CermatSingleChoiceAnswer;
      return typeof a.selectedKey === 'string' && a.selectedKey.trim().length > 0;
    }
    case 'true_false_group': {
      const a = answer as CermatTrueFalseGroupAnswer;
      return question.statements.some((stmt) => typeof a.values?.[stmt.id] === 'boolean');
    }
    case 'matching': {
      const a = answer as CermatMatchingAnswer;
      return question.items.some(
        (item) => typeof a.matches?.[item.id] === 'string' && a.matches[item.id]!.trim().length > 0
      );
    }
    case 'ordering': {
      const a = answer as CermatOrderingAnswer;
      return Array.isArray(a.order) && a.order.length > 0;
    }
    case 'short_text_input': {
      const a = answer as CermatShortTextInputAnswer;
      return question.fields.some(
        (field) => typeof a.values?.[field.id] === 'string' && a.values[field.id].trim().length > 0
      );
    }
    case 'open_math_step_by_step': {
      const a = answer as CermatOpenMathStepByStepAnswer;
      const hasResult = question.resultFields.some(
        (field) => typeof a.results?.[field.id] === 'string' && a.results[field.id].trim().length > 0
      );
      if (hasResult) return true;
      return (
        question.intermediateChecks?.some(
          (check) =>
            typeof a.intermediate?.[check.id] === 'string' && a.intermediate[check.id].trim().length > 0
        ) ?? false
      );
    }
    case 'geometry_construction': {
      const a = answer as CermatGeometryConstructionAnswer;
      return (
        Boolean(a.completedOnPaper) ||
        (typeof a.controlAnswer === 'string' && a.controlAnswer.trim().length > 0)
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Per-type evaluators
// ---------------------------------------------------------------------------

function evaluateSingleChoice(
  question: CermatSingleChoiceQuestion,
  answer?: CermatSingleChoiceAnswer
): CermatQuestionEvaluation {
  const selected = typeof answer?.selectedKey === 'string' ? answer.selectedKey.trim().toUpperCase() : '';
  const expected = question.correctKey.trim().toUpperCase();
  const answered = selected.length > 0;
  const isCorrect = answered && selected === expected;
  const earnedPoints = isCorrect ? question.maxPoints : 0;

  return {
    questionId: question.id,
    type: question.type,
    earnedPoints,
    maxPoints: question.maxPoints,
    status: deriveStatus(answered, earnedPoints, question.maxPoints),
    subResults: {
      [question.id]: {
        isCorrect,
        userValue: selected || undefined,
        expectedValue: expected,
      },
    },
  };
}

function evaluateTrueFalseGroup(
  question: CermatTrueFalseGroupQuestion,
  answer?: CermatTrueFalseGroupAnswer
): CermatQuestionEvaluation {
  const answered = isQuestionAnswered(question, answer);
  const subResults: Record<string, CermatSubResult> = {};
  let correctCount = 0;

  for (const stmt of question.statements) {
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

  const rawPoints = answered ? (question.scoringRules.pointsByCorrectCount[correctCount] ?? 0) : 0;
  const earnedPoints = clampPoints(rawPoints, question.maxPoints);

  return {
    questionId: question.id,
    type: question.type,
    earnedPoints,
    maxPoints: question.maxPoints,
    status: deriveStatus(answered, earnedPoints, question.maxPoints),
    subResults,
  };
}

function evaluateMatching(
  question: CermatMatchingQuestion,
  answer?: CermatMatchingAnswer
): CermatQuestionEvaluation {
  const answered = isQuestionAnswered(question, answer);
  const pointsPerCorrect = question.pointsPerCorrect ?? 1;
  const subResults: Record<string, CermatSubResult> = {};

  const choiceCounts = new Map<string, number>();
  if (answered) {
    for (const item of question.items) {
      const rawChoice = answer?.matches?.[item.id];
      if (typeof rawChoice === 'string' && rawChoice.trim()) {
        const key = rawChoice.trim().toUpperCase();
        choiceCounts.set(key, (choiceCounts.get(key) ?? 0) + 1);
      }
    }
  }

  let correctCount = 0;
  let hasDuplicateViolation = false;

  for (const item of question.items) {
    const rawChoice = answer?.matches?.[item.id];
    const normalizedChoice = typeof rawChoice === 'string' ? rawChoice.trim().toUpperCase() : '';
    const expectedChoice = item.correctChoiceKey.trim().toUpperCase();

    const isDuplicate =
      !question.allowDuplicateChoices &&
      normalizedChoice.length > 0 &&
      (choiceCounts.get(normalizedChoice) ?? 0) > 1;

    if (isDuplicate) {
      hasDuplicateViolation = true;
    }

    const isCorrect = !isDuplicate && normalizedChoice.length > 0 && normalizedChoice === expectedChoice;
    if (isCorrect) correctCount++;

    subResults[item.id] = {
      isCorrect,
      userValue: normalizedChoice || undefined,
      expectedValue: expectedChoice,
    };
  }

  const earnedPoints = answered ? clampPoints(correctCount * pointsPerCorrect, question.maxPoints) : 0;

  return {
    questionId: question.id,
    type: question.type,
    earnedPoints,
    maxPoints: question.maxPoints,
    status: deriveStatus(answered, earnedPoints, question.maxPoints),
    subResults,
    feedback: hasDuplicateViolation
      ? 'Každou možnost lze v této úloze přiřadit nejvýše jednou.'
      : undefined,
  };
}

function evaluateOrdering(
  question: CermatOrderingQuestion,
  answer?: CermatOrderingAnswer
): CermatQuestionEvaluation {
  const userOrder = Array.isArray(answer?.order)
    ? answer.order.map((k) => String(k).trim().toUpperCase()).filter(Boolean)
    : [];
  const correctOrder = question.correctOrder.map((k) => k.trim().toUpperCase());
  const answered = userOrder.length > 0;

  const subResults: Record<string, CermatSubResult> = {};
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
      status: deriveStatus(true, earnedPoints, question.maxPoints),
      subResults,
    };
  }

  // Partial scoring by unique consecutive adjacent pairs
  const expectedPairs = new Set<string>();
  for (let i = 0; i < correctOrder.length - 1; i++) {
    expectedPairs.add(`${correctOrder[i]}->${correctOrder[i + 1]}`);
  }

  // Reject duplicate keys from farming adjacent pairs
  const keyCounts = new Map<string, number>();
  for (const key of userOrder) {
    keyCounts.set(key, (keyCounts.get(key) ?? 0) + 1);
  }

  const matchedPairs = new Set<string>();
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

  const partialPoints = question.scoringRules?.adjacentPairPoints?.[matchedPairs.size] ?? 0;
  const earnedPoints = clampPoints(partialPoints, question.maxPoints);

  return {
    questionId: question.id,
    type: question.type,
    earnedPoints,
    maxPoints: question.maxPoints,
    status: deriveStatus(true, earnedPoints, question.maxPoints),
    subResults,
    feedback:
      earnedPoints > 0
        ? `Správně zařazené sousední dvojice: ${matchedPairs.size}.`
        : undefined,
  };
}

/**
 * Maximum bipartite matching (Kuhn's algorithm) between non-empty user inputs
 * and expected unordered fields. Ensures optimal scoring when multiple fields
 * have overlapping accepted answer sets while never double-counting duplicates.
 */
function findMaxUnorderedMatches(
  userEntries: { fieldId: string; rawValue: string }[],
  expectedFields: CermatShortTextField[]
): Map<number, number> {
  // Maps expectedFieldIndex -> userEntryIndex
  const matchExpectedToUser = new Map<number, number>();

  const tryAugment = (userIdx: number, visitedExpected: Set<number>): boolean => {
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
    tryAugment(userIdx, new Set<number>());
  }

  return matchExpectedToUser;
}

function evaluateShortTextInput(
  question: CermatShortTextInputQuestion,
  answer?: CermatShortTextInputAnswer
): CermatQuestionEvaluation {
  const answered = isQuestionAnswered(question, answer);
  const subResults: Record<string, CermatSubResult> = {};
  const rules = question.scoringRules;

  if (!answered) {
    for (const field of question.fields) {
      subResults[field.id] = {
        isCorrect: false,
        userValue: undefined,
        expectedValue: field.acceptedAnswers[0],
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
    const nonEmptyEntries: { fieldId: string; rawValue: string }[] = [];
    for (const field of question.fields) {
      const rawVal = answer?.values?.[field.id] ?? '';
      if (rawVal.trim().length > 0) {
        nonEmptyEntries.push({ fieldId: field.id, rawValue: rawVal });
      }
    }

    const matchExpectedToUser = findMaxUnorderedMatches(nonEmptyEntries, question.fields);
    const matchedUserToExpected = new Map<number, number>();
    for (const [expIdx, userIdx] of matchExpectedToUser.entries()) {
      matchedUserToExpected.set(userIdx, expIdx);
    }

    const matchedFieldIds = new Map<string, number>();
    for (const [userIdx, expIdx] of matchedUserToExpected.entries()) {
      matchedFieldIds.set(nonEmptyEntries[userIdx].fieldId, expIdx);
    }

    const unmatchedExpectedIndices: number[] = [];
    for (let i = 0; i < question.fields.length; i++) {
      if (!matchExpectedToUser.has(i)) {
        unmatchedExpectedIndices.push(i);
      }
    }

    correctCount = matchExpectedToUser.size;
    wrongFilledCount = nonEmptyEntries.length - correctCount;
    missingCount = question.fields.length - correctCount;

    let unmatchedCursor = 0;
    for (const field of question.fields) {
      const rawVal = answer?.values?.[field.id] ?? '';
      const trimmedVal = rawVal.trim();
      const matchedExpIdx = matchedFieldIds.get(field.id);

      if (matchedExpIdx !== undefined) {
        subResults[field.id] = {
          isCorrect: true,
          userValue: trimmedVal,
          expectedValue: question.fields[matchedExpIdx].acceptedAnswers[0],
        };
      } else {
        const fallbackExpIdx = unmatchedExpectedIndices[unmatchedCursor++];
        const expectedField =
          fallbackExpIdx !== undefined ? question.fields[fallbackExpIdx] : field;
        subResults[field.id] = {
          isCorrect: false,
          userValue: trimmedVal || undefined,
          expectedValue: expectedField.acceptedAnswers[0],
        };
      }
    }
  } else {
    for (const field of question.fields) {
      const rawVal = answer?.values?.[field.id] ?? '';
      const trimmedVal = rawVal.trim();
      const isCorrect = matchesShortTextField(rawVal, field);

      if (isCorrect) {
        correctCount++;
      } else if (trimmedVal.length > 0) {
        wrongFilledCount++;
      } else {
        missingCount++;
      }

      subResults[field.id] = {
        isCorrect,
        userValue: trimmedVal || undefined,
        expectedValue: field.acceptedAnswers[0],
      };
    }
  }

  let rawPoints: number;
  if (rules?.pointsByCorrectCount) {
    rawPoints = rules.pointsByCorrectCount[correctCount] ?? 0;
  } else {
    const defaultPerField =
      question.fields.length > 0 ? question.maxPoints / question.fields.length : 0;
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
    status: deriveStatus(true, earnedPoints, question.maxPoints),
    subResults,
  };
}

function evaluateOpenMathStepByStep(
  question: CermatOpenMathStepByStepQuestion,
  answer?: CermatOpenMathStepByStepAnswer
): CermatQuestionEvaluation {
  const answered = isQuestionAnswered(question, answer);
  const subResults: Record<string, CermatSubResult> = {};

  let correctResultsCount = 0;
  for (const field of question.resultFields) {
    const rawVal = answer?.results?.[field.id] ?? '';
    const trimmedVal = rawVal.trim();
    const mode = field.evaluationMode ?? 'math';
    const isCorrect =
      trimmedVal.length > 0 &&
      (mode === 'math'
        ? field.acceptedAnswers.some((acc) => areMathExpressionsEquivalent(trimmedVal, acc))
        : field.acceptedAnswers.some(
            (acc) => normalizeTextValue(trimmedVal, false) === normalizeTextValue(acc, false)
          ));

    if (isCorrect) correctResultsCount++;

    subResults[field.id] = {
      isCorrect,
      userValue: trimmedVal || undefined,
      expectedValue: field.acceptedAnswers[0],
    };
  }

  let intermediatePoints = 0;
  for (const check of question.intermediateChecks ?? []) {
    const rawVal = answer?.intermediate?.[check.id] ?? '';
    const trimmedVal = rawVal.trim();
    const isCorrect =
      trimmedVal.length > 0 &&
      check.acceptedAnswers.some((acc) => areMathExpressionsEquivalent(trimmedVal, acc));

    if (isCorrect) {
      intermediatePoints += Math.max(0, check.points);
    }

    subResults[check.id] = {
      isCorrect,
      userValue: trimmedVal || undefined,
      expectedValue: check.acceptedAnswers[0],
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
  const totalResultFields = question.resultFields.length;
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
    status: deriveStatus(true, earnedPoints, question.maxPoints),
    subResults,
  };
}

function evaluateGeometryConstruction(
  question: CermatGeometryConstructionQuestion,
  answer?: CermatGeometryConstructionAnswer,
  selfAssessment?: CermatSelfAssessment
): CermatQuestionEvaluation {
  const subResults: Record<string, CermatSubResult> = {};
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

    if (isControlCorrect) {
      autoPoints = Math.max(0, control.points);
    }

    subResults['control'] = {
      isCorrect: isControlCorrect,
      userValue: rawControl || undefined,
      expectedValue: expectedDisplay || undefined,
    };
  }

  const hasRubric = question.selfAssessmentRubric.length > 0;
  const rubricMaxPoints = question.selfAssessmentRubric.reduce(
    (sum, item) => sum + Math.max(0, item.points),
    0
  );

  let selfAssessedPoints = 0;
  if (selfAssessment !== undefined) {
    let rawSelfPoints = 0;
    for (const item of question.selfAssessmentRubric) {
      const achieved = Boolean(selfAssessment[item.id]);
      if (achieved) {
        rawSelfPoints += Math.max(0, item.points);
      }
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

  const isPendingSelfAssessment = hasRubric && selfAssessment === undefined;
  const answered = isQuestionAnswered(question, answer) || selfAssessment !== undefined;

  let status: CermatQuestionStatus;
  if (isPendingSelfAssessment) {
    status = 'pending_self_assessment';
  } else {
    status = deriveStatus(answered, earnedPoints, question.maxPoints);
  }

  return {
    questionId: question.id,
    type: question.type,
    earnedPoints,
    maxPoints: question.maxPoints,
    status,
    subResults: Object.keys(subResults).length > 0 ? subResults : undefined,
    requiresSelfAssessment: hasRubric,
    autoPoints: clampedAutoPoints,
    selfAssessedPoints,
    feedback: isPendingSelfAssessment
      ? 'Konstrukční úlohu ohodnoť podle vzorového řešení a kritérií sebehodnocení.'
      : undefined,
  };
}

// ---------------------------------------------------------------------------
// Public API: evaluateCermatQuestion & evaluateCermatTest
// ---------------------------------------------------------------------------

export function evaluateCermatQuestion(
  question: CermatQuestion,
  answer?: CermatUserAnswer,
  selfAssessment?: CermatSelfAssessment
): CermatQuestionEvaluation {
  const typedAnswer = answer && answer.type === question.type ? answer : undefined;

  switch (question.type) {
    case 'single_choice':
      return evaluateSingleChoice(question, typedAnswer as CermatSingleChoiceAnswer | undefined);
    case 'true_false_group':
      return evaluateTrueFalseGroup(question, typedAnswer as CermatTrueFalseGroupAnswer | undefined);
    case 'matching':
      return evaluateMatching(question, typedAnswer as CermatMatchingAnswer | undefined);
    case 'ordering':
      return evaluateOrdering(question, typedAnswer as CermatOrderingAnswer | undefined);
    case 'short_text_input':
      return evaluateShortTextInput(question, typedAnswer as CermatShortTextInputAnswer | undefined);
    case 'open_math_step_by_step':
      return evaluateOpenMathStepByStep(
        question,
        typedAnswer as CermatOpenMathStepByStepAnswer | undefined
      );
    case 'geometry_construction':
      return evaluateGeometryConstruction(
        question,
        typedAnswer as CermatGeometryConstructionAnswer | undefined,
        selfAssessment
      );
  }
}

export function evaluateCermatTest(
  test: CermatTest,
  answers: Record<string, CermatUserAnswer>,
  selfAssessments?: Record<string, CermatSelfAssessment>
): CermatTestEvaluation {
  const questionResults: Record<string, CermatQuestionEvaluation> = {};
  let rawTotalEarned = 0;
  let answeredCount = 0;
  let hasPendingSelfAssessment = false;

  for (const question of test.questions) {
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

  const computedMax = test.questions.reduce((sum, q) => sum + Math.max(0, q.maxPoints), 0);
  const maxPoints = test.maxPoints > 0 ? test.maxPoints : computedMax;
  const totalEarnedPoints = clampPoints(rawTotalEarned, maxPoints);
  const percentage = maxPoints > 0 ? Math.round((totalEarnedPoints / maxPoints) * 100) : 0;

  return {
    testId: test.id,
    totalEarnedPoints,
    maxPoints,
    percentage,
    questionResults,
    answeredCount,
    totalQuestions: test.questions.length,
    hasPendingSelfAssessment,
  };
}
