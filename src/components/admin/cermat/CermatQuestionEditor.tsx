import React, { useState, useEffect } from 'react';
import type {
  CermatGeometryConstructionQuestion,
  CermatMatchingQuestion,
  CermatOpenMathStepByStepQuestion,
  CermatOptionKey,
  CermatOrderingQuestion,
  CermatParentContext,
  CermatQuestion,
  CermatQuestionBase,
  CermatQuestionType,
  CermatShortTextInputQuestion,
  CermatSingleChoiceQuestion,
  CermatSubject,
  CermatTrueFalseGroupQuestion,
} from '../../../types/cermat';
import { CermatContentRenderer } from '../../cermat/CermatContentRenderer';
import { CermatImageUploader } from './CermatImageUploader';
import {
  BookCyanIcon,
  BrainPinkIcon,
  BulbYellowIcon,
  CorrectCyanIcon,
  InfoPinkIcon,
  MaterialYellowIcon,
  StarYellowIcon,
  WrongPinkIcon,
} from '../../common/CustomIcon';

export interface CermatQuestionEditorProps {
  questions: CermatQuestion[];
  parentContexts: CermatParentContext[];
  subject: CermatSubject;
  testIdPrefix?: string;
  onChange: (next: CermatQuestion[]) => void;
}

const OPTION_KEYS: CermatOptionKey[] = ['A', 'B', 'C', 'D', 'E'];
const LETTER_KEYS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

const QUESTION_TYPE_META: Record<
  CermatQuestionType,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  single_choice: {
    label: 'Výběr jedné odpovědi (A–E)',
    shortLabel: 'A–E výběr',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  true_false_group: {
    label: 'Skupina tvrzení (ANO / NE)',
    shortLabel: 'ANO / NE',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
  },
  matching: {
    label: 'Přiřazování (A–F)',
    shortLabel: 'Přiřazování',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  ordering: {
    label: 'Seřazování bloků',
    shortLabel: 'Seřazování',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  },
  short_text_input: {
    label: 'Krátká textová / číselná odpověď',
    shortLabel: 'Krátký zápis',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  open_math_step_by_step: {
    label: 'Otevřená matematická úloha',
    shortLabel: 'Otevřená MA',
    badgeClass: 'bg-pink-50 text-[#B80053] border-pink-200',
  },
  geometry_construction: {
    label: 'Konstrukční úloha (geometrie)',
    shortLabel: 'Geometrie',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

const ALL_QUESTION_TYPES: CermatQuestionType[] = [
  'single_choice',
  'true_false_group',
  'matching',
  'ordering',
  'short_text_input',
  'open_math_step_by_step',
  'geometry_construction',
];

function createQuestionOfType(
  type: CermatQuestionType,
  base: CermatQuestionBase,
  subject: CermatSubject
): CermatQuestion {
  const numStr = base.displayNumber || String(base.number);
  switch (type) {
    case 'single_choice':
      return {
        ...base,
        type: 'single_choice',
        options: [
          { key: 'A', text: '' },
          { key: 'B', text: '' },
          { key: 'C', text: '' },
          { key: 'D', text: '' },
        ],
        correctKey: 'A',
      };
    case 'true_false_group':
      return {
        ...base,
        type: 'true_false_group',
        maxPoints: base.maxPoints < 2 ? 2 : base.maxPoints,
        statements: [
          { id: `${numStr}.1`, subNumber: `${numStr}.1`, text: '', correct: true },
          { id: `${numStr}.2`, subNumber: `${numStr}.2`, text: '', correct: false },
          { id: `${numStr}.3`, subNumber: `${numStr}.3`, text: '', correct: true },
          { id: `${numStr}.4`, subNumber: `${numStr}.4`, text: '', correct: false },
        ],
        scoringRules: {
          pointsByCorrectCount: { 4: 2, 3: 1 },
        },
      };
    case 'matching':
      return {
        ...base,
        type: 'matching',
        maxPoints: base.maxPoints < 3 ? 3 : base.maxPoints,
        allowDuplicateChoices: false,
        pointsPerCorrect: 1,
        choices: [
          { key: 'A', text: '' },
          { key: 'B', text: '' },
          { key: 'C', text: '' },
          { key: 'D', text: '' },
          { key: 'E', text: '' },
        ],
        items: [
          { id: `${numStr}.1`, subNumber: `${numStr}.1`, prompt: '', correctChoiceKey: 'A' },
          { id: `${numStr}.2`, subNumber: `${numStr}.2`, prompt: '', correctChoiceKey: 'B' },
          { id: `${numStr}.3`, subNumber: `${numStr}.3`, prompt: '', correctChoiceKey: 'C' },
        ],
      };
    case 'ordering':
      return {
        ...base,
        type: 'ordering',
        maxPoints: base.maxPoints < 3 ? 3 : base.maxPoints,
        blocks: [
          { key: 'A', text: '' },
          { key: 'B', text: '' },
          { key: 'C', text: '' },
          { key: 'D', text: '' },
        ],
        correctOrder: ['A', 'B', 'C', 'D'],
        scoringRules: {
          fullPoints: 3,
          adjacentPairPoints: { 3: 3, 2: 2, 1: 1 },
        },
      };
    case 'short_text_input':
      return {
        ...base,
        type: 'short_text_input',
        unorderedSet: false,
        showMathToolbar: subject === 'ma',
        scoringRules: { pointsPerCorrect: 1 },
        fields: [
          {
            id: `${numStr}.1`,
            subNumber: `${numStr}.1`,
            label: 'Odpověď',
            placeholder: subject === 'ma' ? 'zadejte hodnotu' : 'zadejte text',
            acceptedAnswers: [''],
            caseSensitive: false,
            evaluationMode: subject === 'ma' ? 'math' : 'text',
          },
        ],
      };
    case 'open_math_step_by_step':
      return {
        ...base,
        type: 'open_math_step_by_step',
        maxPoints: base.maxPoints < 2 ? 2 : base.maxPoints,
        allowNotesWorkspace: true,
        scoringRules: {
          pointsPerResultField: 2,
          allRequiredForFullPoints: true,
        },
        resultFields: [
          {
            id: `${numStr}-res-1`,
            label: 'Výsledek',
            unit: '',
            evaluationMode: 'math',
            acceptedAnswers: [''],
          },
        ],
        intermediateChecks: [],
      };
    case 'geometry_construction':
      return {
        ...base,
        type: 'geometry_construction',
        maxPoints: base.maxPoints < 2 ? 2 : base.maxPoints,
        printableDiagramSvg: '',
        solutionDiagramSvg: '',
        selfAssessmentRubric: [
          { id: `${numStr}-rub-1`, criterion: 'Správná konstrukce pomocných bodů a přímek', points: 1 },
          { id: `${numStr}-rub-2`, criterion: 'Správně vyznačený a označený výsledný útvar', points: 1 },
        ],
      };
  }
}

function extractQuestionBase(q: CermatQuestion): CermatQuestionBase {
  return {
    id: q.id,
    number: q.number,
    displayNumber: q.displayNumber,
    parentContextId: q.parentContextId,
    prompt: q.prompt,
    svgMarkup: q.svgMarkup,
    imageUrl: q.imageUrl,
    imageCaption: q.imageCaption,
    isIllustrativeImage: q.isIllustrativeImage,
    maxPoints: q.maxPoints,
    topic: q.topic,
    hint: q.hint,
    solutionSteps: [...(q.solutionSteps || [])],
    solutionSummary: q.solutionSummary,
  };
}

function parseLinesToAcceptedAnswers(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function formatAcceptedAnswersToLines(arr?: string[]): string {
  return Array.isArray(arr) ? arr.join('\n') : '';
}

function parseNumberOrUndefined(raw: string): number | undefined {
  if (raw.trim() === '') return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function sortNumericEntries(record?: Record<number, number>): Array<[number, number]> {
  if (!record) return [];
  return Object.entries(record)
    .map(([k, v]) => [Number(k), Number(v)] as [number, number])
    .filter(([k, v]) => Number.isFinite(k) && Number.isFinite(v))
    .sort((a, b) => b[0] - a[0]);
}

export const CermatQuestionEditor: React.FC<CermatQuestionEditorProps> = ({
  questions,
  parentContexts,
  subject,
  testIdPrefix = 'test',
  onChange,
}) => {
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [showPromptPreview, setShowPromptPreview] = useState(true);
  const [showMediaPanel, setShowMediaPanel] = useState(false);
  const [showSolutionPreview, setShowSolutionPreview] = useState(true);
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState<number | null>(null);

  useEffect(() => {
    if (questions.length === 0) {
      setSelectedIndex(0);
    } else if (selectedIndex >= questions.length) {
      setSelectedIndex(questions.length - 1);
    }
  }, [questions.length, selectedIndex]);

  const currentQuestion = questions[selectedIndex] || null;

  useEffect(() => {
    if (!currentQuestion) return;
    const hasMedia = Boolean(
      currentQuestion.svgMarkup || currentQuestion.imageUrl || currentQuestion.imageCaption
    );
    setShowMediaPanel(hasMedia);
  }, [currentQuestion?.id]);

  const updateCurrentQuestion = (updater: (q: CermatQuestion) => CermatQuestion) => {
    if (!currentQuestion) return;
    const next = questions.map((q, idx) => (idx === selectedIndex ? updater(q) : q));
    onChange(next);
  };

  const handleAddQuestion = (type: CermatQuestionType) => {
    const prefix = testIdPrefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || subject;
    const nextNumber = questions.length + 1;
    const existingIds = new Set(questions.map((q) => q.id));
    let idCounter = nextNumber;
    let id = `${prefix}-q${idCounter}`;
    while (existingIds.has(id)) {
      idCounter += 1;
      id = `${prefix}-q${idCounter}`;
    }

    const base: CermatQuestionBase = {
      id,
      number: nextNumber,
      displayNumber: String(nextNumber),
      prompt: '',
      maxPoints: 1,
      topic: '',
      solutionSteps: [''],
    };

    const newQ = createQuestionOfType(type, base, subject);
    const next = [...questions, newQ];
    onChange(next);
    setSelectedIndex(next.length - 1);
    setAddMenuOpen(false);
  };

  const handleDuplicateQuestion = (index: number) => {
    const src = questions[index];
    const existingIds = new Set(questions.map((q) => q.id));
    let suffix = 2;
    let nextId = `${src.id}-kopie`;
    while (existingIds.has(nextId)) {
      nextId = `${src.id}-kopie-${suffix}`;
      suffix += 1;
    }
    const clone: CermatQuestion = JSON.parse(JSON.stringify(src));
    clone.id = nextId;
    const next = [...questions];
    next.splice(index + 1, 0, clone);
    const renumbered = next.map((q, i) => ({
      ...q,
      number: i + 1,
      displayNumber: /^\d+$/.test(q.displayNumber) ? String(i + 1) : q.displayNumber,
    }));
    onChange(renumbered);
    setSelectedIndex(index + 1);
  };

  const handleMoveQuestion = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= questions.length) return;
    const next = [...questions];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    const renumbered = next.map((q, i) => ({
      ...q,
      number: i + 1,
      displayNumber: /^\d+$/.test(q.displayNumber) ? String(i + 1) : q.displayNumber,
    }));
    onChange(renumbered);
    if (selectedIndex === index) {
      setSelectedIndex(target);
    } else if (selectedIndex === target) {
      setSelectedIndex(index);
    }
  };

  const handleDeleteQuestion = (index: number) => {
    const next = questions
      .filter((_, idx) => idx !== index)
      .map((q, i) => ({
        ...q,
        number: i + 1,
        displayNumber: /^\d+$/.test(q.displayNumber) ? String(i + 1) : q.displayNumber,
      }));
    onChange(next);
    setConfirmDeleteIdx(null);
    if (selectedIndex >= next.length) {
      setSelectedIndex(Math.max(0, next.length - 1));
    }
  };

  const handleChangeQuestionType = (nextType: CermatQuestionType) => {
    if (!currentQuestion || currentQuestion.type === nextType) return;
    const base = extractQuestionBase(currentQuestion);
    const converted = createQuestionOfType(nextType, base, subject);
    updateCurrentQuestion(() => converted);
  };

  const totalPoints = questions.reduce((sum, q) => sum + (Number(q.maxPoints) || 0), 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-5 items-start">
      {/* LEFT PANEL: Question List & Add Picker */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden lg:sticky lg:top-24">
        <div className="p-3.5 border-b border-gray-100 bg-gray-50/80 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BrainPinkIcon size={18} />
              <span className="text-sm font-black text-gray-800">
                Úlohy ({questions.length})
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-xs font-black text-[#2B44B8]">
              {totalPoints} b.
            </span>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setAddMenuOpen((prev) => !prev)}
              className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#2B44B8] hover:bg-[#223799] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <span>+ Přidat úlohu</span>
              <span>{addMenuOpen ? '▴' : '▾'}</span>
            </button>

            {addMenuOpen && (
              <div className="mt-2 rounded-xl border border-gray-200 bg-white shadow-lg p-1.5 space-y-1 z-30">
                {ALL_QUESTION_TYPES.map((typeKey) => {
                  const meta = QUESTION_TYPE_META[typeKey];
                  return (
                    <button
                      key={typeKey}
                      type="button"
                      onClick={() => handleAddQuestion(typeKey)}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-gray-50 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-xs font-bold text-gray-800">{meta.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${meta.badgeClass}`}
                      >
                        {meta.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Questions Scrollable List */}
        {questions.length === 0 ? (
          <div className="p-6 text-center text-xs text-gray-500">
            Zatím žádné úlohy. Klikněte na „+ Přidat úlohu“.
          </div>
        ) : (
          <div className="max-h-[65vh] overflow-y-auto divide-y divide-gray-100">
            {questions.map((q, idx) => {
              const isSelected = idx === selectedIndex;
              const meta = QUESTION_TYPE_META[q.type];
              const cleanPrompt = (q.prompt || '')
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();

              return (
                <div
                  key={`${q.id}-${idx}`}
                  className={`p-3 transition-colors ${
                    isSelected
                      ? 'bg-[#2B44B8]/8 border-l-4 border-l-[#2B44B8]'
                      : 'hover:bg-gray-50 border-l-4 border-l-transparent'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedIndex(idx)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-black text-gray-900">
                          Úloha {q.displayNumber || idx + 1}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.shortLabel}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-gray-100 text-[10px] font-bold text-gray-700">
                          {q.maxPoints} b.
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500 truncate mt-1">
                        {cleanPrompt || 'Bez textu zadání...'}
                      </p>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMoveQuestion(idx, -1)}
                        disabled={idx === 0}
                        title="Posunout nahoru"
                        className="w-6 h-6 rounded border border-gray-200 bg-white text-[11px] font-bold text-gray-600 hover:bg-gray-100 disabled:opacity-35 cursor-pointer"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveQuestion(idx, 1)}
                        disabled={idx === questions.length - 1}
                        title="Posunout dolů"
                        className="w-6 h-6 rounded border border-gray-200 bg-white text-[11px] font-bold text-gray-600 hover:bg-gray-100 disabled:opacity-35 cursor-pointer"
                      >
                        ↓
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* RIGHT PANEL: Detail Editor */}
      {!currentQuestion ? (
        <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-pink-50 flex items-center justify-center mx-auto">
            <BrainPinkIcon size={24} />
          </div>
          <p className="text-sm font-bold text-gray-700">
            Vyberte úlohu vlevo nebo přidejte novou úlohu do testu.
          </p>
          <button
            type="button"
            onClick={() => handleAddQuestion('single_choice')}
            className="px-4 py-2 rounded-xl bg-[#2B44B8] text-white text-xs font-bold cursor-pointer"
          >
            + Přidat první úlohu
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Question Action Header */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="px-3 py-1 rounded-xl bg-[#2B44B8] text-white text-sm font-black">
                Úloha {currentQuestion.displayNumber || selectedIndex + 1}
              </span>
              <span
                className={`px-2.5 py-1 rounded-xl border text-xs font-bold ${
                  QUESTION_TYPE_META[currentQuestion.type].badgeClass
                }`}
              >
                {QUESTION_TYPE_META[currentQuestion.type].label}
              </span>
              <span className="text-xs font-mono text-gray-400">
                #{currentQuestion.id}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleDuplicateQuestion(selectedIndex)}
                className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
              >
                Duplikovat úlohu
              </button>
              {confirmDeleteIdx === selectedIndex ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleDeleteQuestion(selectedIndex)}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
                  >
                    Potvrdit smazání
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteIdx(null)}
                    className="px-2 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-600 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteIdx(selectedIndex)}
                  className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 cursor-pointer"
                >
                  Smazat úlohu
                </button>
              )}
            </div>
          </div>

          {/* Common Metadata & Prompt */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b border-gray-100 pb-2.5">
              <MaterialYellowIcon size={18} />
              <h4 className="text-sm font-black text-gray-800">Základní nastavení a zadání úlohy</h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Číslo zobrazení
                </label>
                <input
                  type="text"
                  value={currentQuestion.displayNumber}
                  onChange={(e) =>
                    updateCurrentQuestion((q) => ({ ...q, displayNumber: e.target.value }))
                  }
                  placeholder="např. 1"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Max. počet bodů
                </label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={1}
                  value={currentQuestion.maxPoints}
                  onChange={(e) =>
                    updateCurrentQuestion((q) => ({
                      ...q,
                      maxPoints: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm font-bold"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Typ úlohy (CERMAT formát)
                </label>
                <select
                  value={currentQuestion.type}
                  onChange={(e) => handleChangeQuestionType(e.target.value as CermatQuestionType)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white"
                >
                  {ALL_QUESTION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {QUESTION_TYPE_META[t].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Výchozí podklad (volitelné)
                </label>
                <select
                  value={currentQuestion.parentContextId || ''}
                  onChange={(e) =>
                    updateCurrentQuestion((q) => ({
                      ...q,
                      parentContextId: e.target.value || undefined,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm bg-white"
                >
                  <option value="">— Žádný podklad —</option>
                  {parentContexts.map((ctx) => (
                    <option key={ctx.id} value={ctx.id}>
                      {ctx.label} ({ctx.id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Téma / oblast (volitelné)
                </label>
                <input
                  type="text"
                  value={currentQuestion.topic || ''}
                  onChange={(e) =>
                    updateCurrentQuestion((q) => ({
                      ...q,
                      topic: e.target.value || undefined,
                    }))
                  }
                  placeholder="např. Pravopis, Zlomky, Rovnice"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  ID úlohy
                </label>
                <input
                  type="text"
                  value={currentQuestion.id}
                  onChange={(e) =>
                    updateCurrentQuestion((q) => ({ ...q, id: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono"
                />
              </div>
            </div>

            {/* Optional Training-only Hint */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-gray-700">
                Nápověda pro Tréninkový režim (volitelné, podporuje KaTeX $...$)
              </label>
              <textarea
                rows={2}
                value={currentQuestion.hint || ''}
                onChange={(e) =>
                  updateCurrentQuestion((q) => ({
                    ...q,
                    hint: e.target.value.trim().length > 0 ? e.target.value : undefined,
                  }))
                }
                placeholder="Ponechte prázdné, pokud úloha nemá nápovědu. V testu se zobrazí jen v Tréninkovém režimu po kliknutí na „Zobrazit nápovědu“."
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
              />
              {currentQuestion.hint && currentQuestion.hint.trim().length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-xs">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 mb-1">
                    Náhled nápovědy (jen Tréninkový režim)
                  </div>
                  <CermatContentRenderer text={currentQuestion.hint} />
                </div>
              )}
            </div>

            {/* Prompt textarea + live preview */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-gray-700">
                  Zadání úlohy (podporuje KaTeX $...$, $$...$$ i HTML &lt;strong&gt;, &lt;u&gt;)
                </label>
                <button
                  type="button"
                  onClick={() => setShowPromptPreview((p) => !p)}
                  className="text-xs font-bold text-[#2B44B8] hover:underline cursor-pointer"
                >
                  {showPromptPreview ? 'Skrýt živý náhled ▴' : 'Zobrazit živý náhled ▾'}
                </button>
              </div>
              <textarea
                rows={4}
                value={currentQuestion.prompt}
                onChange={(e) =>
                  updateCurrentQuestion((q) => ({ ...q, prompt: e.target.value }))
                }
                placeholder="Zadejte přesné znění úlohy..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/25 focus:border-[#2B44B8]"
              />
              {showPromptPreview && currentQuestion.prompt.trim().length > 0 && (
                <div className="rounded-xl border border-[#E5DDD0] bg-[#FAF6EE]/70 p-3.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                    Náhled zadání
                  </div>
                  <CermatContentRenderer text={currentQuestion.prompt} />
                </div>
              )}
            </div>

            {/* Optional visual / diagram section */}
            <div className="rounded-xl border border-gray-200 bg-gray-50/50 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowMediaPanel((p) => !p)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-bold text-gray-700 hover:bg-gray-100/70 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <StarYellowIcon size={15} />
                  <span>Obrázek nebo náčrtek k úloze (volitelné)</span>
                  {(currentQuestion.svgMarkup || currentQuestion.imageUrl) && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] text-emerald-700">
                      Připojeno
                    </span>
                  )}
                </span>
                <span>{showMediaPanel ? '▴' : '▾'}</span>
              </button>

              {showMediaPanel && (
                <div className="p-3.5 border-t border-gray-200 space-y-3 bg-white">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
                    <CermatImageUploader
                      value={currentQuestion.imageUrl}
                      scope="question"
                      itemId={currentQuestion.id}
                      label="Fotka / obrázek k úloze (volitelné)"
                      onChange={(nextUrl) =>
                        updateCurrentQuestion((q) => ({
                          ...q,
                          imageUrl: nextUrl,
                        }))
                      }
                    />
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        Popisek obrázku
                      </label>
                      <input
                        type="text"
                        value={currentQuestion.imageCaption || ''}
                        onChange={(e) =>
                          updateCurrentQuestion((q) => ({
                            ...q,
                            imageCaption: e.target.value || undefined,
                          }))
                        }
                        placeholder="např. Schéma trojúhelníku ABC"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Kód náčrtku (SVG) – bez tagu &lt;style&gt; a skriptů
                    </label>
                    <textarea
                      rows={4}
                      value={currentQuestion.svgMarkup || ''}
                      onChange={(e) =>
                        updateCurrentQuestion((q) => ({
                          ...q,
                          svgMarkup: e.target.value || undefined,
                        }))
                      }
                      placeholder='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 220">...</svg>'
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono"
                    />
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(currentQuestion.isIllustrativeImage)}
                      onChange={(e) =>
                        updateCurrentQuestion((q) => ({
                          ...q,
                          isIllustrativeImage: e.target.checked,
                        }))
                      }
                    />
                    <span>Obrázek je pouze ilustrativní</span>
                  </label>

                  {(currentQuestion.svgMarkup || currentQuestion.imageUrl) && (
                    <div className="rounded-xl border border-[#E5DDD0] bg-[#FAF6EE]/60 p-3">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                        Náhled obrázku / náčrtku
                      </div>
                      <CermatContentRenderer
                        svgMarkup={currentQuestion.svgMarkup}
                        imageUrl={currentQuestion.imageUrl}
                        imageCaption={currentQuestion.imageCaption}
                        isIllustrativeImage={currentQuestion.isIllustrativeImage}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* TYPE-SPECIFIC STRUCTURED EDITOR */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b border-gray-100 pb-2.5">
              <BookCyanIcon size={18} />
              <h4 className="text-sm font-black text-gray-800">
                Obsah a bodování – {QUESTION_TYPE_META[currentQuestion.type].label}
              </h4>
            </div>

            {currentQuestion.type === 'single_choice' && (
              <SingleChoiceEditor
                question={currentQuestion}
                onChange={(next) => updateCurrentQuestion(() => next)}
              />
            )}

            {currentQuestion.type === 'true_false_group' && (
              <TrueFalseGroupEditor
                question={currentQuestion}
                onChange={(next) => updateCurrentQuestion(() => next)}
              />
            )}

            {currentQuestion.type === 'matching' && (
              <MatchingEditor
                question={currentQuestion}
                onChange={(next) => updateCurrentQuestion(() => next)}
              />
            )}

            {currentQuestion.type === 'ordering' && (
              <OrderingEditor
                question={currentQuestion}
                onChange={(next) => updateCurrentQuestion(() => next)}
              />
            )}

            {currentQuestion.type === 'short_text_input' && (
              <ShortTextInputEditor
                question={currentQuestion}
                onChange={(next) => updateCurrentQuestion(() => next)}
              />
            )}

            {currentQuestion.type === 'open_math_step_by_step' && (
              <OpenMathEditor
                question={currentQuestion}
                onChange={(next) => updateCurrentQuestion(() => next)}
              />
            )}

            {currentQuestion.type === 'geometry_construction' && (
              <GeometryConstructionEditor
                question={currentQuestion}
                onChange={(next) => updateCurrentQuestion(() => next)}
              />
            )}
          </div>

          {/* SOLUTION & EXPLANATION */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
              <div className="flex items-center gap-2">
                <BulbYellowIcon size={18} />
                <h4 className="text-sm font-black text-gray-800">
                  Řešení a postup ({(currentQuestion.solutionSteps || []).length} kroků)
                </h4>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSolutionPreview((p) => !p)}
                  className="text-xs font-bold text-[#2B44B8] hover:underline cursor-pointer"
                >
                  {showSolutionPreview ? 'Skrýt náhled řešení ▴' : 'Zobrazit náhled řešení ▾'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateCurrentQuestion((q) => ({
                      ...q,
                      solutionSteps: [...(q.solutionSteps || []), ''],
                    }))
                  }
                  className="px-3 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-bold text-amber-900 cursor-pointer"
                >
                  + Přidat krok řešení
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Stručné shrnutí výsledku (volitelné)
              </label>
              <input
                type="text"
                value={currentQuestion.solutionSummary || ''}
                onChange={(e) =>
                  updateCurrentQuestion((q) => ({
                    ...q,
                    solutionSummary: e.target.value || undefined,
                  }))
                }
                placeholder="např. Správná odpověď je B (305 litrů)."
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
              />
            </div>

            <div className="space-y-3">
              {(currentQuestion.solutionSteps || []).map((step, sIdx) => (
                <div
                  key={sIdx}
                  className="rounded-xl border border-gray-200 bg-gray-50/50 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-gray-700">Krok {sIdx + 1}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (sIdx === 0) return;
                          updateCurrentQuestion((q) => {
                            const steps = [...q.solutionSteps];
                            const [m] = steps.splice(sIdx, 1);
                            steps.splice(sIdx - 1, 0, m);
                            return { ...q, solutionSteps: steps };
                          });
                        }}
                        disabled={sIdx === 0}
                        className="w-6 h-6 rounded border border-gray-200 bg-white text-xs font-bold text-gray-600 disabled:opacity-40 cursor-pointer"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (sIdx === currentQuestion.solutionSteps.length - 1) return;
                          updateCurrentQuestion((q) => {
                            const steps = [...q.solutionSteps];
                            const [m] = steps.splice(sIdx, 1);
                            steps.splice(sIdx + 1, 0, m);
                            return { ...q, solutionSteps: steps };
                          });
                        }}
                        disabled={sIdx === currentQuestion.solutionSteps.length - 1}
                        className="w-6 h-6 rounded border border-gray-200 bg-white text-xs font-bold text-gray-600 disabled:opacity-40 cursor-pointer"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateCurrentQuestion((q) => ({
                            ...q,
                            solutionSteps: q.solutionSteps.filter((_, i) => i !== sIdx),
                          }))
                        }
                        className="w-6 h-6 rounded border border-rose-200 bg-rose-50 text-xs font-black text-rose-700 cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={step}
                    onChange={(e) =>
                      updateCurrentQuestion((q) => ({
                        ...q,
                        solutionSteps: q.solutionSteps.map((s, i) =>
                          i === sIdx ? e.target.value : s
                        ),
                      }))
                    }
                    placeholder="Popište krok řešení (podporuje KaTeX $...$)..."
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm"
                  />
                  {showSolutionPreview && step.trim().length > 0 && (
                    <div className="rounded-lg bg-[#FAF6EE] border border-[#E5DDD0] px-3 py-2 text-xs">
                      <CermatContentRenderer text={step} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// 1. Single Choice (A–E)
// ---------------------------------------------------------------------------

const SingleChoiceEditor: React.FC<{
  question: CermatSingleChoiceQuestion;
  onChange: (next: CermatSingleChoiceQuestion) => void;
}> = ({ question, onChange }) => {
  const canAdd = question.options.length < OPTION_KEYS.length;

  const handleAddOption = () => {
    const used = new Set(question.options.map((o) => o.key));
    const nextKey = OPTION_KEYS.find((k) => !used.has(k));
    if (!nextKey) return;
    onChange({
      ...question,
      options: [...question.options, { key: nextKey, text: '' }],
    });
  };

  const handleRemoveOption = (idx: number) => {
    if (question.options.length <= 2) return;
    const removed = question.options[idx];
    const nextOptions = question.options.filter((_, i) => i !== idx);
    const nextCorrect =
      question.correctKey === removed.key ? nextOptions[0].key : question.correctKey;
    onChange({ ...question, options: nextOptions, correctKey: nextCorrect });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-gray-500">
          Vyberte jednu správnou možnost kliknutím na písmeno nebo přepínač.
        </span>
        {canAdd && (
          <button
            type="button"
            onClick={handleAddOption}
            className="px-3 py-1 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs font-bold text-[#2B44B8] cursor-pointer"
          >
            + Přidat možnost
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        {question.options.map((opt, idx) => {
          const isCorrect = question.correctKey === opt.key;
          return (
            <div
              key={`${opt.key}-${idx}`}
              className={`rounded-xl border p-3 space-y-2 transition-colors ${
                isCorrect
                  ? 'border-cyan-300 bg-cyan-50/40'
                  : 'border-gray-200 bg-gray-50/40'
              }`}
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChange({ ...question, correctKey: opt.key })}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-black border cursor-pointer shrink-0 ${
                    isCorrect
                      ? 'bg-[#2B44B8] text-white border-[#2B44B8]'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  {isCorrect && <CorrectCyanIcon size={14} />}
                  <span>{opt.key}</span>
                </button>

                <input
                  type="text"
                  value={opt.text}
                  onChange={(e) =>
                    onChange({
                      ...question,
                      options: question.options.map((o, i) =>
                        i === idx ? { ...o, text: e.target.value } : o
                      ),
                    })
                  }
                  placeholder={`Text možnosti ${opt.key} (podporuje KaTeX $...$)...`}
                  className="flex-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-sm"
                />

                {question.options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveOption(idx)}
                    title="Odstranit možnost"
                    className="w-7 h-7 rounded-lg border border-rose-200 bg-rose-50 text-xs font-black text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
                  >
                    ×
                  </button>
                )}
              </div>

              {/[<$]/.test(opt.text) && (
                <div className="pl-12 text-xs text-gray-700">
                  <span className="text-[10px] font-bold uppercase text-gray-400 mr-2">Náhled:</span>
                  <CermatContentRenderer text={opt.text} inline />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 2. True / False Group (ANO / NE)
// ---------------------------------------------------------------------------

const TrueFalseGroupEditor: React.FC<{
  question: CermatTrueFalseGroupQuestion;
  onChange: (next: CermatTrueFalseGroupQuestion) => void;
}> = ({ question, onChange }) => {
  const scoringEntries = sortNumericEntries(question.scoringRules?.pointsByCorrectCount);

  const handleAddStatement = () => {
    const nextIdx = question.statements.length + 1;
    const subNum = `${question.displayNumber || question.number}.${nextIdx}`;
    onChange({
      ...question,
      statements: [
        ...question.statements,
        { id: subNum, subNumber: subNum, text: '', correct: true },
      ],
    });
  };

  const updateScoringRecord = (nextRecord: Record<number, number>) => {
    onChange({
      ...question,
      scoringRules: {
        ...question.scoringRules,
        pointsByCorrectCount: nextRecord,
      },
    });
  };

  const handleAddScoringRow = () => {
    const current = { ...(question.scoringRules?.pointsByCorrectCount || {}) };
    let candidate = question.statements.length;
    while (candidate > 0 && current[candidate] !== undefined) {
      candidate -= 1;
    }
    if (candidate <= 0) candidate = question.statements.length + 1;
    current[candidate] = 1;
    updateScoringRecord(current);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-gray-700">
            Jednotlivá tvrzení ({question.statements.length})
          </span>
          <button
            type="button"
            onClick={handleAddStatement}
            className="px-3 py-1 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-200 text-xs font-bold text-purple-800 cursor-pointer"
          >
            + Přidat tvrzení
          </button>
        </div>

        {question.statements.map((st, idx) => (
          <div
            key={`${st.id}-${idx}`}
            className="rounded-xl border border-gray-200 bg-gray-50/40 p-3 space-y-2"
          >
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <input
                type="text"
                value={st.subNumber}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange({
                    ...question,
                    statements: question.statements.map((s, i) =>
                      i === idx ? { ...s, subNumber: val, id: val || s.id } : s
                    ),
                  });
                }}
                placeholder="4.1"
                className="w-16 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold text-center"
              />
              <input
                type="text"
                value={st.text}
                onChange={(e) =>
                  onChange({
                    ...question,
                    statements: question.statements.map((s, i) =>
                      i === idx ? { ...s, text: e.target.value } : s
                    ),
                  })
                }
                placeholder="Znění tvrzení..."
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-sm"
              />
              <div className="flex items-center rounded-lg border border-gray-200 bg-white p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...question,
                      statements: question.statements.map((s, i) =>
                        i === idx ? { ...s, correct: true } : s
                      ),
                    })
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-black cursor-pointer ${
                    st.correct ? 'bg-cyan-600 text-white' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {st.correct && <CorrectCyanIcon size={12} />}
                  <span>A</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...question,
                      statements: question.statements.map((s, i) =>
                        i === idx ? { ...s, correct: false } : s
                      ),
                    })
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-black cursor-pointer ${
                    !st.correct ? 'bg-[#B80053] text-white' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {!st.correct && <WrongPinkIcon size={12} />}
                  <span>N</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...question,
                    statements: question.statements.filter((_, i) => i !== idx),
                  })
                }
                className="w-7 h-7 rounded-lg border border-rose-200 bg-rose-50 text-xs font-black text-rose-700 cursor-pointer shrink-0"
              >
                ×
              </button>
            </div>
            {/[<$]/.test(st.text) && (
              <div className="text-xs text-gray-700 pl-2">
                <CermatContentRenderer text={st.text} inline />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Threshold scoring grid */}
      <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold text-gray-800">
              Bodovací tabulka podle počtu správných tvrzení
            </span>
            <p className="text-[11px] text-gray-500">
              Např. 4 správně → 2 body, 3 správně → 1 bod.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddScoringRow}
            className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 text-xs font-bold text-[#2B44B8] cursor-pointer"
          >
            + Přidat práh
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {scoringEntries.map(([count, pts]) => (
            <div
              key={count}
              className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5"
            >
              <input
                type="number"
                min={0}
                max={20}
                value={count}
                onChange={(e) => {
                  const newCount = Number(e.target.value);
                  if (!Number.isFinite(newCount)) return;
                  const next = { ...(question.scoringRules?.pointsByCorrectCount || {}) };
                  delete next[count];
                  next[newCount] = pts;
                  updateScoringRecord(next);
                }}
                className="w-12 px-1.5 py-1 rounded border border-gray-200 text-xs font-bold text-center"
              />
              <span className="text-[11px] text-gray-500">správně →</span>
              <input
                type="number"
                min={0}
                max={20}
                value={pts}
                onChange={(e) => {
                  const next = { ...(question.scoringRules?.pointsByCorrectCount || {}) };
                  next[count] = Math.max(0, Number(e.target.value) || 0);
                  updateScoringRecord(next);
                }}
                className="w-12 px-1.5 py-1 rounded border border-gray-200 text-xs font-bold text-center"
              />
              <span className="text-[11px] font-bold text-gray-700">b.</span>
              <button
                type="button"
                onClick={() => {
                  const next = { ...(question.scoringRules?.pointsByCorrectCount || {}) };
                  delete next[count];
                  updateScoringRecord(next);
                }}
                className="ml-auto text-rose-600 font-black text-xs px-1 cursor-pointer"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 3. Matching (A–F)
// ---------------------------------------------------------------------------

const MatchingEditor: React.FC<{
  question: CermatMatchingQuestion;
  onChange: (next: CermatMatchingQuestion) => void;
}> = ({ question, onChange }) => {
  const handleAddChoice = () => {
    const used = new Set(question.choices.map((c) => c.key));
    const nextKey = LETTER_KEYS.find((k) => !used.has(k)) || `M${question.choices.length + 1}`;
    onChange({
      ...question,
      choices: [...question.choices, { key: nextKey, text: '' }],
    });
  };

  const handleAddItem = () => {
    const nextIdx = question.items.length + 1;
    const subNum = `${question.displayNumber || question.number}.${nextIdx}`;
    const defaultKey = question.choices[0]?.key || 'A';
    onChange({
      ...question,
      items: [
        ...question.items,
        { id: subNum, subNumber: subNum, prompt: '', correctChoiceKey: defaultKey },
      ],
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-gray-200 bg-gray-50/50 p-3">
        <label className="inline-flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
          <input
            type="checkbox"
            checked={question.allowDuplicateChoices}
            onChange={(e) =>
              onChange({ ...question, allowDuplicateChoices: e.target.checked })
            }
          />
          <span>Povolit opakované použití stejné možnosti</span>
        </label>
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-gray-700">Body za správnou dvojici:</label>
          <input
            type="number"
            min={0}
            max={10}
            step={0.5}
            value={question.pointsPerCorrect ?? 1}
            onChange={(e) =>
              onChange({
                ...question,
                pointsPerCorrect: Math.max(0, Number(e.target.value) || 0),
              })
            }
            className="w-16 px-2 py-1 rounded-lg border border-gray-200 bg-white text-xs font-bold text-center"
          />
        </div>
      </div>

      {/* Choices Bank */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-gray-800">
            Nabídka možností ({question.choices.length})
          </span>
          <button
            type="button"
            onClick={handleAddChoice}
            className="px-3 py-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-bold text-indigo-800 cursor-pointer"
          >
            + Přidat možnost
          </button>
        </div>

        <div className="space-y-2">
          {question.choices.map((ch, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                value={ch.key}
                onChange={(e) =>
                  onChange({
                    ...question,
                    choices: question.choices.map((c, i) =>
                      i === idx ? { ...c, key: e.target.value } : c
                    ),
                  })
                }
                className="w-12 px-2 py-1.5 rounded-lg border border-gray-200 text-xs font-black text-center uppercase"
              />
              <input
                type="text"
                value={ch.text}
                onChange={(e) =>
                  onChange({
                    ...question,
                    choices: question.choices.map((c, i) =>
                      i === idx ? { ...c, text: e.target.value } : c
                    ),
                  })
                }
                placeholder={`Text nabídky ${ch.key}...`}
                className="flex-1 px-3 py-1.5 rounded-lg border border-gray-200 text-sm"
              />
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...question,
                    choices: question.choices.filter((_, i) => i !== idx),
                  })
                }
                className="w-7 h-7 rounded-lg border border-rose-200 bg-rose-50 text-xs font-black text-rose-700 cursor-pointer"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Sub-items */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-gray-800">
            Přiřazované podúlohy ({question.items.length})
          </span>
          <button
            type="button"
            onClick={handleAddItem}
            className="px-3 py-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-bold text-indigo-800 cursor-pointer"
          >
            + Přidat podúlohu
          </button>
        </div>

        <div className="space-y-2">
          {question.items.map((item, idx) => (
            <div
              key={`${item.id}-${idx}`}
              className="rounded-xl border border-gray-200 bg-gray-50/40 p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2"
            >
              <input
                type="text"
                value={item.subNumber}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange({
                    ...question,
                    items: question.items.map((it, i) =>
                      i === idx ? { ...it, subNumber: val, id: val || it.id } : it
                    ),
                  });
                }}
                placeholder="15.1"
                className="w-16 px-2 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold text-center"
              />
              <input
                type="text"
                value={item.prompt}
                onChange={(e) =>
                  onChange({
                    ...question,
                    items: question.items.map((it, i) =>
                      i === idx ? { ...it, prompt: e.target.value } : it
                    ),
                  })
                }
                placeholder="Zadání podúlohy (podporuje KaTeX $...$)..."
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-sm"
              />
              <select
                value={item.correctChoiceKey}
                onChange={(e) =>
                  onChange({
                    ...question,
                    items: question.items.map((it, i) =>
                      i === idx ? { ...it, correctChoiceKey: e.target.value } : it
                    ),
                  })
                }
                className="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-black text-indigo-900"
              >
                {question.choices.map((ch) => (
                  <option key={ch.key} value={ch.key}>
                    Správně: {ch.key}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...question,
                    items: question.items.filter((_, i) => i !== idx),
                  })
                }
                className="w-7 h-7 rounded-lg border border-rose-200 bg-rose-50 text-xs font-black text-rose-700 cursor-pointer shrink-0"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 4. Ordering (A–F)
// ---------------------------------------------------------------------------

const OrderingEditor: React.FC<{
  question: CermatOrderingQuestion;
  onChange: (next: CermatOrderingQuestion) => void;
}> = ({ question, onChange }) => {
  const blockByKey = new Map(question.blocks.map((b) => [b.key, b]));
  const adjEntries = sortNumericEntries(question.scoringRules?.adjacentPairPoints);

  const handleAddBlock = () => {
    const used = new Set(question.blocks.map((b) => b.key));
    const nextKey = LETTER_KEYS.find((k) => !used.has(k)) || `B${question.blocks.length + 1}`;
    onChange({
      ...question,
      blocks: [...question.blocks, { key: nextKey, text: '' }],
      correctOrder: [...question.correctOrder, nextKey],
    });
  };

  const handleRemoveBlock = (idx: number) => {
    const removedKey = question.blocks[idx].key;
    onChange({
      ...question,
      blocks: question.blocks.filter((_, i) => i !== idx),
      correctOrder: question.correctOrder.filter((k) => k !== removedKey),
    });
  };

  const handleMoveOrder = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= question.correctOrder.length) return;
    const nextOrder = [...question.correctOrder];
    const [moved] = nextOrder.splice(idx, 1);
    nextOrder.splice(target, 0, moved);
    onChange({ ...question, correctOrder: nextOrder });
  };

  const updateAdjRecord = (nextRecord: Record<number, number>) => {
    onChange({
      ...question,
      scoringRules: {
        fullPoints: question.scoringRules?.fullPoints ?? question.maxPoints,
        adjacentPairPoints: nextRecord,
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Blocks */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-gray-800">
            Bloky k seřazení ({question.blocks.length})
          </span>
          <button
            type="button"
            onClick={handleAddBlock}
            className="px-3 py-1 rounded-xl bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 text-xs font-bold text-cyan-900 cursor-pointer"
          >
            + Přidat blok
          </button>
        </div>

        <div className="space-y-2">
          {question.blocks.map((block, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <input
                type="text"
                value={block.key}
                onChange={(e) => {
                  const prevKey = block.key;
                  const newKey = e.target.value;
                  onChange({
                    ...question,
                    blocks: question.blocks.map((b, i) =>
                      i === idx ? { ...b, key: newKey } : b
                    ),
                    correctOrder: question.correctOrder.map((k) => (k === prevKey ? newKey : k)),
                  });
                }}
                className="w-12 px-2 py-2 rounded-lg border border-gray-200 text-xs font-black text-center uppercase"
              />
              <textarea
                rows={2}
                value={block.text}
                onChange={(e) =>
                  onChange({
                    ...question,
                    blocks: question.blocks.map((b, i) =>
                      i === idx ? { ...b, text: e.target.value } : b
                    ),
                  })
                }
                placeholder={`Text části ${block.key}...`}
                className="flex-1 px-3 py-1.5 rounded-lg border border-gray-200 text-sm"
              />
              <button
                type="button"
                onClick={() => handleRemoveBlock(idx)}
                className="w-7 h-7 rounded-lg border border-rose-200 bg-rose-50 text-xs font-black text-rose-700 cursor-pointer"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Correct Order */}
      <div className="rounded-xl border border-cyan-200 bg-cyan-50/30 p-3.5 space-y-2">
        <span className="text-xs font-bold text-gray-800 block">
          Správné pořadí částí (seřaďte pomocí šipek ↑ / ↓)
        </span>
        <div className="space-y-1.5">
          {question.correctOrder.map((key, idx) => {
            const blk = blockByKey.get(key);
            return (
              <div
                key={`${key}-${idx}`}
                className="flex items-center gap-2 rounded-lg bg-white border border-gray-200 px-3 py-2"
              >
                <span className="w-6 h-6 rounded-full bg-[#2B44B8] text-white text-xs font-black flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <span className="px-2 py-0.5 rounded bg-cyan-100 text-cyan-900 text-xs font-black shrink-0">
                  {key}
                </span>
                <span className="text-xs text-gray-600 truncate flex-1">
                  {blk?.text || '(prázdný blok)'}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleMoveOrder(idx, -1)}
                    disabled={idx === 0}
                    className="w-6 h-6 rounded border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-35 cursor-pointer"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMoveOrder(idx, 1)}
                    disabled={idx === question.correctOrder.length - 1}
                    className="w-6 h-6 rounded border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-35 cursor-pointer"
                  >
                    ↓
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Ordering Scoring Rules */}
      <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-gray-700">
              Plný počet bodů za přesné pořadí:
            </label>
            <input
              type="number"
              min={0}
              max={20}
              value={question.scoringRules?.fullPoints ?? question.maxPoints}
              onChange={(e) =>
                onChange({
                  ...question,
                  scoringRules: {
                    ...question.scoringRules,
                    fullPoints: Math.max(0, Number(e.target.value) || 0),
                  },
                })
              }
              className="w-16 px-2 py-1 rounded-lg border border-gray-200 bg-white text-xs font-bold text-center"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              const current = { ...(question.scoringRules?.adjacentPairPoints || {}) };
              let k = Math.max(1, question.blocks.length - 1);
              while (k > 0 && current[k] !== undefined) k -= 1;
              if (k <= 0) k = question.blocks.length;
              current[k] = 1;
              updateAdjRecord(current);
            }}
            className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-xs font-bold text-[#2B44B8] cursor-pointer"
          >
            + Přidat bodování dvojic
          </button>
        </div>

        {adjEntries.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {adjEntries.map(([pairs, pts]) => (
              <div
                key={pairs}
                className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5"
              >
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={pairs}
                  onChange={(e) => {
                    const nextPairs = Number(e.target.value);
                    if (!Number.isFinite(nextPairs)) return;
                    const next = { ...(question.scoringRules?.adjacentPairPoints || {}) };
                    delete next[pairs];
                    next[nextPairs] = pts;
                    updateAdjRecord(next);
                  }}
                  className="w-12 px-1 py-0.5 rounded border border-gray-200 text-xs font-bold text-center"
                />
                <span className="text-[11px] text-gray-500">soused. dvojic →</span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={pts}
                  onChange={(e) => {
                    const next = { ...(question.scoringRules?.adjacentPairPoints || {}) };
                    next[pairs] = Math.max(0, Number(e.target.value) || 0);
                    updateAdjRecord(next);
                  }}
                  className="w-12 px-1 py-0.5 rounded border border-gray-200 text-xs font-bold text-center"
                />
                <span className="text-[11px] font-bold">b.</span>
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...(question.scoringRules?.adjacentPairPoints || {}) };
                    delete next[pairs];
                    updateAdjRecord(next);
                  }}
                  className="ml-auto text-rose-600 font-black text-xs cursor-pointer"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 5. Short Text / Math Input
// ---------------------------------------------------------------------------

const ShortTextInputEditor: React.FC<{
  question: CermatShortTextInputQuestion;
  onChange: (next: CermatShortTextInputQuestion) => void;
}> = ({ question, onChange }) => {
  const handleAddField = () => {
    const existingIds = new Set(question.fields.map((f) => f.id));
    let nextIdx = question.fields.length + 1;
    let subNum = `${question.displayNumber || question.number}.${nextIdx}`;
    while (existingIds.has(subNum)) {
      nextIdx += 1;
      subNum = `${question.displayNumber || question.number}.${nextIdx}`;
    }
    onChange({
      ...question,
      fields: [
        ...question.fields,
        {
          id: subNum,
          subNumber: subNum,
          label: '',
          placeholder: '',
          acceptedAnswers: [''],
          caseSensitive: false,
          evaluationMode: question.showMathToolbar ? 'math' : 'text',
        },
      ],
    });
  };

  return (
    <div className="space-y-4">
      {/* Options & Scoring Rules */}
      <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(question.unorderedSet)}
              onChange={(e) => onChange({ ...question, unorderedSet: e.target.checked })}
            />
            <span>Nezáleží na pořadí vyplněných polí (množina)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(question.showMathToolbar)}
              onChange={(e) => onChange({ ...question, showMathToolbar: e.target.checked })}
            />
            <span>Zobrazit matematickou lištu (zlomky, odmocniny, π)</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-gray-600 mb-1">
              Bodů za správnou položku
            </label>
            <input
              type="number"
              step={0.5}
              min={0}
              value={question.scoringRules?.pointsPerCorrect ?? ''}
              onChange={(e) =>
                onChange({
                  ...question,
                  scoringRules: {
                    ...question.scoringRules,
                    pointsPerCorrect: parseNumberOrUndefined(e.target.value),
                  },
                })
              }
              placeholder="1"
              className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-gray-600 mb-1">
              Penalizace za chybu navíc
            </label>
            <input
              type="number"
              step={0.5}
              min={0}
              value={question.scoringRules?.penaltyPerExtra ?? ''}
              onChange={(e) =>
                onChange({
                  ...question,
                  scoringRules: {
                    ...question.scoringRules,
                    penaltyPerExtra: parseNumberOrUndefined(e.target.value),
                  },
                })
              }
              placeholder="volitelné"
              className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-gray-600 mb-1">
              Penalizace za chybějící
            </label>
            <input
              type="number"
              step={0.5}
              min={0}
              value={question.scoringRules?.penaltyPerMissing ?? ''}
              onChange={(e) =>
                onChange({
                  ...question,
                  scoringRules: {
                    ...question.scoringRules,
                    penaltyPerMissing: parseNumberOrUndefined(e.target.value),
                  },
                })
              }
              placeholder="volitelné"
              className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs"
            />
          </div>
        </div>
      </div>

      {/* Input Fields */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-gray-800">
            Vstupní pole ({question.fields.length})
          </span>
          <button
            type="button"
            onClick={handleAddField}
            className="px-3 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold text-emerald-800 cursor-pointer"
          >
            + Přidat pole
          </button>
        </div>

        {question.fields.map((field, idx) => (
          <div
            key={`${field.id}-${idx}`}
            className="rounded-xl border border-gray-200 bg-gray-50/40 p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-emerald-800">
                Pole #{idx + 1} {field.subNumber ? `(${field.subNumber})` : ''}
              </span>
              {question.fields.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...question,
                      fields: question.fields.filter((_, i) => i !== idx),
                    })
                  }
                  className="px-2 py-0.5 rounded-lg border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 cursor-pointer"
                >
                  Odstranit pole
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">Podčíslo</label>
                <input
                  type="text"
                  value={field.subNumber || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    const trimmed = val.trim();
                    const otherIds = new Set(
                      question.fields.filter((_, i) => i !== idx).map((f) => f.id)
                    );
                    onChange({
                      ...question,
                      fields: question.fields.map((f, i) =>
                        i === idx
                          ? {
                              ...f,
                              subNumber: val || undefined,
                              id: trimmed && !otherIds.has(trimmed) ? trimmed : f.id,
                            }
                          : f
                      ),
                    });
                  }}
                  placeholder="3.1"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-2">
                <label className="block text-[11px] font-bold text-gray-600 mb-1">
                  Popisek pole
                </label>
                <input
                  type="text"
                  value={field.label || ''}
                  onChange={(e) =>
                    onChange({
                      ...question,
                      fields: question.fields.map((f, i) =>
                        i === idx ? { ...f, label: e.target.value || undefined } : f
                      ),
                    })
                  }
                  placeholder="např. Výsledek v základním tvaru"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">
                  Vyhodnocení
                </label>
                <select
                  value={field.evaluationMode}
                  onChange={(e) =>
                    onChange({
                      ...question,
                      fields: question.fields.map((f, i) =>
                        i === idx
                          ? { ...f, evaluationMode: e.target.value as 'text' | 'math' }
                          : f
                      ),
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold"
                >
                  <option value="text">Textové (ČJ / slova)</option>
                  <option value="math">Matematické (čísla, zlomky)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">
                  Prefix před polem
                </label>
                <input
                  type="text"
                  value={field.prefix || ''}
                  onChange={(e) =>
                    onChange({
                      ...question,
                      fields: question.fields.map((f, i) =>
                        i === idx ? { ...f, prefix: e.target.value || undefined } : f
                      ),
                    })
                  }
                  placeholder="např. x ="
                  className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">
                  Jednotka / suffix za polem
                </label>
                <input
                  type="text"
                  value={field.suffix || ''}
                  onChange={(e) =>
                    onChange({
                      ...question,
                      fields: question.fields.map((f, i) =>
                        i === idx ? { ...f, suffix: e.target.value || undefined } : f
                      ),
                    })
                  }
                  placeholder="např. cm, %, Kč"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">
                  Placeholder
                </label>
                <input
                  type="text"
                  value={field.placeholder || ''}
                  onChange={(e) =>
                    onChange({
                      ...question,
                      fields: question.fields.map((f, i) =>
                        i === idx ? { ...f, placeholder: e.target.value || undefined } : f
                      ),
                    })
                  }
                  placeholder="např. zadejte číslo"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-bold text-gray-700">
                  Uznávané správné odpovědi (každou variantu na nový řádek – bezpečné pro desetinnou čárku)
                </label>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-gray-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(field.caseSensitive)}
                    onChange={(e) =>
                      onChange({
                        ...question,
                        fields: question.fields.map((f, i) =>
                          i === idx ? { ...f, caseSensitive: e.target.checked } : f
                        ),
                      })
                    }
                  />
                  <span>Rozlišovat velikost písmen</span>
                </label>
              </div>
              <textarea
                rows={2}
                value={formatAcceptedAnswersToLines(field.acceptedAnswers)}
                onChange={(e) =>
                  onChange({
                    ...question,
                    fields: question.fields.map((f, i) =>
                      i === idx
                        ? { ...f, acceptedAnswers: parseLinesToAcceptedAnswers(e.target.value) }
                        : f
                    ),
                  })
                }
                placeholder={'3,5\n7/2'}
                className="w-full px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-mono"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 6. Open Math Step-by-Step
// ---------------------------------------------------------------------------

const OpenMathEditor: React.FC<{
  question: CermatOpenMathStepByStepQuestion;
  onChange: (next: CermatOpenMathStepByStepQuestion) => void;
}> = ({ question, onChange }) => {
  const handleAddResultField = () => {
    const nextIdx = question.resultFields.length + 1;
    onChange({
      ...question,
      resultFields: [
        ...question.resultFields,
        {
          id: `${question.displayNumber || question.number}-res-${nextIdx}`,
          label: `Výsledek ${nextIdx}`,
          unit: '',
          evaluationMode: 'math',
          acceptedAnswers: [''],
        },
      ],
    });
  };

  const handleAddCheck = () => {
    const existing = question.intermediateChecks || [];
    const nextIdx = existing.length + 1;
    onChange({
      ...question,
      intermediateChecks: [
        ...existing,
        {
          id: `${question.displayNumber || question.number}-chk-${nextIdx}`,
          label: `Mezivýpočet ${nextIdx}`,
          points: 1,
          acceptedAnswers: [''],
        },
      ],
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={question.allowNotesWorkspace !== false}
              onChange={(e) =>
                onChange({ ...question, allowNotesWorkspace: e.target.checked })
              }
            />
            <span>Zobrazit pracovní prostor pro postup / poznámky studenta</span>
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(question.scoringRules?.allRequiredForFullPoints)}
              onChange={(e) =>
                onChange({
                  ...question,
                  scoringRules: {
                    ...question.scoringRules,
                    allRequiredForFullPoints: e.target.checked,
                  },
                })
              }
            />
            <span>Plný počet bodů vyžaduje všechna pole správně</span>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-gray-700">
            Bodů za každé výsledkové pole:
          </label>
          <input
            type="number"
            min={0}
            max={10}
            step={0.5}
            value={question.scoringRules?.pointsPerResultField ?? ''}
            onChange={(e) =>
              onChange({
                ...question,
                scoringRules: {
                  ...question.scoringRules,
                  pointsPerResultField: parseNumberOrUndefined(e.target.value),
                },
              })
            }
            placeholder="2"
            className="w-20 px-2.5 py-1 rounded-lg border border-gray-200 bg-white text-xs font-bold"
          />
        </div>
      </div>

      {/* Result fields */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-gray-800">
            Výsledková pole ({question.resultFields.length})
          </span>
          <button
            type="button"
            onClick={handleAddResultField}
            className="px-3 py-1 rounded-xl bg-pink-50 hover:bg-pink-100 border border-pink-200 text-xs font-bold text-[#B80053] cursor-pointer"
          >
            + Přidat výsledkové pole
          </button>
        </div>

        {question.resultFields.map((rf, idx) => (
          <div
            key={`${rf.id}-${idx}`}
            className="rounded-xl border border-gray-200 bg-gray-50/40 p-3 space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-bold text-gray-600 mb-1">
                  Popisek výsledku
                </label>
                <input
                  type="text"
                  value={rf.label}
                  onChange={(e) =>
                    onChange({
                      ...question,
                      resultFields: question.resultFields.map((r, i) =>
                        i === idx ? { ...r, label: e.target.value } : r
                      ),
                    })
                  }
                  placeholder="např. Kořen rovnice x"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-gray-600 mb-1">
                  Jednotka (volitelné)
                </label>
                <input
                  type="text"
                  value={rf.unit || ''}
                  onChange={(e) =>
                    onChange({
                      ...question,
                      resultFields: question.resultFields.map((r, i) =>
                        i === idx ? { ...r, unit: e.target.value || undefined } : r
                      ),
                    })
                  }
                  placeholder="cm, Kč, %"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-gray-600 mb-1">
                  Vyhodnocení
                </label>
                <select
                  value={rf.evaluationMode || 'math'}
                  onChange={(e) =>
                    onChange({
                      ...question,
                      resultFields: question.resultFields.map((r, i) =>
                        i === idx
                          ? { ...r, evaluationMode: e.target.value as 'math' | 'text' }
                          : r
                      ),
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold"
                >
                  <option value="math">Matematické</option>
                  <option value="text">Textové</option>
                </select>
              </div>
              <div className="sm:col-span-1 flex justify-end">
                {question.resultFields.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...question,
                        resultFields: question.resultFields.filter((_, i) => i !== idx),
                      })
                    }
                    className="w-7 h-7 rounded-lg border border-rose-200 bg-rose-50 text-xs font-black text-rose-700 cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-600 mb-1">
                Uznávané správné odpovědi (každá na nový řádek)
              </label>
              <textarea
                rows={2}
                value={formatAcceptedAnswersToLines(rf.acceptedAnswers)}
                onChange={(e) =>
                  onChange({
                    ...question,
                    resultFields: question.resultFields.map((r, i) =>
                      i === idx
                        ? { ...r, acceptedAnswers: parseLinesToAcceptedAnswers(e.target.value) }
                        : r
                    ),
                  })
                }
                placeholder={'12\n12,0'}
                className="w-full px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-mono"
              />
            </div>
          </div>
        ))}
      </div>

      {/* Optional Intermediate Checks */}
      <div className="space-y-2.5 pt-2 border-t border-gray-100">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-gray-800">
            Volitelné mezikroky ({(question.intermediateChecks || []).length})
          </span>
          <button
            type="button"
            onClick={handleAddCheck}
            className="px-3 py-1 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-bold text-gray-700 cursor-pointer"
          >
            + Přidat mezikrok
          </button>
        </div>

        {(question.intermediateChecks || []).map((chk, idx) => (
          <div
            key={`${chk.id}-${idx}`}
            className="rounded-xl border border-gray-200 bg-gray-50/40 p-3 space-y-2"
          >
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <input
                type="text"
                value={chk.label}
                onChange={(e) =>
                  onChange({
                    ...question,
                    intermediateChecks: (question.intermediateChecks || []).map((c, i) =>
                      i === idx ? { ...c, label: e.target.value } : c
                    ),
                  })
                }
                placeholder="Popisek mezikroku"
                className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs"
              />
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={chk.points}
                  onChange={(e) =>
                    onChange({
                      ...question,
                      intermediateChecks: (question.intermediateChecks || []).map((c, i) =>
                        i === idx ? { ...c, points: Math.max(0, Number(e.target.value) || 0) } : c
                      ),
                    })
                  }
                  className="w-14 px-2 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold text-center"
                />
                <span className="text-xs text-gray-500">b.</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...question,
                    intermediateChecks: (question.intermediateChecks || []).filter(
                      (_, i) => i !== idx
                    ),
                  })
                }
                className="w-7 h-7 rounded-lg border border-rose-200 bg-rose-50 text-xs font-black text-rose-700 cursor-pointer"
              >
                ×
              </button>
            </div>
            <textarea
              rows={2}
              value={formatAcceptedAnswersToLines(chk.acceptedAnswers)}
              onChange={(e) =>
                onChange({
                  ...question,
                  intermediateChecks: (question.intermediateChecks || []).map((c, i) =>
                    i === idx
                      ? { ...c, acceptedAnswers: parseLinesToAcceptedAnswers(e.target.value) }
                      : c
                  ),
                })
              }
              placeholder="Uznávané odpovědi mezikroku (každá na nový řádek)"
              className="w-full px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-mono"
            />
          </div>
        ))}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 7. Geometry Construction
// ---------------------------------------------------------------------------

const GeometryConstructionEditor: React.FC<{
  question: CermatGeometryConstructionQuestion;
  onChange: (next: CermatGeometryConstructionQuestion) => void;
}> = ({ question, onChange }) => {
  const hasControl = Boolean(question.controlSubquestion);
  const rubricTotal = question.selfAssessmentRubric.reduce(
    (sum, item) => sum + (Number(item.points) || 0),
    0
  );

  const toggleControlSubquestion = (enabled: boolean) => {
    if (!enabled) {
      onChange({ ...question, controlSubquestion: undefined });
      return;
    }
    onChange({
      ...question,
      controlSubquestion: {
        prompt: '',
        inputType: 'number',
        acceptedAnswers: [''],
        points: 1,
      },
    });
  };

  const handleAddRubricItem = () => {
    const nextIdx = question.selfAssessmentRubric.length + 1;
    onChange({
      ...question,
      selfAssessmentRubric: [
        ...question.selfAssessmentRubric,
        {
          id: `${question.displayNumber || question.number}-rub-${nextIdx}`,
          criterion: '',
          points: 1,
        },
      ],
    });
  };

  return (
    <div className="space-y-4">
      {/* Printable & Solution Diagrams */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-2 rounded-xl border border-gray-200 bg-gray-50/40 p-3.5">
          <label className="block text-xs font-bold text-gray-700">
            Kód náčrtku zadání k tisku (SVG)
          </label>
          <textarea
            rows={5}
            value={question.printableDiagramSvg || ''}
            onChange={(e) =>
              onChange({ ...question, printableDiagramSvg: e.target.value || undefined })
            }
            placeholder='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 260">...</svg>'
            className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-xs font-mono"
          />
          {question.printableDiagramSvg?.trim() && (
            <div className="rounded-lg border border-[#E5DDD0] bg-white p-2.5">
              <div className="text-[10px] font-bold uppercase text-gray-500 mb-1">
                Náhled obrázku / náčrtku (zadání)
              </div>
              <CermatContentRenderer svgMarkup={question.printableDiagramSvg} />
            </div>
          )}
        </div>

        <div className="space-y-2 rounded-xl border border-gray-200 bg-gray-50/40 p-3.5">
          <label className="block text-xs font-bold text-gray-700">
            Kód náčrtku vzorového řešení (SVG)
          </label>
          <textarea
            rows={5}
            value={question.solutionDiagramSvg || ''}
            onChange={(e) =>
              onChange({ ...question, solutionDiagramSvg: e.target.value || undefined })
            }
            placeholder='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 260">...</svg>'
            className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-xs font-mono"
          />
          {question.solutionDiagramSvg?.trim() && (
            <div className="rounded-lg border border-[#E5DDD0] bg-white p-2.5">
              <div className="text-[10px] font-bold uppercase text-gray-500 mb-1">
                Náhled obrázku / náčrtku (řešení)
              </div>
              <CermatContentRenderer svgMarkup={question.solutionDiagramSvg} />
            </div>
          )}
        </div>
      </div>

      {/* Control Subquestion */}
      <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-3.5 space-y-3">
        <label className="inline-flex items-center gap-2 text-xs font-bold text-gray-800 cursor-pointer">
          <input
            type="checkbox"
            checked={hasControl}
            onChange={(e) => toggleControlSubquestion(e.target.checked)}
          />
          <span>Zahrnout automaticky hodnocenou kontrolní podotázku</span>
        </label>

        {question.controlSubquestion && (
          <div className="space-y-3 pt-2 border-t border-gray-200">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-bold text-gray-600 mb-1">
                  Zadání kontrolní podotázky
                </label>
                <input
                  type="text"
                  value={question.controlSubquestion.prompt}
                  onChange={(e) =>
                    onChange({
                      ...question,
                      controlSubquestion: {
                        ...question.controlSubquestion!,
                        prompt: e.target.value,
                      },
                    })
                  }
                  placeholder="např. Kolik řešení má konstrukce?"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold text-gray-600 mb-1">
                  Typ odpovědi
                </label>
                <select
                  value={question.controlSubquestion.inputType}
                  onChange={(e) => {
                    const nextType = e.target.value as 'single_choice' | 'number';
                    onChange({
                      ...question,
                      controlSubquestion: {
                        ...question.controlSubquestion!,
                        inputType: nextType,
                        ...(nextType === 'single_choice'
                          ? {
                              options: question.controlSubquestion?.options?.length
                                ? question.controlSubquestion.options
                                : [
                                    { key: 'A', text: '' },
                                    { key: 'B', text: '' },
                                    { key: 'C', text: '' },
                                  ],
                              correctKey: question.controlSubquestion?.correctKey || 'A',
                            }
                          : {
                              acceptedAnswers: question.controlSubquestion?.acceptedAnswers || [''],
                            }),
                      },
                    });
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold"
                >
                  <option value="number">Číselná odpověď</option>
                  <option value="single_choice">Výběr z možností</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-gray-600 mb-1">Body</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={question.controlSubquestion.points}
                  onChange={(e) =>
                    onChange({
                      ...question,
                      controlSubquestion: {
                        ...question.controlSubquestion!,
                        points: Math.max(0, Number(e.target.value) || 0),
                      },
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold text-center"
                />
              </div>
            </div>

            {question.controlSubquestion.inputType === 'number' ? (
              <div>
                <label className="block text-[11px] font-bold text-gray-600 mb-1">
                  Uznávané číselné odpovědi (každá na nový řádek)
                </label>
                <textarea
                  rows={2}
                  value={formatAcceptedAnswersToLines(question.controlSubquestion.acceptedAnswers)}
                  onChange={(e) =>
                    onChange({
                      ...question,
                      controlSubquestion: {
                        ...question.controlSubquestion!,
                        acceptedAnswers: parseLinesToAcceptedAnswers(e.target.value),
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-mono"
                />
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-gray-600">Možnosti kontrolní podotázky</span>
                  <button
                    type="button"
                    onClick={() => {
                      const opts = question.controlSubquestion?.options || [];
                      const nextKey = LETTER_KEYS[opts.length] || `O${opts.length + 1}`;
                      onChange({
                        ...question,
                        controlSubquestion: {
                          ...question.controlSubquestion!,
                          options: [...opts, { key: nextKey, text: '' }],
                        },
                      });
                    }}
                    className="px-2 py-0.5 rounded bg-white border border-gray-200 text-[11px] font-bold text-[#2B44B8] cursor-pointer"
                  >
                    + Přidat možnost
                  </button>
                </div>
                {(question.controlSubquestion.options || []).map((opt, oIdx) => {
                  const isCorrect = question.controlSubquestion?.correctKey === opt.key;
                  return (
                    <div key={oIdx} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...question,
                            controlSubquestion: {
                              ...question.controlSubquestion!,
                              correctKey: opt.key,
                            },
                          })
                        }
                        className={`px-2 py-1 rounded text-xs font-black border cursor-pointer ${
                          isCorrect
                            ? 'bg-[#2B44B8] text-white border-[#2B44B8]'
                            : 'bg-white text-gray-700 border-gray-200'
                        }`}
                      >
                        {opt.key}
                      </button>
                      <input
                        type="text"
                        value={opt.text}
                        onChange={(e) =>
                          onChange({
                            ...question,
                            controlSubquestion: {
                              ...question.controlSubquestion!,
                              options: (question.controlSubquestion?.options || []).map((o, i) =>
                                i === oIdx ? { ...o, text: e.target.value } : o
                              ),
                            },
                          })
                        }
                        className="flex-1 px-2.5 py-1 rounded-lg border border-gray-200 bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...question,
                            controlSubquestion: {
                              ...question.controlSubquestion!,
                              options: (question.controlSubquestion?.options || []).filter(
                                (_, i) => i !== oIdx
                              ),
                            },
                          })
                        }
                        className="w-6 h-6 rounded border border-rose-200 bg-rose-50 text-xs font-black text-rose-700 cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Self-assessment Rubric */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <InfoPinkIcon size={15} />
            <span className="text-xs font-bold text-gray-800">
              Sebehodnoticí rubrika konstrukce (součet: {rubricTotal} b.)
            </span>
          </div>
          <button
            type="button"
            onClick={handleAddRubricItem}
            className="px-3 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-bold text-amber-900 cursor-pointer"
          >
            + Přidat kritérium
          </button>
        </div>

        <div className="space-y-2">
          {question.selfAssessmentRubric.map((rub, idx) => (
            <div key={`${rub.id}-${idx}`} className="flex items-center gap-2">
              <input
                type="text"
                value={rub.criterion}
                onChange={(e) =>
                  onChange({
                    ...question,
                    selfAssessmentRubric: question.selfAssessmentRubric.map((r, i) =>
                      i === idx ? { ...r, criterion: e.target.value } : r
                    ),
                  })
                }
                placeholder="Popis bodovaného kritéria konstrukce..."
                className="flex-1 px-3 py-1.5 rounded-lg border border-gray-200 text-sm"
              />
              <input
                type="number"
                min={0}
                max={10}
                value={rub.points}
                onChange={(e) =>
                  onChange({
                    ...question,
                    selfAssessmentRubric: question.selfAssessmentRubric.map((r, i) =>
                      i === idx ? { ...r, points: Math.max(0, Number(e.target.value) || 0) } : r
                    ),
                  })
                }
                className="w-16 px-2 py-1.5 rounded-lg border border-gray-200 text-xs font-bold text-center"
              />
              <span className="text-xs text-gray-500">b.</span>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...question,
                    selfAssessmentRubric: question.selfAssessmentRubric.filter(
                      (_, i) => i !== idx
                    ),
                  })
                }
                className="w-7 h-7 rounded-lg border border-rose-200 bg-rose-50 text-xs font-black text-rose-700 cursor-pointer"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default CermatQuestionEditor;
