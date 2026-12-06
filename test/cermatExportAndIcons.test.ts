import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCermatTestPrintableHtml,
  buildGeometryPrintableHtml,
  renderMathAndHtmlForPrint,
} from '../src/utils/cermatPrintExport';
import {
  CERMAT_TEST_CJ_2026_1,
  CERMAT_TEST_MA_2025_1,
  CERMAT_TEST_MA_2026_1,
} from '../src/data/cermatTests';
import type { CermatGeometryConstructionQuestion, CermatUserAttempt } from '../src/types/cermat';

/**
 * Strips `<style>...</style>` and `<script>...</script>` blocks, then returns visible text
 * content from HTML so we can assert no raw `$...$` or `$$...$$` math delimiters leak into output.
 */
function extractVisibleTextWithoutStyles(html: string): string {
  return html
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ');
}

function assertNoRawMathDelimiters(html: string, contextLabel: string): void {
  const visible = extractVisibleTextWithoutStyles(html);
  assert.equal(
    /\$\$[\s\S]+?\$\$/.test(visible),
    false,
    `${contextLabel}: found raw display $$...$$ delimiter in exported HTML`
  );
  assert.equal(
    /\$[^$]+\$/.test(visible),
    false,
    `${contextLabel}: found raw inline $...$ delimiter in exported HTML`
  );
  assert.equal(
    /\\\([\s\S]+?\\\)/.test(visible),
    false,
    `${contextLabel}: found raw inline \\(...\\) delimiter in exported HTML`
  );
  assert.equal(
    /\\\[[\s\S]+?\\\]/.test(visible),
    false,
    `${contextLabel}: found raw display \\[...\\] delimiter in exported HTML`
  );
  assert.equal(
    visible.includes('$'),
    false,
    `${contextLabel}: unexpected raw '$' character remained in exported HTML`
  );
}

function collectFilesRecursively(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursively(fullPath));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

test('renderMathAndHtmlForPrint renders inline, display, and LaTeX delimiters with KaTeX and zero raw $ left', () => {
  const inlineGeo = renderMathAndHtmlForPrint('Úsečka má délku $|AB| = 6\\text{ cm}$.');
  assert.ok(inlineGeo.includes('class="katex"'), 'inline math should contain .katex markup');
  assert.ok(inlineGeo.includes('cm'), 'rendered math should contain cm');
  assertNoRawMathDelimiters(inlineGeo, 'inlineGeo');

  const displayEq = renderMathAndHtmlForPrint('Vyřešte rovnici: $$\\frac{x+1}{2} = 5$$');
  assert.ok(displayEq.includes('class="katex"'), 'display $$...$$ should render KaTeX');
  assert.ok(displayEq.includes('katex-display'), 'display $$...$$ should use KaTeX display mode');
  assertNoRawMathDelimiters(displayEq, 'displayEq');

  const parenAngle = renderMathAndHtmlForPrint('Pravý úhel má velikost \\(90^\\circ\\).');
  assert.ok(parenAngle.includes('class="katex"'), 'inline \\(...\\) should render KaTeX');
  assertNoRawMathDelimiters(parenAngle, 'parenAngle');

  const bracketDisplay = renderMathAndHtmlForPrint('Pythagorova věta: \\[a^2 + b^2 = c^2\\]');
  assert.ok(bracketDisplay.includes('class="katex"'), 'display \\[...\\] should render KaTeX');
  assert.ok(bracketDisplay.includes('katex-display'), 'display \\[...\\] should use KaTeX display mode');
  assertNoRawMathDelimiters(bracketDisplay, 'bracketDisplay');
});

test('renderMathAndHtmlForPrint preserves safe HTML formatting, currency/escaped $, and strips XSS', () => {
  const safeRich = renderMathAndHtmlForPrint(
    '<p><strong>(1)</strong> Podtržené <u>slovo</u>*<sup>1</sup> a vzorec $x^2 + 1$.</p>'
  );
  assert.ok(safeRich.includes('<strong>(1)</strong>'));
  assert.ok(safeRich.includes('<u>slovo</u>'));
  assert.ok(safeRich.includes('<sup>1</sup>'));
  assert.ok(safeRich.includes('class="katex"'));
  assertNoRawMathDelimiters(safeRich, 'safeRich');

  const xssAttempt = renderMathAndHtmlForPrint(
    '<p onclick="alert(1)">Text <script>alert("xss")</script><img src=x onerror="alert(2)" /> $a+b$</p>'
  );
  assert.equal(xssAttempt.includes('<script'), false);
  assert.equal(xssAttempt.includes('onerror'), false);
  assert.equal(xssAttempt.includes('onclick'), false);
  assert.ok(xssAttempt.includes('class="katex"'));

  const escapedCurrency = renderMathAndHtmlForPrint('Cena činí \\$50 nebo $5 a $10.');
  assert.equal(escapedCurrency.includes('class="katex"'), false, 'currency should not be parsed as KaTeX');
  assert.ok(escapedCurrency.includes('$50'));
  assert.ok(escapedCurrency.includes('$5 a $10'));
});

test('buildGeometryPrintableHtml renders KaTeX and sanitized SVG with zero raw $ delimiters', () => {
  const geometryQuestions = CERMAT_TEST_MA_2026_1.questions.filter(
    (q): q is CermatGeometryConstructionQuestion => q.type === 'geometry_construction'
  );
  assert.ok(geometryQuestions.length >= 2, 'MA 2026 test should have at least 2 geometry questions');

  for (const geoQ of geometryQuestions) {
    const html = buildGeometryPrintableHtml(geoQ);
    assert.ok(html.startsWith('<!DOCTYPE html>'), `Q${geoQ.displayNumber} should start with DOCTYPE`);
    assert.ok(html.includes('window.print()'), `Q${geoQ.displayNumber} should include print button`);
    assert.ok(html.includes('class="katex"'), `Q${geoQ.displayNumber} should contain rendered KaTeX`);
    assert.ok(html.includes('<svg'), `Q${geoQ.displayNumber} should include printable SVG diagram`);
    assertNoRawMathDelimiters(html, `buildGeometryPrintableHtml(Q${geoQ.displayNumber})`);
  }
});

test('buildCermatTestPrintableHtml exports MA 2026 (without & with solutions + attempt) with KaTeX and zero raw $', () => {
  const htmlQuestionsOnly = buildCermatTestPrintableHtml(CERMAT_TEST_MA_2026_1, {
    includeSolutions: false,
  });
  assert.ok(htmlQuestionsOnly.startsWith('<!DOCTYPE html>'));
  assert.ok(htmlQuestionsOnly.includes(CERMAT_TEST_MA_2026_1.title));
  assert.ok(htmlQuestionsOnly.includes('class="katex"'));
  assert.ok(htmlQuestionsOnly.includes('Obrázek je pouze ilustrativní.'));
  assert.ok(htmlQuestionsOnly.includes('VÝCHOZÍ GRAF K ÚLOHÁM 7 A 8'));
  assert.equal(
    htmlQuestionsOnly.includes('Postup řešení'),
    false,
    'includeSolutions: false must not leak solution steps'
  );
  assertNoRawMathDelimiters(htmlQuestionsOnly, 'MA 2026 (questions only)');

  const mockAttempt: CermatUserAttempt = {
    id: 'attempt-test-1',
    uid: 'guest',
    testId: CERMAT_TEST_MA_2026_1.id,
    subject: 'ma',
    mode: 'exam',
    status: 'submitted',
    answers: {
      'ma26-q1': { type: 'short_text_input', values: { '1.1': '305' } },
      'ma26-q8': { type: 'single_choice', selectedKey: 'D' },
    },
    flaggedQuestionIds: [],
    selfAssessments: {},
    remainingSeconds: 600,
    elapsedSeconds: 3600,
    score: 38,
    maxScore: 50,
    percentage: 76,
    startedAt: '2026-04-10T08:00:00Z',
    updatedAt: '2026-04-10T09:00:00Z',
    createdAt: '2026-04-10T08:00:00Z',
  };

  const htmlWithSolutions = buildCermatTestPrintableHtml(CERMAT_TEST_MA_2026_1, {
    includeSolutions: true,
    attempt: mockAttempt,
  });
  assert.ok(htmlWithSolutions.includes('class="katex"'));
  assert.ok(htmlWithSolutions.includes('Postup řešení'));
  assert.ok(htmlWithSolutions.includes('Vzorová konstrukce'));
  assert.ok(htmlWithSolutions.includes('Kritéria hodnocení konstrukce'));
  assert.ok(htmlWithSolutions.includes('38 / 50 b. (76 %)'));
  assertNoRawMathDelimiters(htmlWithSolutions, 'MA 2026 (with solutions)');

  // Also verify MA 2025 catalog test
  const htmlMa2025 = buildCermatTestPrintableHtml(CERMAT_TEST_MA_2025_1, {
    includeSolutions: true,
  });
  assert.ok(htmlMa2025.includes('class="katex"'));
  assertNoRawMathDelimiters(htmlMa2025, 'MA 2025 (with solutions)');
});

test('buildCermatTestPrintableHtml exports CJ 2026 with rich reading passages, footnotes, and solutions', () => {
  const htmlCj = buildCermatTestPrintableHtml(CERMAT_TEST_CJ_2026_1, {
    includeSolutions: true,
  });
  assert.ok(htmlCj.startsWith('<!DOCTYPE html>'));
  assert.ok(htmlCj.includes('VÝCHOZÍ TEXT K ÚLOHÁM 1–5'));
  assert.ok(htmlCj.includes('<strong>(1)</strong>'));
  assert.ok(htmlCj.includes('<u>vedly tichý rozhovor</u>'));
  assert.ok(htmlCj.includes('pendlovky'));
  assert.ok(htmlCj.includes('Postup řešení'));
  assertNoRawMathDelimiters(htmlCj, 'CJ 2026 (with solutions)');
});

test('Zero lucide-react imports exist in CERMAT components, pages, and admin modules', () => {
  const cermatDir = path.resolve(process.cwd(), 'src', 'components', 'cermat');
  const componentFiles = collectFilesRecursively(cermatDir);
  assert.ok(
    componentFiles.length >= 11,
    `Expected at least 11 files in src/components/cermat, found ${componentFiles.length}`
  );

  const extraFiles: string[] = [];
  const pagesDir = path.resolve(process.cwd(), 'src', 'pages');
  if (fs.existsSync(pagesDir)) {
    for (const entry of fs.readdirSync(pagesDir)) {
      if (/^Cermat.*\.(ts|tsx)$/.test(entry)) {
        extraFiles.push(path.join(pagesDir, entry));
      }
    }
  }
  const adminDir = path.resolve(process.cwd(), 'src', 'components', 'admin');
  if (fs.existsSync(adminDir)) {
    for (const entry of fs.readdirSync(adminDir)) {
      if (/^Cermat.*\.(ts|tsx)$/.test(entry)) {
        extraFiles.push(path.join(adminDir, entry));
      }
    }
    const adminCermatSubdir = path.join(adminDir, 'cermat');
    if (fs.existsSync(adminCermatSubdir)) {
      extraFiles.push(...collectFilesRecursively(adminCermatSubdir));
    }
  }

  const allCermatUiFiles = [...componentFiles, ...extraFiles];
  const offenders: string[] = [];
  for (const file of allCermatUiFiles) {
    const content = fs.readFileSync(file, 'utf8');
    if (/from\s+['"]lucide-react['"]/.test(content) || /\blucide-react\b/.test(content)) {
      offenders.push(path.relative(process.cwd(), file));
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `Found forbidden lucide-react imports in CERMAT files: ${offenders.join(', ')}`
  );

  // Verify GeometryConstructionQuestion delegates printing to cermatPrintExport
  const geoSrc = fs.readFileSync(
    path.join(cermatDir, 'questions', 'GeometryConstructionQuestion.tsx'),
    'utf8'
  );
  assert.ok(
    geoSrc.includes('openGeometryPrintableSheet'),
    'GeometryConstructionQuestion should use openGeometryPrintableSheet from cermatPrintExport'
  );

  // Verify CermatFormulaSheetModal accepts optional sections prop
  const modalSrc = fs.readFileSync(path.join(cermatDir, 'CermatFormulaSheetModal.tsx'), 'utf8');
  assert.ok(
    /sections\?\s*:\s*CermatFormulaSection\[\]/.test(modalSrc),
    'CermatFormulaSheetModal should accept optional sections?: CermatFormulaSection[] prop'
  );
});
