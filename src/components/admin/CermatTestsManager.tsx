import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import type { CermatSubject, CermatTest } from '../../types/cermat';
import {
  adminCreateCermatTest,
  adminDeleteCermatTest,
  adminFetchAllCermatTests,
  adminUpdateCermatTest,
} from '../../services/cermatTestService';
import { openCermatTestPrintableSheet } from '../../utils/cermatPrintExport';
import {
  downloadCermatExcelTemplate,
  exportCermatTestToExcel,
  parseCermatExcelFile,
  type CermatExcelParseResult,
} from '../../utils/cermatExcel';
import { CermatContextEditor } from './cermat/CermatContextEditor';
import { CermatQuestionEditor } from './cermat/CermatQuestionEditor';
import { CermatFormulasEditor } from './cermat/CermatFormulasEditor';
import { CermatStudentResultsPanel } from './cermat/CermatStudentResultsPanel';
import {
  BookCyanIcon,
  BrainPinkIcon,
  BulbYellowIcon,
  CalendarBlueIcon,
  CapIcon,
  CorrectCyanIcon,
  InfoPinkIcon,
  MaterialYellowIcon,
  StarYellowIcon,
  SurveyBlueIcon,
  TeamBlueIcon,
  WrongPinkIcon,
} from '../common/CustomIcon';

type ManagerSection = 'tests' | 'results' | 'formulas';
type EditorSubTab = 'basic' | 'contexts' | 'questions';

function slugifyCzech(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function deepCloneTest(test: CermatTest): CermatTest {
  return JSON.parse(JSON.stringify(test)) as CermatTest;
}

function getQuestionsPointsSum(test: CermatTest): number {
  return (test.questions || []).reduce((sum, q) => sum + (Number(q.maxPoints) || 0), 0);
}

type TestVisibilityMode = 'public' | 'link_only' | 'hidden';

function getTestVisibilityMode(test: CermatTest): TestVisibilityMode {
  if (test.isLinkOnly === true && test.isHidden !== true) {
    return 'link_only';
  }
  if (test.isPublic === true && test.isHidden !== true) {
    return 'public';
  }
  return 'hidden';
}

function isTestPublished(test: CermatTest): boolean {
  return getTestVisibilityMode(test) === 'public';
}

function buildShareTestUrl(test: CermatTest, mode?: 'exam' | 'training'): string | null {
  const token = typeof test.shareToken === 'string' ? test.shareToken.trim() : '';
  if (!token) return null;
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://www.proeducator.eu';
  const modeQuery = mode ? `&mode=${mode}` : '';
  return `${origin}/testy/${encodeURIComponent(test.id)}?token=${encodeURIComponent(token)}${modeQuery}`;
}

function createBlankTest(subject: CermatSubject = 'cj'): CermatTest {
  const year = new Date().getFullYear();
  const suffix = Math.random().toString(36).slice(2, 6);
  const id = `${subject}-${year}-novy-${suffix}`;
  return {
    id,
    slug: id,
    title:
      subject === 'cj'
        ? `Český jazyk a literatura – ${year} (nový test)`
        : `Matematika – ${year} (nový test)`,
    subject,
    year,
    termLabel: `${year} – vlastní termín`,
    officialQuestionCount: subject === 'cj' ? 30 : 16,
    maxPoints: 50,
    timeLimitMinutes: subject === 'cj' ? 60 : 70,
    description: '',
    isPublic: false,
    isHidden: true,
    isLinkOnly: false,
    parentContexts: [],
    questions: [],
  };
}

export default function CermatTestsManager() {
  const [section, setSection] = useState<ManagerSection>('tests');
  const [resultsInitialTestId, setResultsInitialTestId] = useState<string | null>(null);
  const [tests, setTests] = useState<CermatTest[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // List filters
  const [subjectFilter, setSubjectFilter] = useState<'all' | CermatSubject>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [busyTestId, setBusyTestId] = useState<string | null>(null);
  const [testToDelete, setTestToDelete] = useState<CermatTest | null>(null);

  // Import Excel modal (List View)
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importParseResult, setImportParseResult] = useState<CermatExcelParseResult | null>(null);
  const [parsingExcel, setParsingExcel] = useState(false);
  const [importingExcel, setImportingExcel] = useState(false);

  // Full Test Editor State
  const [editingTest, setEditingTest] = useState<CermatTest | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState<boolean>(false);
  const [editorTab, setEditorTab] = useState<EditorSubTab>('basic');
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [regeneratingToken, setRegeneratingToken] = useState<boolean>(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState<boolean>(false);

  const loadTests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetchAllCermatTests();
      setTests(Array.isArray(res.tests) ? res.tests : []);
    } catch (err: unknown) {
      console.error('Failed to load admin CERMAT tests:', err);
      const message = err instanceof Error ? err.message : 'Nepodařilo se načíst přijímačkové testy.';
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTests();
  }, [loadTests]);

  const filteredTests = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return tests
      .filter((t) => (subjectFilter === 'all' ? true : t.subject === subjectFilter))
      .filter((t) => {
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q) ||
          (t.termLabel || '').toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.year - a.year || a.title.localeCompare(b.title, 'cs'));
  }, [tests, subjectFilter, searchTerm]);

  const openNewTestEditor = () => {
    const blank = createBlankTest(subjectFilter === 'ma' ? 'ma' : 'cj');
    setEditingTest(blank);
    setIsCreatingNew(true);
    setEditorTab('basic');
    setIsDirty(true);
  };

  const openEditTestEditor = (test: CermatTest) => {
    setEditingTest(deepCloneTest(test));
    setIsCreatingNew(false);
    setEditorTab('basic');
    setIsDirty(false);
  };

  const mutateEditingTest = (updater: (prev: CermatTest) => CermatTest) => {
    setEditingTest((prev) => (prev ? updater(prev) : prev));
    setIsDirty(true);
  };

  const handleBackToList = () => {
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    setEditingTest(null);
    setIsCreatingNew(false);
  };

  const confirmDiscardAndBack = () => {
    setConfirmDiscardOpen(false);
    setEditingTest(null);
    setIsCreatingNew(false);
    setIsDirty(false);
  };

  const handleSaveEditingTest = async () => {
    if (!editingTest) return;
    const trimmedId = (editingTest.id || '').trim();
    if (!trimmedId || !/^[a-zA-Z0-9_-]{2,120}$/.test(trimmedId)) {
      toast.error('Pole „ID testu“ může obsahovat pouze písmena bez diakritiky, číslice, „-“ a „_“.');
      return;
    }
    if (!editingTest.title?.trim()) {
      toast.error('Vyplňte název testu.');
      return;
    }
    if (!editingTest.termLabel?.trim()) {
      toast.error('Vyplňte označení termínu.');
      return;
    }
    if (!Number.isFinite(editingTest.maxPoints) || editingTest.maxPoints <= 0) {
      toast.error('Maximum bodů musí být kladné číslo.');
      return;
    }
    if (!Number.isFinite(editingTest.timeLimitMinutes) || editingTest.timeLimitMinutes <= 0) {
      toast.error('Časový limit musí být kladné číslo.');
      return;
    }

    const payload: CermatTest = {
      ...editingTest,
      id: trimmedId,
      slug: (editingTest.slug || '').trim() || trimmedId,
      title: editingTest.title.trim(),
      termLabel: editingTest.termLabel.trim(),
      questions: (editingTest.questions || []).map((q, idx) => ({
        ...q,
        number: typeof q.number === 'number' ? q.number : idx + 1,
        displayNumber: q.displayNumber || String(idx + 1),
        solutionSteps: Array.isArray(q.solutionSteps) ? q.solutionSteps : [],
      })),
    };

    setSaving(true);
    try {
      let saved: CermatTest;
      if (isCreatingNew) {
        saved = await adminCreateCermatTest(payload);
        toast.success(`Test „${saved.title}“ byl vytvořen.`);
        setIsCreatingNew(false);
      } else {
        saved = await adminUpdateCermatTest(payload.id, payload);
        toast.success(`Změny testu „${saved.title}“ byly uloženy.`);
      }
      setEditingTest(deepCloneTest(saved));
      setIsDirty(false);
      await loadTests();
    } catch (err: unknown) {
      console.error('Failed to save CERMAT test:', err);
      const message = err instanceof Error ? err.message : 'Nepodařilo se uložit test.';
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyShareLink = async (test: CermatTest, mode?: 'exam' | 'training') => {
    const url = buildShareTestUrl(test, mode);
    if (!url) {
      toast.error('Test zatím nemá vygenerovaný tajný odkaz. Nejprve test uložte.');
      return;
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const tempInput = document.createElement('input');
        tempInput.value = url;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand('copy');
        document.body.removeChild(tempInput);
      }
      const modeLabel =
        mode === 'exam' ? ' (režim zkoušky)' : mode === 'training' ? ' (tréninkový režim)' : '';
      toast.success(`Tajný odkaz${modeLabel} byl zkopírován do schránky.`);
    } catch {
      toast.error('Odkaz se nepodařilo zkopírovat automaticky. Zkopírujte jej prosím z pole ručně.');
    }
  };

  const handleRegenerateShareToken = async () => {
    if (!editingTest || isCreatingNew) return;
    setRegeneratingToken(true);
    try {
      const payload: CermatTest = {
        ...editingTest,
        isLinkOnly: true,
        isPublic: false,
        isHidden: false,
      };
      const saved = await adminUpdateCermatTest(payload.id, payload, {
        regenerateShareToken: true,
      });
      setEditingTest(deepCloneTest(saved));
      setIsDirty(false);
      await loadTests();
      toast.success('Byl vygenerován nový tajný odkaz. Původní odkaz přestal fungovat.');
    } catch (err: unknown) {
      console.error('Failed to regenerate share token:', err);
      toast.error(err instanceof Error ? err.message : 'Nepodařilo se vygenerovat nový odkaz.');
    } finally {
      setRegeneratingToken(false);
    }
  };

  const handleTogglePublish = async (test: CermatTest) => {
    const mode = getTestVisibilityMode(test);
    const shouldHide = mode !== 'hidden';
    const updated: CermatTest = {
      ...deepCloneTest(test),
      isPublic: !shouldHide,
      isHidden: shouldHide,
      isLinkOnly: false,
      shareToken: undefined,
    };
    setBusyTestId(test.id);
    try {
      await adminUpdateCermatTest(test.id, updated);
      toast.success(
        shouldHide
          ? `Test „${test.title}“ byl skryt jako koncept.`
          : `Test „${test.title}“ byl publikován do katalogu (Premium).`
      );
      await loadTests();
    } catch (err: unknown) {
      console.error('Failed to toggle visibility:', err);
      toast.error(err instanceof Error ? err.message : 'Nepodařilo se změnit stav publikace.');
    } finally {
      setBusyTestId(null);
    }
  };

  const handleDuplicateTest = async (test: CermatTest) => {
    const existingIds = new Set(tests.map((t) => t.id));
    let n = 2;
    let newId = `${test.id}-kopie`;
    while (existingIds.has(newId)) {
      newId = `${test.id}-kopie-${n}`;
      n += 1;
    }
    const clone: CermatTest = {
      ...deepCloneTest(test),
      id: newId,
      slug: newId,
      title: `${test.title} (kopie)`,
      isPublic: false,
      isHidden: true,
      isLinkOnly: false,
      shareToken: undefined,
    };

    setBusyTestId(test.id);
    try {
      await adminCreateCermatTest(clone);
      toast.success(`Kopie „${clone.title}“ byla vytvořena jako skrytý koncept.`);
      await loadTests();
    } catch (err: unknown) {
      console.error('Failed to duplicate CERMAT test:', err);
      toast.error(err instanceof Error ? err.message : 'Nepodařilo se duplikovat test.');
    } finally {
      setBusyTestId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!testToDelete) return;
    setBusyTestId(testToDelete.id);
    try {
      await adminDeleteCermatTest(testToDelete.id);
      toast.success(`Test „${testToDelete.title}“ byl smazán.`);
      setTestToDelete(null);
      await loadTests();
    } catch (err: unknown) {
      console.error('Failed to delete CERMAT test:', err);
      toast.error(err instanceof Error ? err.message : 'Nepodařilo se smazat test.');
    } finally {
      setBusyTestId(null);
    }
  };

  const handlePrintTest = (test: CermatTest, includeSolutions: boolean) => {
    try {
      openCermatTestPrintableSheet(test, { includeSolutions });
    } catch (err: unknown) {
      console.error('Failed to open printable sheet:', err);
      toast.error(
        err instanceof Error ? err.message : 'Nepodařilo se otevřít tiskovou verzi (zkontrolujte blokování vyskakovacích oken).'
      );
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      await downloadCermatExcelTemplate();
      toast.success('Excel šablona pro testy byla stažena.');
    } catch (err: unknown) {
      console.error('Failed to download CERMAT Excel template:', err);
      toast.error(err instanceof Error ? err.message : 'Nepodařilo se stáhnout Excel šablonu.');
    }
  };

  const handleExportTestExcel = async (test: CermatTest) => {
    try {
      await exportCermatTestToExcel(test);
      toast.success(`Test „${test.title}“ byl exportován do Excelu.`);
    } catch (err: unknown) {
      console.error('Failed to export CERMAT test to Excel:', err);
      toast.error(err instanceof Error ? err.message : 'Nepodařilo se exportovat test do Excelu.');
    }
  };

  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setImportFileName(file.name);
      setImportParseResult({
        test: null,
        errors: ['Podporován je pouze formát Excel (.xlsx). Stáhněte si šablonu tlačítkem „Šablona“.'],
        warnings: [],
        summary: null,
      });
      return;
    }

    setImportFileName(file.name);
    setParsingExcel(true);
    try {
      const parsed = await parseCermatExcelFile(file);
      setImportParseResult(parsed);
    } catch (err: unknown) {
      console.error('Failed to parse CERMAT Excel:', err);
      setImportParseResult({
        test: null,
        errors: [
          `Chyba při čtení souboru Excel: ${err instanceof Error ? err.message : 'Neplatný soubor .xlsx'}`,
        ],
        warnings: [],
        summary: null,
      });
    } finally {
      setParsingExcel(false);
    }
  };

  const handleImportExcelCreate = async () => {
    if (!importParseResult?.test) return;

    const existingIds = new Set(tests.map((t) => t.id));
    const candidate: CermatTest = { ...importParseResult.test };
    if (existingIds.has(candidate.id)) {
      let suffix = 2;
      while (existingIds.has(`${candidate.id}-${suffix}`)) {
        suffix += 1;
      }
      candidate.id = `${candidate.id}-${suffix}`;
      candidate.slug = candidate.id;
    }

    setImportingExcel(true);
    try {
      const created = await adminCreateCermatTest(candidate);
      toast.success(`Test „${created.title}“ byl úspěšně naimportován z Excelu.`);
      setImportModalOpen(false);
      setImportFileName('');
      setImportParseResult(null);
      await loadTests();
    } catch (err: unknown) {
      console.error('Failed to import Excel test:', err);
      setImportParseResult((prev) => ({
        test: prev?.test ?? null,
        summary: prev?.summary ?? null,
        warnings: prev?.warnings ?? [],
        errors: [
          err instanceof Error ? err.message : 'Nepodařilo se uložit naimportovaný test.',
        ],
      }));
    } finally {
      setImportingExcel(false);
    }
  };

  // =========================================================================
  // RENDER
  // =========================================================================

  return (
    <div className="space-y-6">
      {/* Top-level Manager Switcher: Správa testů vs Přehled vzorců (MA) */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-gray-200 p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSection('tests')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
              section === 'tests'
                ? 'bg-[#2B44B8] text-white shadow-xs'
                : 'bg-gray-50 text-gray-700 hover:bg-gray-100 border border-gray-200'
            }`}
          >
            <SurveyBlueIcon size={18} />
            <span>Správa testů</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                section === 'tests' ? 'bg-white/20 text-white' : 'bg-white text-gray-600'
              }`}
            >
              {tests.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSection('results')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
              section === 'results'
                ? 'bg-[#2B44B8] text-white shadow-xs'
                : 'bg-gray-50 text-gray-700 hover:bg-gray-100 border border-gray-200'
            }`}
          >
            <TeamBlueIcon size={18} />
            <span>Výsledky studentů</span>
          </button>

          <button
            type="button"
            onClick={() => setSection('formulas')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
              section === 'formulas'
                ? 'bg-[#2B44B8] text-white shadow-xs'
                : 'bg-gray-50 text-gray-700 hover:bg-gray-100 border border-gray-200'
            }`}
          >
            <BulbYellowIcon size={18} />
            <span>Přehled vzorců (MA)</span>
          </button>
        </div>

        <Link
          to="/testy"
          target="_blank"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-gray-700"
        >
          <CapIcon size={16} />
          <span>Otevřít katalog testů →</span>
        </Link>
      </div>

      {/* SECTION 2: FORMULAS / STUDENT RESULTS */}
      {section === 'formulas' ? (
        <CermatFormulasEditor />
      ) : section === 'results' ? (
        <CermatStudentResultsPanel
          initialTestId={resultsInitialTestId}
          onClearInitialTestId={() => setResultsInitialTestId(null)}
        />
      ) : editingTest ? (
        /* SECTION 1B: FULL TEST EDITOR VIEW */
        <div className="space-y-5">
          {/* Sticky Save Bar */}
          {(() => {
            const pointsSum = getQuestionsPointsSum(editingTest);
            const pointsMismatch = pointsSum !== editingTest.maxPoints;
            const published = isTestPublished(editingTest);

            return (
              <div className="sticky top-2 z-30 bg-white/95 backdrop-blur-sm rounded-2xl border border-gray-200 p-3.5 sm:p-4 shadow-md space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={handleBackToList}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-gray-700 cursor-pointer shrink-0"
                    >
                      <span>← Zpět na seznam</span>
                    </button>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm sm:text-base font-black text-gray-900 truncate max-w-[360px]">
                          {editingTest.title || 'Nový test'}
                        </h2>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            published
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-gray-100 text-gray-600 border border-gray-200'
                          }`}
                        >
                          {published ? 'Publikováno' : 'Skrytý koncept'}
                        </span>
                        {isDirty && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                            Neuložené změny
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 mt-1 text-xs">
                        <span className="text-gray-500 font-semibold">
                          Úlohy: <strong>{editingTest.questions.length}</strong> /{' '}
                          {editingTest.officialQuestionCount}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-bold ${
                            pointsMismatch ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {pointsMismatch ? (
                            <InfoPinkIcon size={13} />
                          ) : (
                            <CorrectCyanIcon size={13} />
                          )}
                          <span>
                            Součet bodů: {pointsSum} / {editingTest.maxPoints} b.
                            {pointsMismatch ? ' (nesedí s max. body!)' : ''}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleExportTestExcel(editingTest)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
                    >
                      <BookCyanIcon size={15} />
                      <span>Exportovat Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePrintTest(editingTest, true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
                    >
                      <MaterialYellowIcon size={15} />
                      <span>Tisk s řešením (PDF)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEditingTest}
                      disabled={saving}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2B44B8] hover:bg-[#223799] disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer"
                    >
                      <CorrectCyanIcon size={16} />
                      <span>
                        {saving
                          ? 'Ukládám...'
                          : isCreatingNew
                          ? 'Vytvořit test'
                          : 'Uložit změny'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* 3 Editor Sub-Tabs */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => setEditorTab('basic')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      editorTab === 'basic'
                        ? 'bg-[#2B44B8]/10 text-[#2B44B8] border border-[#2B44B8]/30'
                        : 'text-gray-600 hover:bg-gray-100 border border-transparent'
                    }`}
                  >
                    <MaterialYellowIcon size={15} />
                    <span>1. Základní údaje</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorTab('contexts')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      editorTab === 'contexts'
                        ? 'bg-[#2B44B8]/10 text-[#2B44B8] border border-[#2B44B8]/30'
                        : 'text-gray-600 hover:bg-gray-100 border border-transparent'
                    }`}
                  >
                    <BookCyanIcon size={15} />
                    <span>2. Výchozí podklady ({editingTest.parentContexts.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorTab('questions')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      editorTab === 'questions'
                        ? 'bg-[#2B44B8]/10 text-[#2B44B8] border border-[#2B44B8]/30'
                        : 'text-gray-600 hover:bg-gray-100 border border-transparent'
                    }`}
                  >
                    <BrainPinkIcon size={15} />
                    <span>3. Úlohy ({editingTest.questions.length})</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {/* SUB-TAB 1: BASIC METADATA */}
          {editorTab === 'basic' && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex items-center gap-2.5 border-b border-gray-100 pb-3">
                <SurveyBlueIcon size={20} />
                <h3 className="text-base font-black text-gray-800">Základní údaje testu</h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Název testu *
                  </label>
                  <input
                    type="text"
                    value={editingTest.title}
                    onChange={(e) => {
                      const nextTitle = e.target.value;
                      mutateEditingTest((prev) => ({
                        ...prev,
                        title: nextTitle,
                      }));
                    }}
                    placeholder="např. Český jazyk a literatura – 2026 (1. řádný termín)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/25 focus:border-[#2B44B8]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-gray-700">
                      ID / URL slug *
                    </label>
                    {isCreatingNew && (
                      <button
                        type="button"
                        onClick={() =>
                          mutateEditingTest((prev) => {
                            const generated =
                              slugifyCzech(`${prev.subject}-${prev.year}-${prev.termLabel}`) ||
                              prev.id;
                            return { ...prev, id: generated, slug: generated };
                          })
                        }
                        className="text-[11px] font-bold text-[#2B44B8] hover:underline cursor-pointer"
                      >
                        Vygenerovat z názvu
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={editingTest.id}
                    disabled={!isCreatingNew}
                    onChange={(e) => {
                      const val = e.target.value;
                      mutateEditingTest((prev) => ({ ...prev, id: val, slug: val }));
                    }}
                    placeholder="např. cj-2026-riadny-1"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm font-mono disabled:bg-gray-100 disabled:text-gray-500"
                  />
                  {!isCreatingNew && (
                    <p className="text-[11px] text-gray-400 mt-1">
                      ID existujícího testu nelze měnit (používá se v odkazech a historii pokusů).
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Předmět *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        mutateEditingTest((prev) => ({
                          ...prev,
                          subject: 'cj',
                          officialQuestionCount: prev.officialQuestionCount || 30,
                          timeLimitMinutes: prev.timeLimitMinutes || 60,
                        }))
                      }
                      className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                        editingTest.subject === 'cj'
                          ? 'bg-cyan-50 border-cyan-400 text-cyan-900'
                          : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      <BookCyanIcon size={16} />
                      <span>Český jazyk (ČJ)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        mutateEditingTest((prev) => ({
                          ...prev,
                          subject: 'ma',
                          officialQuestionCount: prev.officialQuestionCount || 16,
                          timeLimitMinutes: prev.timeLimitMinutes || 70,
                        }))
                      }
                      className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                        editingTest.subject === 'ma'
                          ? 'bg-pink-50 border-pink-400 text-[#B80053]'
                          : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      <BrainPinkIcon size={16} />
                      <span>Matematika (MA)</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Rok konání *
                  </label>
                  <input
                    type="number"
                    min={2015}
                    max={2100}
                    value={editingTest.year}
                    onChange={(e) =>
                      mutateEditingTest((prev) => ({
                        ...prev,
                        year: Number(e.target.value) || new Date().getFullYear(),
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Označení termínu *
                  </label>
                  <input
                    type="text"
                    value={editingTest.termLabel}
                    onChange={(e) =>
                      mutateEditingTest((prev) => ({ ...prev, termLabel: e.target.value }))
                    }
                    placeholder="např. 2026 – 1. řádný termín"
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Oficiální počet úloh (ČJ: 30, MA: 16)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={editingTest.officialQuestionCount}
                    onChange={(e) =>
                      mutateEditingTest((prev) => ({
                        ...prev,
                        officialQuestionCount: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Maximum bodů (obvykle 50)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={editingTest.maxPoints}
                    onChange={(e) =>
                      mutateEditingTest((prev) => ({
                        ...prev,
                        maxPoints: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Časový limit v minutách (ČJ: 60, MA: 70)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={editingTest.timeLimitMinutes}
                    onChange={(e) =>
                      mutateEditingTest((prev) => ({
                        ...prev,
                        timeLimitMinutes: Math.max(5, Number(e.target.value) || 60),
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-sm font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Popis testu pro studenty
                </label>
                <textarea
                  rows={3}
                  value={editingTest.description}
                  onChange={(e) =>
                    mutateEditingTest((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Stručný popis zaměření a obsahu didaktického testu..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm"
                />
              </div>

              {/* Visibility & Access Mode */}
              {(() => {
                const visibilityMode = getTestVisibilityMode(editingTest);
                const shareUrl = buildShareTestUrl(editingTest);

                const applyVisibilityMode = (nextMode: TestVisibilityMode) => {
                  mutateEditingTest((prev) => {
                    if (nextMode === 'public') {
                      return { ...prev, isPublic: true, isHidden: false, isLinkOnly: false };
                    }
                    if (nextMode === 'link_only') {
                      return { ...prev, isPublic: false, isHidden: false, isLinkOnly: true };
                    }
                    return { ...prev, isPublic: false, isHidden: true, isLinkOnly: false };
                  });
                };

                return (
                  <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4 space-y-4">
                    <div className="flex items-center gap-2">
                      <StarYellowIcon size={16} />
                      <span className="text-xs font-black text-gray-800 uppercase tracking-wide">
                        Viditelnost a přístup k testu
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <label
                        className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-colors ${
                          visibilityMode === 'public'
                            ? 'border-emerald-400 bg-emerald-50/60 ring-1 ring-emerald-200'
                            : 'border-gray-200 bg-white hover:border-gray-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="cermat-visibility-mode"
                          checked={visibilityMode === 'public'}
                          onChange={() => applyVisibilityMode('public')}
                          className="mt-0.5"
                        />
                        <div>
                          <div className="text-xs font-bold text-gray-800">
                            Veřejný v katalogu (Premium)
                          </div>
                          <p className="text-[11px] text-gray-500 mt-0.5">
                            Zobrazí se v sekci /testy. Otevřít jej mohou předplatitelé Premium, studenti kurzů a učitelé.
                          </p>
                        </div>
                      </label>

                      <label
                        className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-colors ${
                          visibilityMode === 'link_only'
                            ? 'border-violet-400 bg-violet-50/70 ring-1 ring-violet-200'
                            : 'border-gray-200 bg-white hover:border-gray-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="cermat-visibility-mode"
                          checked={visibilityMode === 'link_only'}
                          onChange={() => applyVisibilityMode('link_only')}
                          className="mt-0.5"
                        />
                        <div>
                          <div className="text-xs font-bold text-gray-800">
                            Pouze přes tajný odkaz
                          </div>
                          <p className="text-[11px] text-gray-500 mt-0.5">
                            Nezobrazuje se v katalogu. Otevřít jej může každý přihlášený uživatel s odkazem (i bez Premium).
                          </p>
                        </div>
                      </label>

                      <label
                        className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-colors ${
                          visibilityMode === 'hidden'
                            ? 'border-gray-400 bg-gray-100/80 ring-1 ring-gray-200'
                            : 'border-gray-200 bg-white hover:border-gray-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="cermat-visibility-mode"
                          checked={visibilityMode === 'hidden'}
                          onChange={() => applyVisibilityMode('hidden')}
                          className="mt-0.5"
                        />
                        <div>
                          <div className="text-xs font-bold text-gray-800">
                            Skrytý koncept
                          </div>
                          <p className="text-[11px] text-gray-500 mt-0.5">
                            Zobrazí se pouze v učitelském panelu. Studenti k němu nemají žádný přístup.
                          </p>
                        </div>
                      </label>
                    </div>

                    {visibilityMode === 'link_only' && (
                      <div className="rounded-xl border border-violet-200 bg-white p-3.5 space-y-2.5">
                        <div className="flex items-center gap-2 text-xs font-black text-violet-900">
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                            className="w-4 h-4 text-violet-600 shrink-0"
                          >
                            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                          </svg>
                          <span>Tajný sdílený odkaz k tomuto testu</span>
                        </div>

                        {shareUrl ? (
                          <>
                            <input
                              type="text"
                              readOnly
                              value={shareUrl}
                              onFocus={(e) => e.currentTarget.select()}
                              aria-label="Tajný odkaz na test"
                              className="w-full px-3 py-2 rounded-lg border border-violet-200 bg-violet-50/40 text-xs font-mono text-gray-800 select-all"
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleCopyShareLink(editingTest, 'training')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold cursor-pointer transition-colors"
                              >
                                <span>Zkopírovat odkaz (Trénink)</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopyShareLink(editingTest, 'exam')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-violet-300 bg-violet-50 hover:bg-violet-100 text-violet-900 text-xs font-bold cursor-pointer transition-colors"
                              >
                                <span>Zkopírovat odkaz (Zkouška)</span>
                              </button>
                              {!isCreatingNew && (
                                <button
                                  type="button"
                                  disabled={regeneratingToken || saving}
                                  onClick={() => void handleRegenerateShareToken()}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors"
                                >
                                  <span>
                                    {regeneratingToken ? 'Generuji...' : 'Vygenerovat nový odkaz'}
                                  </span>
                                </button>
                              )}
                            </div>
                          </>
                        ) : (
                          <p className="text-xs font-semibold text-violet-800 bg-violet-50 rounded-lg px-3 py-2">
                            Tajný odkaz se vygeneruje automaticky ihned po kliknutí na{' '}
                            <strong>{isCreatingNew ? 'Vytvořit test' : 'Uložit změny'}</strong>.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Hide Results After Submission Toggle */}
              <div className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingTest.hideResultsForStudents)}
                    onChange={(e) =>
                      mutateEditingTest((prev) => ({
                        ...prev,
                        hideResultsForStudents: e.target.checked,
                      }))
                    }
                    className="mt-1 h-4 w-4 rounded border-gray-300 text-[#2B44B8] accent-[#2B44B8] cursor-pointer"
                  />
                  <div className="space-y-1">
                    <div className="text-xs sm:text-sm font-black text-gray-800">
                      Nezobrazovat výsledky po odevzdání studentům
                    </div>
                    <p className="text-[11px] sm:text-xs text-gray-500 leading-relaxed">
                      Student po odevzdání uvidí jen potvrzení o odevzdání (bez skóre, správných odpovědí, nápověd, okamžité kontroly a postupu řešení).
                      Všechny výsledky a odpovědi studentů uvidíte v sekci <strong>Výsledky studentů</strong>.
                      Jakmile tuto volbu později vypnete a uložíte test, studentům se jejich vyhodnocení automaticky zobrazí.
                    </p>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* SUB-TAB 2: PARENT CONTEXTS */}
          {editorTab === 'contexts' && (
            <CermatContextEditor
              contexts={editingTest.parentContexts}
              testIdPrefix={editingTest.id}
              onChange={(nextContexts) =>
                mutateEditingTest((prev) => ({ ...prev, parentContexts: nextContexts }))
              }
            />
          )}

          {/* SUB-TAB 3: QUESTIONS */}
          {editorTab === 'questions' && (
            <CermatQuestionEditor
              questions={editingTest.questions}
              parentContexts={editingTest.parentContexts}
              subject={editingTest.subject}
              testIdPrefix={editingTest.id}
              onChange={(nextQuestions) =>
                mutateEditingTest((prev) => ({ ...prev, questions: nextQuestions }))
              }
            />
          )}
        </div>
      ) : (
        /* SECTION 1A: LIST VIEW */
        <div className="space-y-5">
          {/* Header Card */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center">
                <SurveyBlueIcon size={24} />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-black text-gray-800">
                  Přijímačkové testy – správa
                </h2>
                <p className="text-xs sm:text-sm text-gray-500">
                  Vytvářejte, upravujte, importujte z Excelu a publikujte didaktické testy z ČJ a MA.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openNewTestEditor}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2B44B8] hover:bg-[#223799] text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer"
              >
                <span>+ Nový test</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs sm:text-sm font-bold text-gray-700 cursor-pointer"
              >
                <MaterialYellowIcon size={16} />
                <span>Šablona</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setImportFileName('');
                  setImportParseResult(null);
                  setImportModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs sm:text-sm font-bold text-gray-700 cursor-pointer"
              >
                <BookCyanIcon size={16} />
                <span>Importovat</span>
              </button>
            </div>
          </div>

          {/* Filters & Search */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-gray-200 p-3.5 shadow-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'all', label: `Vše (${tests.length})` },
                  {
                    key: 'cj',
                    label: `Český jazyk (${tests.filter((t) => t.subject === 'cj').length})`,
                  },
                  {
                    key: 'ma',
                    label: `Matematika (${tests.filter((t) => t.subject === 'ma').length})`,
                  },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSubjectFilter(item.key)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    subjectFilter === item.key
                      ? 'bg-[#2B44B8] text-white'
                      : 'bg-gray-50 text-gray-700 hover:bg-gray-100 border border-gray-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-1 min-w-[220px] max-w-sm">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Hledat podle názvu, ID nebo termínu..."
                className="w-full px-3.5 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/25 focus:border-[#2B44B8]"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="px-2.5 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-600 cursor-pointer"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          {/* Tests List */}
          {loading ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center text-sm font-bold text-gray-500">
              Načítání přijímačkových testů...
            </div>
          ) : filteredTests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 flex items-center justify-center mx-auto">
                <SurveyBlueIcon size={24} />
              </div>
              <p className="text-sm font-bold text-gray-700">
                {tests.length === 0
                  ? 'V databázi zatím nejsou žádné přijímačkové testy.'
                  : 'Zadanému filtru neodpovídá žádný test.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={openNewTestEditor}
                  className="px-4 py-2 rounded-xl bg-[#2B44B8] text-white text-xs font-bold cursor-pointer"
                >
                  + Vytvořit nový test
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-4 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-bold cursor-pointer"
                >
                  Stáhnout šablonu (.xlsx)
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTests.map((test) => {
                const visibilityMode = getTestVisibilityMode(test);
                const published = visibilityMode === 'public';
                const isLinkOnly = visibilityMode === 'link_only';
                const actualQuestions = (test.questions || []).length;
                const pointsSum = getQuestionsPointsSum(test);
                const pointsMismatch = pointsSum !== test.maxPoints;
                const isBusy = busyTestId === test.id;

                return (
                  <div
                    key={test.id}
                    className={`bg-white rounded-2xl border p-4 sm:p-5 shadow-xs transition-all ${
                      published
                        ? 'border-gray-200'
                        : isLinkOnly
                        ? 'border-violet-200 bg-violet-50/20'
                        : 'border-dashed border-gray-300 bg-gray-50/40'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Left Info */}
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                              test.subject === 'cj'
                                ? 'bg-cyan-50 text-cyan-900 border-cyan-200'
                                : 'bg-pink-50 text-[#B80053] border-pink-200'
                            }`}
                          >
                            {test.subject === 'cj' ? (
                              <BookCyanIcon size={13} />
                            ) : (
                              <BrainPinkIcon size={13} />
                            )}
                            <span>{test.subject === 'cj' ? 'Český jazyk' : 'Matematika'}</span>
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                              published
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : isLinkOnly
                                ? 'bg-violet-50 text-violet-800 border-violet-200'
                                : 'bg-gray-100 text-gray-600 border-gray-200'
                            }`}
                          >
                            {published ? (
                              <CorrectCyanIcon size={12} />
                            ) : isLinkOnly ? (
                              <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                                className="w-3 h-3"
                              >
                                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                              </svg>
                            ) : (
                              <InfoPinkIcon size={12} />
                            )}
                            <span>
                              {published
                                ? 'Publikováno (Premium)'
                                : isLinkOnly
                                ? 'Pouze přes odkaz'
                                : 'Skrytý koncept'}
                            </span>
                          </span>

                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500">
                            <CalendarBlueIcon size={13} />
                            <span>{test.termLabel}</span>
                          </span>

                          {test.hideResultsForStudents && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              Výsledky skryty studentům
                            </span>
                          )}

                          <span className="text-[11px] font-mono text-gray-400">
                            {test.id}
                          </span>
                        </div>

                        <h3 className="text-base font-black text-gray-900 leading-snug">
                          {test.title}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600">
                          <span>
                            Úlohy:{' '}
                            <strong className="text-gray-900">
                              {actualQuestions} / {test.officialQuestionCount}
                            </strong>
                          </span>
                          <span
                            className={pointsMismatch ? 'text-amber-700 font-bold' : ''}
                          >
                            Body:{' '}
                            <strong className={pointsMismatch ? 'text-amber-800' : 'text-gray-900'}>
                              {pointsSum} / {test.maxPoints} b.
                            </strong>
                            {pointsMismatch && ' (nesedí součet)'}
                          </span>
                          <span>
                            Časový limit:{' '}
                            <strong className="text-gray-900">{test.timeLimitMinutes} min</strong>
                          </span>
                          <span>
                            Podklady:{' '}
                            <strong className="text-gray-900">
                              {(test.parentContexts || []).length}
                            </strong>
                          </span>
                        </div>
                      </div>

                      {/* Right Actions */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditTestEditor(test)}
                          disabled={isBusy}
                          className="px-3.5 py-2 rounded-xl bg-[#2B44B8] hover:bg-[#223799] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          Upravit
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setResultsInitialTestId(test.id);
                            setSection('results');
                          }}
                          disabled={isBusy}
                          className="px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          Výsledky
                        </button>

                        {isLinkOnly && test.shareToken && (
                          <button
                            type="button"
                            onClick={() => void handleCopyShareLink(test, 'training')}
                            disabled={isBusy}
                            className="px-3 py-2 rounded-xl border border-violet-300 bg-violet-50 hover:bg-violet-100 text-violet-900 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Zkopírovat odkaz
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleTogglePublish(test)}
                          disabled={isBusy}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-50 ${
                            published || isLinkOnly
                              ? 'border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900'
                              : 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {published || isLinkOnly ? 'Skrýt' : 'Publikovat'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDuplicateTest(test)}
                          disabled={isBusy}
                          className="px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer disabled:opacity-50"
                        >
                          Duplikovat
                        </button>

                        <button
                          type="button"
                          onClick={() => handleExportTestExcel(test)}
                          className="px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
                        >
                          Export Excel
                        </button>

                        <button
                          type="button"
                          onClick={() => handlePrintTest(test, false)}
                          className="px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
                        >
                          Tisk zadání
                        </button>

                        <button
                          type="button"
                          onClick={() => handlePrintTest(test, true)}
                          className="px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
                        >
                          Tisk s řešením
                        </button>

                        <Link
                          to={`/testy/${test.id}?mode=training`}
                          target="_blank"
                          className="px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-[#2B44B8]"
                        >
                          Náhled →
                        </Link>

                        <button
                          type="button"
                          onClick={() => setTestToDelete(test)}
                          disabled={isBusy}
                          className="px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 cursor-pointer disabled:opacity-50"
                        >
                          Smazat
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL: Delete Confirmation */}
      {testToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => setTestToDelete(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-gray-200 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <WrongPinkIcon size={24} />
                <h3 className="text-base font-black text-gray-900">Smazat přijímačkový test?</h3>
              </div>
              <button
                type="button"
                onClick={() => setTestToDelete(null)}
                className="w-7 h-7 rounded-lg hover:bg-gray-100 text-sm font-bold text-gray-500 cursor-pointer"
              >
                ×
              </button>
            </div>
            <p className="text-sm text-gray-600 leading-relaxed">
              Opravdu chcete trvale smazat test{' '}
              <strong className="text-gray-900">„{testToDelete.title}“</strong> ({testToDelete.id})?
              Tato akce je nevratná.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTestToDelete(null)}
                className="px-4 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
              >
                Zrušit
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={busyTestId === testToDelete.id}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {busyTestId === testToDelete.id ? 'Mažu...' : 'Ano, trvale smazat'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Unsaved Changes Confirmation */}
      {confirmDiscardOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => setConfirmDiscardOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-gray-200 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              <InfoPinkIcon size={22} />
              <h3 className="text-base font-black text-gray-900">Neuložené změny</h3>
            </div>
            <p className="text-sm text-gray-600">
              V editoru testu máte neuložené změny. Pokud se vrátíte na seznam, úpravy budou zahozeny.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
              >
                Zůstat v editoru
              </button>
              <button
                type="button"
                onClick={confirmDiscardAndBack}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Zahodit změny a odejít
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Import Excel Test */}
      {importModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => setImportModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-gray-200 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <BookCyanIcon size={22} />
                <div>
                  <h3 className="text-base font-black text-gray-900">
                    Importovat test z Excelu (.xlsx)
                  </h3>
                  <p className="text-xs text-gray-500">
                    Nahrajte vyplněný soubor Excel podle šablony (listy Test, Podklady, Úlohy).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="w-7 h-7 rounded-lg hover:bg-gray-100 text-sm font-bold text-gray-500 cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-dashed border-gray-300 bg-gray-50/70 p-4">
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2B44B8] hover:bg-[#223799] text-white text-xs font-bold cursor-pointer shadow-xs">
                <BookCyanIcon size={15} />
                <span>{parsingExcel ? 'Načítám soubor...' : 'Vybrat soubor .xlsx'}</span>
                <input
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={handleExcelFileSelected}
                  disabled={parsingExcel}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
              >
                <MaterialYellowIcon size={15} />
                <span>Stáhnout šablonu (.xlsx)</span>
              </button>

              {importFileName && (
                <span className="text-xs font-bold text-gray-700 truncate max-w-[260px]">
                  Vybráno: {importFileName}
                </span>
              )}
            </div>

            {importParseResult && importParseResult.errors.length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-black text-rose-800">
                  <WrongPinkIcon size={15} />
                  <span>Chyby při čtení nebo validaci Excelu:</span>
                </div>
                <ul className="list-disc pl-5 text-xs text-rose-700 space-y-0.5">
                  {importParseResult.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {importParseResult && importParseResult.warnings.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-black text-amber-900">
                  <InfoPinkIcon size={15} />
                  <span>Upozornění:</span>
                </div>
                <ul className="list-disc pl-5 text-xs text-amber-800 space-y-0.5">
                  {importParseResult.warnings.map((warn, i) => (
                    <li key={i}>{warn}</li>
                  ))}
                </ul>
              </div>
            )}

            {importParseResult?.summary && importParseResult.test && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-black text-emerald-900">
                  <CorrectCyanIcon size={16} />
                  <span>Soubor Excel je v pořádku a připraven k importu</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-gray-700">
                  <div className="rounded-lg bg-white border border-emerald-100 px-3 py-2">
                    <div className="text-[10px] font-bold text-gray-400 uppercase">Název</div>
                    <div className="font-bold text-gray-900 truncate">{importParseResult.summary.title}</div>
                  </div>
                  <div className="rounded-lg bg-white border border-emerald-100 px-3 py-2">
                    <div className="text-[10px] font-bold text-gray-400 uppercase">Předmět</div>
                    <div className="font-bold text-gray-900">
                      {importParseResult.summary.subject === 'ma' ? 'Matematika' : 'Český jazyk'}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white border border-emerald-100 px-3 py-2">
                    <div className="text-[10px] font-bold text-gray-400 uppercase">Úlohy / Podklady</div>
                    <div className="font-bold text-gray-900">
                      {importParseResult.summary.questionsCount} úloh · {importParseResult.summary.contextsCount} podkladů
                    </div>
                  </div>
                  <div className="rounded-lg bg-white border border-emerald-100 px-3 py-2">
                    <div className="text-[10px] font-bold text-gray-400 uppercase">Celkem bodů</div>
                    <div className="font-bold text-gray-900">{importParseResult.summary.totalPoints} b.</div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
              >
                Zrušit
              </button>
              <button
                type="button"
                onClick={handleImportExcelCreate}
                disabled={importingExcel || parsingExcel || !importParseResult?.test}
                className="px-4 py-2 rounded-xl bg-[#2B44B8] hover:bg-[#223799] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {importingExcel ? 'Importuji...' : 'Importovat test'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
