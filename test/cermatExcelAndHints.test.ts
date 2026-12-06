import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCermatExcelTemplateSheets,
  buildCermatTestExcelSheets,
  parseCermatExcelBuffer,
} from '../src/utils/cermatExcel';
import { writeExcelWorkbookBuffer } from '../src/utils/excelWorkbook';
import {
  MAX_CERMAT_IMAGE_BYTES,
  validateCermatImageFile,
} from '../src/services/cermatTestService';
import {
  buildCermatTestPrintableHtml,
  buildGeometryPrintableHtml,
} from '../src/utils/cermatPrintExport';
import {
  CERMAT_TEST_CJ_2026_1,
  CERMAT_TEST_MA_2026_1,
  CERMAT_TESTS,
} from '../src/data/cermatTests';
import { validateCermatTestPayload } from '../server/cermatRoutes.js';
import type { CermatGeometryConstructionQuestion } from '../src/types/cermat';

test('Excel template round-trips cleanly through parseCermatExcelBuffer and passes server validation', async () => {
  const sheets = buildCermatExcelTemplateSheets();
  assert.deepEqual(
    sheets.map((s) => s.name),
    ['Test', 'Podklady', 'Úlohy', 'Návod']
  );

  const bytes = await writeExcelWorkbookBuffer(sheets);
  assert.ok(bytes.byteLength > 1000);

  const parsed = await parseCermatExcelBuffer(bytes);
  assert.deepEqual(parsed.errors, []);
  assert.ok(parsed.test, 'Parsed template test should not be null');
  assert.equal(parsed.test.questions.length, 7, 'Template must cover all 7 question types');
  assert.equal(parsed.test.parentContexts.length, 1);

  const questionTypes = new Set(parsed.test.questions.map((q) => q.type));
  assert.deepEqual(
    questionTypes,
    new Set([
      'single_choice',
      'true_false_group',
      'matching',
      'ordering',
      'short_text_input',
      'open_math_step_by_step',
      'geometry_construction',
    ])
  );

  const serverCheck = validateCermatTestPayload(parsed.test);
  assert.equal(serverCheck.ok, true, serverCheck.ok ? '' : serverCheck.error);
});

test('Built-in MA 2026 and CJ 2026 tests round-trip cleanly via Excel export -> import', async () => {
  for (const original of [CERMAT_TEST_MA_2026_1, CERMAT_TEST_CJ_2026_1]) {
    const sheets = buildCermatTestExcelSheets(original);
    const bytes = await writeExcelWorkbookBuffer(sheets);
    const parsed = await parseCermatExcelBuffer(bytes);

    assert.deepEqual(parsed.errors, [], `Excel round-trip failed for ${original.id}: ${parsed.errors.join('; ')}`);
    assert.ok(parsed.test);
    assert.equal(parsed.test.title, original.title);
    assert.equal(parsed.test.subject, original.subject);
    assert.equal(parsed.test.questions.length, original.questions.length);
    assert.equal(parsed.test.parentContexts.length, original.parentContexts.length);

    const serverCheck = validateCermatTestPayload(parsed.test);
    assert.equal(serverCheck.ok, true, `Server rejected round-tripped ${original.id}: ${serverCheck.ok ? '' : serverCheck.error}`);
  }
});

test('Built-in tests have zero default hints/spoilers and printouts never leak hints or topics in task mode', () => {
  for (const t of CERMAT_TESTS) {
    for (const q of t.questions) {
      assert.equal(Boolean(q.hint), false, `${t.id} Q${q.displayNumber} must not ship with a default hint`);
      if (q.type === 'geometry_construction') {
        assert.equal(
          Boolean(q.instructions && q.instructions.trim()),
          false,
          `${t.id} Q${q.displayNumber} must not ship with default construction spoiler instructions`
        );
      }
    }
  }

  // Even when a question HAS a teacher-authored hint + topic, printouts must NEVER reveal them in task mode
  const geoQ = CERMAT_TEST_MA_2026_1.questions.find(
    (q): q is CermatGeometryConstructionQuestion => q.type === 'geometry_construction'
  );
  assert.ok(geoQ);
  const geoWithHint: CermatGeometryConstructionQuestion = {
    ...geoQ,
    hint: 'TAJNA_NAPOVEDA_TRENINK',
    topic: 'TAJNE_TEMA_THALES',
    instructions: 'TAJNE_POKYNY_RYSOVANI',
  };

  const geoPrintHtml = buildGeometryPrintableHtml(geoWithHint);
  assert.equal(geoPrintHtml.includes('TAJNA_NAPOVEDA_TRENINK'), false);
  assert.equal(geoPrintHtml.includes('TAJNE_TEMA_THALES'), false);
  assert.equal(geoPrintHtml.includes('TAJNE_POKYNY_RYSOVANI'), false);

  const testWithHint = {
    ...CERMAT_TEST_MA_2026_1,
    questions: CERMAT_TEST_MA_2026_1.questions.map((q) =>
      q.id === geoQ.id ? geoWithHint : q
    ),
  };
  const taskOnlyHtml = buildCermatTestPrintableHtml(testWithHint, { includeSolutions: false });
  assert.equal(taskOnlyHtml.includes('TAJNA_NAPOVEDA_TRENINK'), false);
  assert.equal(taskOnlyHtml.includes('TAJNE_TEMA_THALES'), false);
  assert.equal(taskOnlyHtml.includes('TAJNE_POKYNY_RYSOVANI'), false);
});

test('UI contracts: no unwanted print/seed/JSON buttons and training-only collapsed hint', () => {
  const root = process.cwd();
  const hubSrc = fs.readFileSync(path.join(root, 'src/pages/CermatTestsHub.tsx'), 'utf8');
  const runnerSrc = fs.readFileSync(path.join(root, 'src/pages/CermatTestRunner.tsx'), 'utf8');
  const managerSrc = fs.readFileSync(path.join(root, 'src/components/admin/CermatTestsManager.tsx'), 'utf8');
  const rendererSrc = fs.readFileSync(path.join(root, 'src/components/cermat/CermatQuestionRenderer.tsx'), 'utf8');

  assert.equal(hubSrc.includes('Tisk / PDF zadání'), false, 'CermatTestsHub must not render Tisk / PDF zadání');
  assert.equal(runnerSrc.includes('Tisk (PDF)'), false, 'CermatTestRunner must not render Tisk (PDF)');
  assert.equal(managerSrc.includes('Naimportovat výchozí'), false, 'CermatTestsManager must not render seed default tests buttons');
  assert.equal(managerSrc.includes('Importovat JSON'), false, 'CermatTestsManager must not render Importovat JSON');
  assert.equal(managerSrc.includes('JSON Import / Export'), false, 'CermatTestsManager must not render JSON Import / Export tab');
  assert.ok(managerSrc.includes('<span>Šablona</span>'), 'CermatTestsManager must render Šablona button');
  assert.ok(managerSrc.includes('<span>Importovat</span>'), 'CermatTestsManager must render Importovat button');
  assert.ok(
    rendererSrc.includes("mode === 'training'") && rendererSrc.includes('Zobrazit nápovědu'),
    'CermatQuestionRenderer must gate hint behind training mode toggle button'
  );
  assert.ok(
    hubSrc.includes("useState<CermatTestMode>('training')"),
    'CermatTestsHub must default to training mode'
  );
  assert.ok(
    runnerSrc.includes("searchParams.get('mode') === 'exam' ? 'exam' : 'training'"),
    'CermatTestRunner must default to training mode when mode param is omitted'
  );

  // Direct photo upload replaces manual image URL inputs in CERMAT editors
  const qEditorSrc = fs.readFileSync(
    path.join(root, 'src/components/admin/cermat/CermatQuestionEditor.tsx'),
    'utf8'
  );
  const ctxEditorSrc = fs.readFileSync(
    path.join(root, 'src/components/admin/cermat/CermatContextEditor.tsx'),
    'utf8'
  );
  assert.equal(qEditorSrc.includes('URL obrázku'), false, 'CermatQuestionEditor must not show URL obrázku input');
  assert.equal(qEditorSrc.includes('type="url"'), false, 'CermatQuestionEditor must not render type="url"');
  assert.ok(qEditorSrc.includes('<CermatImageUploader'), 'CermatQuestionEditor must use CermatImageUploader');

  assert.equal(ctxEditorSrc.includes('URL obrázku'), false, 'CermatContextEditor must not show URL obrázku input');
  assert.equal(ctxEditorSrc.includes('type="url"'), false, 'CermatContextEditor must not render type="url"');
  assert.ok(ctxEditorSrc.includes('<CermatImageUploader'), 'CermatContextEditor must use CermatImageUploader');

  // Notebook draft layout: no time string, top-right restart icon + tooltip, dual mode buttons
  const notebookSrc = fs.readFileSync(
    path.join(root, 'src/components/cermat/CermatTestNotebook.tsx'),
    'utf8'
  );
  assert.ok(
    notebookSrc.includes('Rozpracováno ({resolvedDraftAnsweredCount} z {totalQuestionCount})'),
    'CermatTestNotebook must display Rozpracováno (X z Y) without time'
  );
  assert.equal(notebookSrc.includes("draft.mode === 'exam' ? 'zbývá' : 'čas'"), false, 'CermatTestNotebook must not show remaining/elapsed time');
  assert.equal(notebookSrc.includes('Smazat rozpracovaný pokus'), false, 'CermatTestNotebook must not render discard × button');
  assert.ok(notebookSrc.includes('role="tooltip"') && notebookSrc.includes('Začít znovu'), 'CermatTestNotebook must render hover tooltip Začít znovu');
  assert.ok(notebookSrc.includes('Pokračovat v tréninku') && notebookSrc.includes('Pokračovat ve zkoušce'), 'CermatTestNotebook must render mode-specific continue buttons');
});

test('validateCermatImageFile enforces safe raster MIME whitelist and 10 MB limit', () => {
  assert.equal(validateCermatImageFile({ type: 'image/png', size: 120_000, name: 'graf.png' }).ok, true);
  assert.equal(validateCermatImageFile({ type: 'image/jpeg', size: 250_000, name: 'fotka.jpg' }).ok, true);
  assert.equal(validateCermatImageFile({ type: 'image/webp', size: 80_000, name: 'schema.webp' }).ok, true);
  assert.equal(validateCermatImageFile({ type: 'image/gif', size: 50_000, name: 'anim.gif' }).ok, true);

  // Reject SVG (XSS), PDF, empty, and oversized files
  assert.equal(validateCermatImageFile({ type: 'image/svg+xml', size: 2048, name: 'xss.svg' }).ok, false);
  assert.equal(validateCermatImageFile({ type: 'application/pdf', size: 2048, name: 'test.pdf' }).ok, false);
  assert.equal(validateCermatImageFile({ type: 'image/png', size: 0, name: 'empty.png' }).ok, false);
  assert.equal(
    validateCermatImageFile({ type: 'image/jpeg', size: MAX_CERMAT_IMAGE_BYTES + 1, name: 'huge.jpg' }).ok,
    false
  );
});
