import type {
  CermatFootnote,
  CermatGeometryConstructionQuestion,
  CermatGeometryControlSubquestion,
  CermatGeometryRubricItem,
  CermatMatchingChoice,
  CermatMatchingItem,
  CermatMatchingQuestion,
  CermatOpenMathIntermediateCheck,
  CermatOpenMathResultField,
  CermatOpenMathStepByStepQuestion,
  CermatOptionKey,
  CermatOrderingBlock,
  CermatOrderingQuestion,
  CermatParentContext,
  CermatQuestion,
  CermatQuestionType,
  CermatShortTextField,
  CermatShortTextInputQuestion,
  CermatSingleChoiceOption,
  CermatSingleChoiceQuestion,
  CermatSubject,
  CermatTest,
  CermatTrueFalseGroupQuestion,
  CermatTrueFalseStatement,
} from '../types/cermat';
import {
  downloadExcelWorkbook,
  readExcelAllSheets,
  type ExcelSheetSpec,
} from './excelWorkbook';

export const CERMAT_EXCEL_TEMPLATE_FILENAME = 'ProEducator_Sablona_Test.xlsx';

export interface CermatExcelParseResult {
  test: CermatTest | null;
  errors: string[];
  warnings: string[];
  summary: {
    title: string;
    subject: CermatSubject;
    contextsCount: number;
    questionsCount: number;
    totalPoints: number;
  } | null;
}

const VALID_OPTION_KEYS = new Set<CermatOptionKey>(['A', 'B', 'C', 'D', 'E']);

// ---------------------------------------------------------------------------
// Normalization & parsing helpers
// ---------------------------------------------------------------------------

function normalizeKey(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function getCol(row: Record<string, unknown>, ...aliases: string[]): string {
  const normalizedAliases = aliases.map(normalizeKey);
  for (const [k, v] of Object.entries(row)) {
    const nk = normalizeKey(k);
    if (normalizedAliases.includes(nk)) {
      if (v === null || v === undefined) return '';
      return String(v).trim();
    }
  }
  return '';
}

function getColRaw(row: Record<string, unknown>, ...aliases: string[]): string {
  const normalizedAliases = aliases.map(normalizeKey);
  for (const [k, v] of Object.entries(row)) {
    const nk = normalizeKey(k);
    if (normalizedAliases.includes(nk)) {
      if (v === null || v === undefined) return '';
      return String(v).replace(/\r\n/g, '\n');
    }
  }
  return '';
}

function parseBool(raw: string, defaultValue: boolean): boolean {
  const v = normalizeKey(raw);
  if (!v) return defaultValue;
  if (['ano', 'true', '1', 'yes', 'y', 'a'].includes(v)) return true;
  if (['ne', 'false', '0', 'no', 'n'].includes(v)) return false;
  return defaultValue;
}

function parseNum(raw: string, fallback: number): number {
  const cleaned = String(raw || '').replace(',', '.').trim();
  if (!cleaned) return fallback;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function slugifyId(raw: string): string {
  const slug = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug || `test-${Date.now()}`;
}

function parseSubject(raw: string): CermatSubject | null {
  const v = normalizeKey(raw);
  if (['ma', 'matematika', 'mat', 'math'].includes(v)) return 'ma';
  if (['cj', 'cestina', 'cesky_jazyk', 'cesky_jazyk_a_literatura', 'czech'].includes(v)) return 'cj';
  return null;
}

function parseQuestionType(raw: string): CermatQuestionType | null {
  const v = normalizeKey(raw);
  if (['single_choice', 'vyber', 'abcd', 'abcde', 'uzavrena', 'moznosti'].includes(v)) {
    return 'single_choice';
  }
  if (['true_false_group', 'ano_ne', 'anone', 'pravda_nepravda', 'vyroky'].includes(v)) {
    return 'true_false_group';
  }
  if (['matching', 'prirazovani', 'prirazeni', 'parovani'].includes(v)) {
    return 'matching';
  }
  if (['ordering', 'razeni', 'serazeni', 'poradi'].includes(v)) {
    return 'ordering';
  }
  if (['short_text_input', 'kratka_odpoved', 'textova', 'doplnovaci', 'vstup'].includes(v)) {
    return 'short_text_input';
  }
  if (['open_math_step_by_step', 'otevrena_matematika', 'otevrena', 'postup'].includes(v)) {
    return 'open_math_step_by_step';
  }
  if (['geometry_construction', 'rysovani', 'konstrukce', 'geometrie'].includes(v)) {
    return 'geometry_construction';
  }
  return null;
}

function splitLines(raw: string): string[] {
  return String(raw || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

function parseQuestionNumbers(raw: string): number[] {
  const nums = new Set<number>();
  const parts = String(raw || '')
    .split(/[,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (start >= 1 && end <= 100 && start <= end) {
        for (let i = start; i <= end; i++) nums.add(i);
      }
      continue;
    }
    const n = Number(part);
    if (Number.isInteger(n) && n >= 1 && n <= 100) {
      nums.add(n);
    }
  }
  return Array.from(nums).sort((a, b) => a - b);
}

function parsePointsMap(raw: string): Record<number, number> | undefined {
  const out: Record<number, number> = {};
  const matches = String(raw || '').matchAll(/(\d+)\s*=\s*(\d+(?:[.,]\d+)?)/g);
  for (const m of matches) {
    const k = Number(m[1]);
    const v = Number(m[2].replace(',', '.'));
    if (Number.isInteger(k) && Number.isFinite(v) && v >= 0) {
      out[k] = v;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function parseSettingsTokens(raw: string): Record<string, string> {
  const map: Record<string, string> = {};
  const parts = String(raw || '')
    .split(/[;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx > 0) {
      const k = normalizeKey(part.slice(0, eqIdx));
      const v = part.slice(eqIdx + 1).trim();
      if (k) map[k] = v;
    }
  }
  return map;
}

function parseFootnotes(raw: string): CermatFootnote[] | undefined {
  const lines = splitLines(raw);
  if (lines.length === 0) return undefined;
  const out: CermatFootnote[] = [];
  for (const line of lines) {
    const pipeIdx = line.indexOf('|');
    if (pipeIdx > 0) {
      const marker = line.slice(0, pipeIdx).trim();
      const text = line.slice(pipeIdx + 1).trim();
      if (marker && text) {
        out.push({ marker, text });
        continue;
      }
    }
    const colonMatch = line.match(/^([^\s:]{1,12})[:)]\s+(.+)$/);
    if (colonMatch) {
      out.push({ marker: colonMatch[1].trim(), text: colonMatch[2].trim() });
    } else {
      out.push({ marker: String(out.length + 1), text: line });
    }
  }
  return out.length > 0 ? out : undefined;
}

function formatBoolCs(v?: boolean): string {
  return v ? 'ANO' : 'NE';
}

function formatPointsMap(map?: Record<number, number>): string {
  if (!map) return '';
  return Object.entries(map)
    .sort((a, b) => Number(b[0]) - Number(a[0]))
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

// ---------------------------------------------------------------------------
// EXPORT: CermatTest -> ExcelSheetSpec[]
// ---------------------------------------------------------------------------

const TEST_SHEET_HEADERS = ['Pole', 'Hodnota', 'Poznámka'];

const CONTEXTS_SHEET_HEADERS = [
  'ID podkladu',
  'Štítek',
  'Nadpis',
  'Obsah (text / HTML)',
  'Poznámky pod čarou',
  'Čísla úloh',
  'URL obrázku',
  'Popisek obrázku',
  'Ilustrační obrázek',
  'SVG kód',
];

const QUESTIONS_SHEET_HEADERS = [
  'Číslo',
  'Zobrazované číslo',
  'Typ úlohy',
  'ID podkladu',
  'Zadání',
  'Body',
  'Téma',
  'Nápověda',
  'Možnosti / Výroky / Položky',
  'Správná odpověď / Klíč',
  'Dílčí bodování / Nastavení',
  'Shrnutí řešení',
  'Postup řešení',
  'URL obrázku',
  'Popisek obrázku',
  'Ilustrační obrázek',
  'SVG kód',
  'SVG řešení',
];

function serializeQuestionToRow(q: CermatQuestion): Array<string | number | boolean | null> {
  let itemsText = '';
  let answerText = '';
  let settingsText = '';
  let svgMain = q.svgMarkup || '';
  let svgSolution = '';

  switch (q.type) {
    case 'single_choice': {
      itemsText = q.options.map((o) => `${o.key}: ${o.text}`).join('\n');
      answerText = q.correctKey;
      break;
    }
    case 'true_false_group': {
      itemsText = q.statements
        .map((s) => `${s.subNumber}: ${s.text} | ${s.correct ? 'ANO' : 'NE'}`)
        .join('\n');
      settingsText = formatPointsMap(q.scoringRules?.pointsByCorrectCount);
      break;
    }
    case 'matching': {
      const choicesPart = q.choices.map((c) => `${c.key}: ${c.text}`).join('\n');
      const itemsPart = q.items
        .map((it) => `${it.subNumber}: ${it.prompt} | ${it.correctChoiceKey}`)
        .join('\n');
      itemsText = `${choicesPart}\n---\n${itemsPart}`;
      const tokens: string[] = [
        `opakování=${formatBoolCs(q.allowDuplicateChoices)}`,
      ];
      if (q.pointsPerCorrect !== undefined) {
        tokens.push(`body=${q.pointsPerCorrect}`);
      }
      settingsText = tokens.join('; ');
      break;
    }
    case 'ordering': {
      itemsText = q.blocks.map((b) => `${b.key}: ${b.text}`).join('\n');
      answerText = q.correctOrder.join(', ');
      if (q.scoringRules?.adjacentPairPoints) {
        settingsText = `dvojice: ${formatPointsMap(q.scoringRules.adjacentPairPoints)}`;
      }
      break;
    }
    case 'short_text_input': {
      itemsText = q.fields
        .map((f) => {
          const head = f.subNumber || f.id;
          const label = f.label || '';
          const answers = f.acceptedAnswers.join('; ');
          const mode = f.evaluationMode || 'text';
          const extras: string[] = [];
          if (f.prefix) extras.push(`prefix=${f.prefix}`);
          if (f.suffix) extras.push(`suffix=${f.suffix}`);
          if (f.caseSensitive) extras.push('citlive=ANO');
          return [head, label, answers, mode, extras.join(', ')].filter((p, idx) => idx < 4 || p.length > 0).join(' | ');
        })
        .join('\n');
      const tokens: string[] = [];
      if (q.unorderedSet) tokens.push('libovolné_pořadí=ANO');
      if (q.showMathToolbar) tokens.push('lišta=ANO');
      if (q.scoringRules?.pointsPerCorrect !== undefined) {
        tokens.push(`body_za_pole=${q.scoringRules.pointsPerCorrect}`);
      }
      if (q.scoringRules?.penaltyPerExtra !== undefined) {
        tokens.push(`penalizace_navic=${q.scoringRules.penaltyPerExtra}`);
      }
      if (q.scoringRules?.penaltyPerMissing !== undefined) {
        tokens.push(`penalizace_chybi=${q.scoringRules.penaltyPerMissing}`);
      }
      if (q.scoringRules?.pointsByCorrectCount) {
        tokens.push(`tabulka: ${formatPointsMap(q.scoringRules.pointsByCorrectCount)}`);
      }
      settingsText = tokens.join('; ');
      break;
    }
    case 'open_math_step_by_step': {
      const resultsPart = q.resultFields
        .map((rf) =>
          [
            rf.id,
            rf.label,
            rf.acceptedAnswers.join('; '),
            rf.unit || '',
            rf.evaluationMode || 'math',
          ].join(' | ')
        )
        .join('\n');
      const interPart = (q.intermediateChecks || [])
        .map((ic) =>
          [ic.id, ic.label, ic.acceptedAnswers.join('; '), String(ic.points)].join(' | ')
        )
        .join('\n');
      itemsText = interPart ? `${resultsPart}\n---\n${interPart}` : resultsPart;
      const tokens: string[] = [];
      if (q.allowNotesWorkspace !== undefined) {
        tokens.push(`poznámky=${formatBoolCs(q.allowNotesWorkspace)}`);
      }
      if (q.scoringRules?.pointsPerResultField !== undefined) {
        tokens.push(`body_za_pole=${q.scoringRules.pointsPerResultField}`);
      }
      if (q.scoringRules?.allRequiredForFullPoints !== undefined) {
        tokens.push(`vše_povinné=${formatBoolCs(q.scoringRules.allRequiredForFullPoints)}`);
      }
      settingsText = tokens.join('; ');
      break;
    }
    case 'geometry_construction': {
      itemsText = (q.selfAssessmentRubric || [])
        .map((r) => `${r.criterion} | ${r.points}`)
        .join('\n');
      if (q.controlSubquestion) {
        const cs = q.controlSubquestion;
        if (cs.inputType === 'single_choice') {
          const opts = (cs.options || []).map((o) => `${o.key}: ${o.text}`).join('; ');
          answerText = `${cs.prompt} | single_choice | ${cs.correctKey || ''} | ${cs.points} | ${opts}`;
        } else {
          answerText = `${cs.prompt} | number | ${(cs.acceptedAnswers || []).join('; ')} | ${cs.points}`;
        }
      }
      svgMain = q.printableDiagramSvg || q.svgMarkup || '';
      svgSolution = q.solutionDiagramSvg || '';
      break;
    }
  }

  return [
    q.number,
    q.displayNumber,
    q.type,
    q.parentContextId || '',
    q.prompt,
    q.maxPoints,
    q.topic || '',
    q.hint || '',
    itemsText,
    answerText,
    settingsText,
    q.solutionSummary || '',
    (q.solutionSteps || []).join('\n'),
    q.imageUrl || '',
    q.imageCaption || '',
    formatBoolCs(q.isIllustrativeImage),
    svgMain,
    svgSolution,
  ];
}

function buildGuideSheet(): ExcelSheetSpec {
  return {
    name: 'Návod',
    headers: ['Sekce / Typ úlohy', 'Sloupec', 'Popis a příklad zápisu'],
    colWidths: [28, 30, 82],
    rows: [
      ['List „Test“', 'Pole / Hodnota', 'Základní údaje o testu (Název, Předmět: ma nebo cj, Rok, Termín, Časový limit, Maximum bodů, Popis, Veřejný: ANO/NE).'],
      ['List „Podklady“', 'ID podkladu, Čísla úloh', 'Volitelný výchozí text nebo obrázek sdílený pro více úloh (např. ID „ctx-1“, Čísla úloh „1-5“). Poznámky pod čarou pište po řádcích: „1) Text poznámky“.'],
      ['List „Úlohy“', 'Zadání, Nápověda', 'Všechny matematické zápisy pište v KaTeXu ($x^2 + 1$, $$\\frac{3}{4}$$). Sloupec „Nápověda“ je volitelný – zobrazí se JEN v Tréninkovém režimu po kliknutí na „Zobrazit nápovědu“ (nikdy v tisku ani v režimu zkoušky).'],
      ['List „Úlohy“', 'Téma', 'Volitelný štítek tématu (např. „Lineární rovnice“). Zobrazuje se až po vyhodnocení úlohy, aby při řešení nenapovídal.'],
      ['single_choice (výběr)', 'Možnosti / Správná odpověď', 'Možnosti na řádcích „A: Text“, „B: Text“ (A–E). Do „Správná odpověď / Klíč“ napište jen písmeno, např. „B“.'],
      ['true_false_group (ano_ne)', 'Možnosti / Dílčí bodování', 'Výroky na řádcích „1.1: Text výroku | ANO“ nebo „| NE“. Do „Dílčí bodování“ zapište např. „4=2; 3=1“.'],
      ['matching (přiřazování)', 'Možnosti / Nastavení', 'Nejprve nabídka „A: Popis A“, poté řádek „---“ a pod ním položky „6.1: Text | A“. Nastavení: „opakování=NE; body=1“.'],
      ['ordering (řazení)', 'Možnosti / Klíč', 'Bloky na řádcích „A: Text bloku“ (A–F). Do „Správná odpověď / Klíč“ zapište správné pořadí např. „C, A, E, B, D, F“.'],
      ['short_text_input (krátká_odpověď)', 'Možnosti / Nastavení', 'Pole na řádcích „2.1 | Popisek | odpověď1; odpověď2 | math“ (nebo „text“). Pro jedno pole stačí vyplnit jen „Správná odpověď / Klíč“. Nastavení: „libovolné_pořadí=ANO; lišta=ANO“.'],
      ['open_math_step_by_step (otevřená_matematika)', 'Možnosti / Nastavení', 'Výsledky „x | Výsledek x | 5; 5,0 | cm | math“. Volitelně přidejte řádek „---“ a pod něj mezivýpočty „m1 | Rovnice | 2x=10 | 1“. Nastavení: „poznámky=ANO; body_za_pole=1“.'],
      ['geometry_construction (rýsování)', 'Možnosti / Klíč / SVG', 'Do „Možnosti“ zapište kritéria sebehodnocení po řádcích „Kritérium | 1“. Do „Klíč“ volitelnou kontrolní otázku „Otázka | single_choice | B | 1 | A: 1; B: 2“ nebo „Otázka | number | 2 | 1“.'],
    ],
  };
}

export function buildCermatTestExcelSheets(test: CermatTest): ExcelSheetSpec[] {
  const testSheet: ExcelSheetSpec = {
    name: 'Test',
    headers: TEST_SHEET_HEADERS,
    colWidths: [26, 48, 46],
    rows: [
      ['ID testu', test.id, 'Jedinečný identifikátor (písmena, číslice, pomlčky)'],
      ['Název testu', test.title, 'Např. Matematika – 2026 (1. řádný termín)'],
      ['Předmět', test.subject, 'ma (Matematika) nebo cj (Český jazyk)'],
      ['Rok', test.year, 'Rok přijímacích zkoušek (2000–2100)'],
      ['Termín', test.termLabel, 'Např. 2026 – 1. řádný termín'],
      ['Časový limit (min)', test.timeLimitMinutes, 'Standardně 70 min (MA) nebo 60 min (ČJ)'],
      ['Maximum bodů', test.maxPoints, 'Standardně 50'],
      ['Počet úloh', test.officialQuestionCount, 'Standardně 16 (MA) nebo 30 (ČJ)'],
      ['Popis', test.description, 'Krátký popis testu na přehledové kartě'],
      ['Veřejný', formatBoolCs(test.isPublic), 'ANO = viditelný studentům, NE = koncept'],
      ['Skrytý', formatBoolCs(Boolean(test.isHidden)), 'ANO = skrytý z veřejného katalogu'],
    ],
  };

  const contextsSheet: ExcelSheetSpec = {
    name: 'Podklady',
    headers: CONTEXTS_SHEET_HEADERS,
    colWidths: [18, 28, 28, 56, 36, 16, 26, 24, 16, 42],
    rows: (test.parentContexts || []).map((ctx) => [
      ctx.id,
      ctx.label,
      ctx.title || '',
      ctx.htmlContent || '',
      (ctx.footnotes || []).map((fn) => `${fn.marker} | ${fn.text}`).join('\n'),
      (ctx.questionNumbers || []).join(', '),
      ctx.imageUrl || '',
      ctx.imageCaption || '',
      formatBoolCs(ctx.isIllustrativeImage),
      ctx.svgMarkup || '',
    ]),
  };

  const questionsSheet: ExcelSheetSpec = {
    name: 'Úlohy',
    headers: QUESTIONS_SHEET_HEADERS,
    colWidths: [8, 16, 24, 14, 52, 8, 26, 36, 48, 28, 28, 32, 48, 24, 22, 14, 36, 36],
    rows: (test.questions || []).map(serializeQuestionToRow),
  };

  return [testSheet, contextsSheet, questionsSheet, buildGuideSheet()];
}

export function buildCermatExcelTemplateSheets(): ExcelSheetSpec[] {
  const sampleTest: CermatTest = {
    id: 'ma-ukazkovy-test',
    slug: 'ma-ukazkovy-test',
    title: 'Matematika – Ukázkový test (Šablona)',
    subject: 'ma',
    year: 2026,
    termLabel: '2026 – 1. řádný termín',
    officialQuestionCount: 7,
    maxPoints: 18,
    timeLimitMinutes: 70,
    description: 'Ukázkový test připravený ze šablony Excel se všemi 7 typy úloh.',
    isPublic: false,
    isHidden: false,
    parentContexts: [
      {
        id: 'ctx-1',
        label: 'VÝCHOZÍ TEXT K ÚLOZE 1',
        title: 'Ukázkový výchozí text',
        htmlContent: '<p>(1) V tabulce a textu jsou uvedeny údaje pro následující úlohy. <strong>Tučný text</strong> i <u>podtržení</u> jsou podporovány.</p>',
        footnotes: [{ marker: '1', text: 'Vysvětlivka pod čarou k výchozímu textu.' }],
        questionNumbers: [1],
      },
    ],
    questions: [
      {
        id: 'q1',
        number: 1,
        displayNumber: '1',
        type: 'single_choice',
        parentContextId: 'ctx-1',
        prompt: 'Jaká je hodnota výrazu $2^3 + 4 \\cdot 5$?',
        maxPoints: 2,
        topic: 'Pořadí operací',
        options: [
          { key: 'A', text: '$26$' },
          { key: 'B', text: '$28$' },
          { key: 'C', text: '$60$' },
          { key: 'D', text: '$32$' },
        ],
        correctKey: 'B',
        solutionSummary: 'Nejprve umocníme a násobíme, poté sčítáme.',
        solutionSteps: ['$2^3 = 8$', '$4 \\cdot 5 = 20$', '$8 + 20 = 28$'],
      },
      {
        id: 'q2',
        number: 2,
        displayNumber: '2',
        type: 'true_false_group',
        prompt: 'Rozhodněte o každém z následujících tvrzení, zda je pravdivé (ANO), či nikoli (NE).',
        maxPoints: 2,
        topic: 'Číselné obory',
        statements: [
          { id: 'q2-1', subNumber: '2.1', text: 'Číslo $17$ je prvočíslo.', correct: true },
          { id: 'q2-2', subNumber: '2.2', text: 'Číslo $1$ je prvočíslo.', correct: false },
          { id: 'q2-3', subNumber: '2.3', text: 'Součet dvou lichých čísel je vždy sudé číslo.', correct: true },
          { id: 'q2-4', subNumber: '2.4', text: 'Platí $\\frac{1}{2} > \\frac{3}{5}$.', correct: false },
        ],
        scoringRules: { pointsByCorrectCount: { 4: 2, 3: 1 } },
        solutionSteps: ['17 je prvočíslo (ANO), 1 není prvočíslo (NE), liché + liché = sudé (ANO), 0,5 < 0,6 (NE).'],
      },
      {
        id: 'q3',
        number: 3,
        displayNumber: '3',
        type: 'matching',
        prompt: 'Přiřaďte ke každému výrazu jeho zjednodušený tvar.',
        maxPoints: 2,
        topic: 'Algebraické výrazy',
        choices: [
          { key: 'A', text: '$2x$' },
          { key: 'B', text: '$x^2$' },
          { key: 'C', text: '$x^2 - 1$' },
        ],
        items: [
          { id: 'q3-1', subNumber: '3.1', prompt: '$(x - 1)(x + 1)$', correctChoiceKey: 'C' },
          { id: 'q3-2', subNumber: '3.2', prompt: '$x + x$', correctChoiceKey: 'A' },
        ],
        allowDuplicateChoices: false,
        pointsPerCorrect: 1,
        solutionSteps: ['Použijeme vzorec $(a-b)(a+b) = a^2 - b^2$.'],
      },
      {
        id: 'q4',
        number: 4,
        displayNumber: '4',
        type: 'ordering',
        prompt: 'Seřaďte zlomky od nejmenšího po největší.',
        maxPoints: 3,
        topic: 'Porovnávání zlomků',
        blocks: [
          { key: 'A', text: '$\\frac{3}{4}$' },
          { key: 'B', text: '$\\frac{1}{3}$' },
          { key: 'C', text: '$\\frac{1}{2}$' },
        ],
        correctOrder: ['B', 'C', 'A'],
        scoringRules: { fullPoints: 3, adjacentPairPoints: { 1: 1 } },
        solutionSteps: ['Převedeme na desetinná čísla: $0{,}33 < 0{,}5 < 0{,}75$.'],
      },
      {
        id: 'q5',
        number: 5,
        displayNumber: '5',
        type: 'short_text_input',
        prompt: 'Vypočítejte a zapište výsledek:',
        maxPoints: 2,
        topic: 'Zlomky',
        showMathToolbar: true,
        fields: [
          {
            id: 'q5-1',
            subNumber: '5.1',
            label: '$\\frac{3}{4} + \\frac{1}{2} =$',
            acceptedAnswers: ['5/4', '1,25'],
            evaluationMode: 'math',
          },
        ],
        solutionSteps: ['$\\frac{3}{4} + \\frac{2}{4} = \\frac{5}{4} = 1{,}25$.'],
      },
      {
        id: 'q6',
        number: 6,
        displayNumber: '6',
        type: 'open_math_step_by_step',
        prompt: 'Vyřešte rovnici $3x - 5 = 10$.',
        maxPoints: 3,
        topic: 'Lineární rovnice',
        allowNotesWorkspace: true,
        resultFields: [
          { id: 'x', label: '$x =$', acceptedAnswers: ['5'], evaluationMode: 'math' },
        ],
        intermediateChecks: [
          { id: 'step1', label: 'Po přičtení $5$ k oběma stranám: $3x =$', acceptedAnswers: ['15'], points: 1 },
        ],
        scoringRules: { pointsPerResultField: 2 },
        solutionSteps: ['$3x = 15$', '$x = 5$'],
      },
      {
        id: 'q7',
        number: 7,
        displayNumber: '7',
        type: 'geometry_construction',
        prompt: 'V rovině je dána úsečka $AB$ délky $|AB| = 6\\text{ cm}$. Sestrojte na papír rovnostranný trojúhelník $ABC$.',
        maxPoints: 4,
        topic: 'Konstrukční geometrie',
        controlSubquestion: {
          prompt: 'Kolik různých rovnostranných trojúhelníků $ABC$ existuje v celé rovině?',
          inputType: 'number',
          acceptedAnswers: ['2'],
          points: 1,
        },
        selfAssessmentRubric: [
          { id: 'r1', criterion: 'Narýsoval(a) jsem úsečku $AB$ délky $6\\text{ cm}$.', points: 1 },
          { id: 'r2', criterion: 'Sestrojil(a) jsem kružnice $(A; 6\\text{ cm})$ a $(B; 6\\text{ cm})$.', points: 1 },
          { id: 'r3', criterion: 'Vyznačil(a) jsem vrchol $C$ a obtáhl(a) trojúhelník $ABC$.', points: 1 },
        ],
        solutionSteps: ['Vrchol $C$ je průsečíkem kružnic $k_1(A; 6\\text{ cm})$ a $k_2(B; 6\\text{ cm})$.'],
      },
    ],
  };

  return buildCermatTestExcelSheets(sampleTest);
}

export async function downloadCermatExcelTemplate(): Promise<void> {
  await downloadExcelWorkbook(CERMAT_EXCEL_TEMPLATE_FILENAME, buildCermatExcelTemplateSheets());
}

export async function exportCermatTestToExcel(test: CermatTest): Promise<void> {
  const safeName = slugifyId(test.slug || test.id || test.title);
  await downloadExcelWorkbook(`ProEducator_Test_${safeName}.xlsx`, buildCermatTestExcelSheets(test));
}

// ---------------------------------------------------------------------------
// IMPORT: Excel (.xlsx) -> CermatTest
// ---------------------------------------------------------------------------

function parseMetadataSheet(rows: Record<string, unknown>[]): Record<string, string> {
  const meta: Record<string, string> = {};
  if (rows.length === 0) return meta;

  const firstKeys = Object.keys(rows[0]).map(normalizeKey);
  const isVertical =
    (firstKeys.includes('pole') || firstKeys.includes('klic') || firstKeys.includes('parametr')) &&
    (firstKeys.includes('hodnota') || firstKeys.includes('value'));

  if (isVertical) {
    for (const row of rows) {
      const k = normalizeKey(getCol(row, 'Pole', 'Klíč', 'Parametr'));
      const v = getCol(row, 'Hodnota', 'Value');
      if (k) meta[k] = v;
    }
    return meta;
  }

  // Horizontal fallback (first row holds test metadata columns)
  const firstRow = rows[0];
  for (const [k, v] of Object.entries(firstRow)) {
    const nk = normalizeKey(k);
    if (nk) meta[nk] = v === null || v === undefined ? '' : String(v).trim();
  }
  return meta;
}

function getMeta(meta: Record<string, string>, ...aliases: string[]): string {
  for (const a of aliases) {
    const nk = normalizeKey(a);
    if (meta[nk] !== undefined && meta[nk] !== '') {
      return meta[nk];
    }
  }
  return '';
}

export async function parseCermatExcelBuffer(
  input: ArrayBuffer | Uint8Array
): Promise<CermatExcelParseResult> {
  const errors: string[] = [];
  const warnings: string[] = [];

  const sheets = await readExcelAllSheets(input);
  if (sheets.length === 0) {
    return {
      test: null,
      errors: ['Excel soubor neobsahuje žádné listy.'],
      warnings,
      summary: null,
    };
  }

  const findSheet = (...names: string[]) => {
    const normalizedNames = names.map(normalizeKey);
    return sheets.find((s) => normalizedNames.includes(normalizeKey(s.name)));
  };

  const testSheet = findSheet('Test', 'Metadata', 'Nastavení', 'Info');
  const contextsSheet = findSheet('Podklady', 'Výchozí podklady', 'Texty', 'Contexts');
  const questionsSheet = findSheet('Úlohy', 'Ulohy', 'Otázky', 'Questions') ?? sheets[0];

  if (!questionsSheet || questionsSheet.rows.length === 0) {
    return {
      test: null,
      errors: ['List „Úlohy“ nebyl nalezen nebo neobsahuje žádné řádky. Použijte tlačítko „Šablona“.'],
      warnings,
      summary: null,
    };
  }

  // 1. Parse Test Metadata
  const meta = testSheet ? parseMetadataSheet(testSheet.rows) : {};
  const title = getMeta(meta, 'Název testu', 'Název', 'Title') || 'Importovaný test z Excelu';
  const subjectRaw = getMeta(meta, 'Předmět', 'Predmet', 'Subject');
  const parsedSubject = parseSubject(subjectRaw);
  const subject: CermatSubject = parsedSubject ?? 'ma';
  if (!parsedSubject) {
    if (subjectRaw) {
      errors.push(`List „Test“: Neplatný předmět „${subjectRaw}“ (povoleno „ma“ nebo „cj“).`);
    } else {
      warnings.push('List „Test“ nebyl vyplněn předmět – nastavena výchozí hodnota „ma“ (Matematika).');
    }
  }

  const year = Math.round(parseNum(getMeta(meta, 'Rok', 'Year'), new Date().getFullYear()));
  if (year < 2000 || year > 2100) {
    errors.push(`List „Test“: Rok „${year}“ musí být v rozmezí 2000–2100.`);
  }
  const termLabel = getMeta(meta, 'Termín', 'Termin', 'termLabel') || `${year} – 1. řádný termín`;
  const timeLimitMinutes = Math.round(
    parseNum(
      getMeta(meta, 'Časový limit (min)', 'Časový limit', 'Čas', 'timeLimitMinutes'),
      subject === 'cj' ? 60 : 70
    )
  );
  const description = getMeta(meta, 'Popis', 'Description') || '';
  const isPublic = parseBool(getMeta(meta, 'Veřejný', 'Verejny', 'isPublic'), false);
  const isHidden = parseBool(getMeta(meta, 'Skrytý', 'Skryty', 'isHidden'), false);
  const rawId = getMeta(meta, 'ID testu', 'ID', 'id');
  const id = slugifyId(rawId || `${subject}-${year}-${title}`);

  // 2. Parse Parent Contexts
  const parentContexts: CermatParentContext[] = [];
  const contextIds = new Set<string>();
  if (contextsSheet) {
    contextsSheet.rows.forEach((row, idx) => {
      const rowNum = idx + 2;
      const ctxId = getCol(row, 'ID podkladu', 'ID', 'id');
      const label = getCol(row, 'Štítek', 'Stitek', 'Label');
      const ctxTitle = getCol(row, 'Nadpis', 'Title');
      const htmlContent = getColRaw(row, 'Obsah (text / HTML)', 'Obsah', 'Text', 'htmlContent').trim();
      const footnotes = parseFootnotes(getColRaw(row, 'Poznámky pod čarou', 'Poznamky', 'Footnotes'));
      const questionNumbers = parseQuestionNumbers(getCol(row, 'Čísla úloh', 'Cisla uloh', 'questionNumbers'));
      const imageUrl = getCol(row, 'URL obrázku', 'Obrázek', 'imageUrl');
      const imageCaption = getCol(row, 'Popisek obrázku', 'imageCaption');
      const isIllustrativeImage = parseBool(getCol(row, 'Ilustrační obrázek', 'isIllustrativeImage'), false);
      const svgMarkup = getColRaw(row, 'SVG kód', 'SVG', 'svgMarkup').trim();

      if (!ctxId && !label && !htmlContent) return;
      const finalCtxId = ctxId || `ctx-${idx + 1}`;
      if (contextIds.has(finalCtxId)) {
        errors.push(`List „Podklady“, řádek ${rowNum}: Duplicitní ID podkladu „${finalCtxId}“.`);
        return;
      }
      contextIds.add(finalCtxId);
      parentContexts.push({
        id: finalCtxId,
        label: label || `VÝCHOZÍ PODKLAD ${idx + 1}`,
        ...(ctxTitle ? { title: ctxTitle } : {}),
        ...(htmlContent ? { htmlContent } : {}),
        ...(footnotes ? { footnotes } : {}),
        ...(imageUrl ? { imageUrl } : {}),
        ...(imageCaption ? { imageCaption } : {}),
        ...(isIllustrativeImage ? { isIllustrativeImage: true } : {}),
        ...(svgMarkup ? { svgMarkup } : {}),
        questionNumbers,
      });
    });
  }

  // 3. Parse Questions
  const questions: CermatQuestion[] = [];
  const usedQuestionIds = new Set<string>();

  questionsSheet.rows.forEach((row, idx) => {
    const rowNum = idx + 2;
    const prompt = getColRaw(row, 'Zadání', 'Zadani', 'Prompt').trim();
    const rawType = getCol(row, 'Typ úlohy', 'Typ', 'Type');
    if (!prompt && !rawType) return;

    const qType = parseQuestionType(rawType);
    if (!qType) {
      errors.push(
        `List „Úlohy“, řádek ${rowNum}: Neplatný typ úlohy „${rawType || '(prázdné)'}“. Povoleno: single_choice, true_false_group, matching, ordering, short_text_input, open_math_step_by_step, geometry_construction.`
      );
      return;
    }
    if (!prompt) {
      errors.push(`List „Úlohy“, řádek ${rowNum}: Zadání úlohy nesmí být prázdné.`);
      return;
    }

    const numVal = Math.round(parseNum(getCol(row, 'Číslo', 'Cislo', 'Number'), idx + 1));
    const number = numVal >= 1 && numVal <= 100 ? numVal : idx + 1;
    const displayNumber = getCol(row, 'Zobrazované číslo', 'Zobrazovane cislo', 'displayNumber') || String(number);
    let qId = `q-${number}`;
    if (usedQuestionIds.has(qId)) {
      qId = `q-${number}-${idx + 1}`;
    }
    usedQuestionIds.add(qId);

    const parentContextId = getCol(row, 'ID podkladu', 'Podklad', 'parentContextId') || undefined;
    if (parentContextId && !contextIds.has(parentContextId)) {
      warnings.push(
        `List „Úlohy“, řádek ${rowNum}: ID podkladu „${parentContextId}“ není v listu „Podklady“.`
      );
    }

    const maxPoints = parseNum(getCol(row, 'Body', 'Max bodů', 'maxPoints'), 1);
    if (maxPoints <= 0 || maxPoints > 50) {
      errors.push(`List „Úlohy“, řádek ${rowNum}: Body musí být kladné číslo (1–50).`);
      return;
    }

    const topic = getCol(row, 'Téma', 'Tema', 'Topic') || undefined;
    const hint = getColRaw(row, 'Nápověda', 'Napoveda', 'Hint').trim() || undefined;
    const itemsRaw = getColRaw(row, 'Možnosti / Výroky / Položky', 'Možnosti', 'Položky', 'Items');
    const answerRaw = getColRaw(row, 'Správná odpověď / Klíč', 'Správná odpověď', 'Klíč', 'Answer').trim();
    const settingsRaw = getColRaw(row, 'Dílčí bodování / Nastavení', 'Dílčí bodování', 'Nastavení', 'Settings').trim();
    const solutionSummary = getColRaw(row, 'Shrnutí řešení', 'Shrnuti reseni', 'solutionSummary').trim() || undefined;
    const solutionSteps = splitLines(getColRaw(row, 'Postup řešení', 'Postup reseni', 'solutionSteps'));
    const imageUrl = getCol(row, 'URL obrázku', 'Obrázek', 'imageUrl') || undefined;
    const imageCaption = getCol(row, 'Popisek obrázku', 'imageCaption') || undefined;
    const isIllustrativeImage = parseBool(getCol(row, 'Ilustrační obrázek', 'isIllustrativeImage'), false);
    const svgMain = getColRaw(row, 'SVG kód', 'SVG', 'svgMarkup').trim() || undefined;
    const svgSolution = getColRaw(row, 'SVG řešení', 'SVG reseni', 'solutionDiagramSvg').trim() || undefined;

    const base = {
      id: qId,
      number,
      displayNumber,
      ...(parentContextId ? { parentContextId } : {}),
      prompt,
      ...(svgMain && qType !== 'geometry_construction' ? { svgMarkup: svgMain } : {}),
      ...(imageUrl ? { imageUrl } : {}),
      ...(imageCaption ? { imageCaption } : {}),
      ...(isIllustrativeImage ? { isIllustrativeImage: true } : {}),
      maxPoints,
      ...(topic ? { topic } : {}),
      ...(hint ? { hint } : {}),
      solutionSteps,
      ...(solutionSummary ? { solutionSummary } : {}),
    };

    if (qType === 'single_choice') {
      const options: CermatSingleChoiceOption[] = [];
      const seenKeys = new Set<string>();
      for (const line of splitLines(itemsRaw)) {
        const m = line.match(/^([A-Ea-e])\s*[:.)]\s*(.+)$/);
        if (!m) {
          errors.push(`List „Úlohy“, řádek ${rowNum}: Možnost „${line}“ musí být ve tvaru „A: Text“.`);
          return;
        }
        const key = m[1].toUpperCase() as CermatOptionKey;
        if (!VALID_OPTION_KEYS.has(key) || seenKeys.has(key)) {
          errors.push(`List „Úlohy“, řádek ${rowNum}: Neplatný nebo duplicitní klíč možnosti „${key}“.`);
          return;
        }
        seenKeys.add(key);
        options.push({ key, text: m[2].trim() });
      }
      if (options.length < 2) {
        errors.push(`List „Úlohy“, řádek ${rowNum}: Úloha s výběrem (single_choice) musí mít alespoň 2 možnosti (A–E).`);
        return;
      }
      const correctKey = answerRaw.toUpperCase() as CermatOptionKey;
      if (!seenKeys.has(correctKey)) {
        errors.push(`List „Úlohy“, řádek ${rowNum}: Správná odpověď „${answerRaw}“ neodpovídá žádné z možností.`);
        return;
      }
      const q: CermatSingleChoiceQuestion = {
        ...base,
        type: 'single_choice',
        options,
        correctKey,
      };
      questions.push(q);
      return;
    }

    if (qType === 'true_false_group') {
      const statements: CermatTrueFalseStatement[] = [];
      for (const [sIdx, line] of splitLines(itemsRaw).entries()) {
        const parts = line.split('|').map((p) => p.trim());
        if (parts.length < 2) {
          errors.push(`List „Úlohy“, řádek ${rowNum}: Výrok „${line}“ musí obsahovat oddělovač „| ANO“ nebo „| NE“.`);
          return;
        }
        const correct = parseBool(parts[parts.length - 1], false);
        const left = parts.slice(0, -1).join(' | ').trim();
        const numMatch = left.match(/^(\d+(?:\.\d+)?)\s*[:.)]\s*(.+)$/);
        const subNumber = numMatch ? numMatch[1] : `${number}.${sIdx + 1}`;
        const text = numMatch ? numMatch[2].trim() : left;
        statements.push({
          id: `${qId}-s${sIdx + 1}`,
          subNumber,
          text,
          correct,
        });
      }
      if (statements.length === 0) {
        errors.push(`List „Úlohy“, řádek ${rowNum}: Úloha ANO/NE musí obsahovat alespoň 1 výrok.`);
        return;
      }
      const pointsByCorrectCount = parsePointsMap(settingsRaw) ?? {
        [statements.length]: maxPoints,
      };
      const q: CermatTrueFalseGroupQuestion = {
        ...base,
        type: 'true_false_group',
        statements,
        scoringRules: { pointsByCorrectCount },
      };
      questions.push(q);
      return;
    }

    if (qType === 'matching') {
      const sections = itemsRaw.replace(/\r\n/g, '\n').split(/^\s*---+\s*$/m);
      if (sections.length < 2) {
        errors.push(
          `List „Úlohy“, řádek ${rowNum}: Úloha přiřazování musí oddělit nabídku (A: ...) a položky (6.1: ... | A) řádkem „---“.`
        );
        return;
      }
      const choices: CermatMatchingChoice[] = [];
      const choiceKeys = new Set<string>();
      for (const line of splitLines(sections[0])) {
        const m = line.match(/^([A-Za-z0-9]{1,8})\s*[:.)]\s*(.+)$/);
        if (!m) {
          errors.push(`List „Úlohy“, řádek ${rowNum}: Nabídka „${line}“ musí být ve tvaru „A: Text“.`);
          return;
        }
        const key = m[1].toUpperCase();
        choiceKeys.add(key);
        choices.push({ key, text: m[2].trim() });
      }
      const items: CermatMatchingItem[] = [];
      for (const [mIdx, line] of splitLines(sections[1]).entries()) {
        const parts = line.split('|').map((p) => p.trim());
        if (parts.length < 2) {
          errors.push(`List „Úlohy“, řádek ${rowNum}: Položka „${line}“ musí končit „| A“ (správný klíč).`);
          return;
        }
        const correctChoiceKey = parts[parts.length - 1].toUpperCase();
        if (!choiceKeys.has(correctChoiceKey)) {
          errors.push(`List „Úlohy“, řádek ${rowNum}: Klíč „${correctChoiceKey}“ není v nabídce.`);
          return;
        }
        const left = parts.slice(0, -1).join(' | ').trim();
        const numMatch = left.match(/^(\d+(?:\.\d+)?)\s*[:.)]\s*(.+)$/);
        const subNumber = numMatch ? numMatch[1] : `${number}.${mIdx + 1}`;
        const itemPrompt = numMatch ? numMatch[2].trim() : left;
        items.push({
          id: `${qId}-m${mIdx + 1}`,
          subNumber,
          prompt: itemPrompt,
          correctChoiceKey,
        });
      }
      if (choices.length < 2 || items.length < 1) {
        errors.push(`List „Úlohy“, řádek ${rowNum}: Přiřazování potřebuje alespoň 2 možnosti a 1 položku.`);
        return;
      }
      const tokens = parseSettingsTokens(settingsRaw);
      const allowDuplicateChoices = parseBool(tokens.opakovani || tokens.allowduplicatechoices || '', false);
      const pointsPerCorrect = tokens.body ? parseNum(tokens.body, 1) : 1;
      const q: CermatMatchingQuestion = {
        ...base,
        type: 'matching',
        choices,
        items,
        allowDuplicateChoices,
        pointsPerCorrect,
      };
      questions.push(q);
      return;
    }

    if (qType === 'ordering') {
      const blocks: CermatOrderingBlock[] = [];
      const blockKeys = new Set<string>();
      for (const line of splitLines(itemsRaw)) {
        const m = line.match(/^([A-Za-z0-9]{1,8})\s*[:.)]\s*(.+)$/);
        if (!m) {
          errors.push(`List „Úlohy“, řádek ${rowNum}: Blok „${line}“ musí být ve tvaru „A: Text bloku“.`);
          return;
        }
        const key = m[1].toUpperCase();
        blockKeys.add(key);
        blocks.push({ key, text: m[2].trim() });
      }
      if (blocks.length < 2) {
        errors.push(`List „Úlohy“, řádek ${rowNum}: Úloha řazení musí mít alespoň 2 bloky.`);
        return;
      }
      const correctOrder = answerRaw
        .split(/[,;\s]+/)
        .map((k) => k.trim().toUpperCase())
        .filter(Boolean);
      if (correctOrder.length !== blocks.length || correctOrder.some((k) => !blockKeys.has(k))) {
        errors.push(
          `List „Úlohy“, řádek ${rowNum}: Správné pořadí „${answerRaw}“ musí obsahovat všechny klíče (${Array.from(blockKeys).join(', ')}).`
        );
        return;
      }
      const adjacentPairPoints = parsePointsMap(settingsRaw);
      const q: CermatOrderingQuestion = {
        ...base,
        type: 'ordering',
        blocks,
        correctOrder,
        scoringRules: {
          fullPoints: maxPoints,
          ...(adjacentPairPoints ? { adjacentPairPoints } : {}),
        },
      };
      questions.push(q);
      return;
    }

    if (qType === 'short_text_input') {
      const tokens = parseSettingsTokens(settingsRaw);
      const defaultMode: 'text' | 'math' =
        normalizeKey(tokens.rezim || '') === 'math' || subject === 'ma' ? 'math' : 'text';
      const fields: CermatShortTextField[] = [];
      const itemLines = splitLines(itemsRaw);

      if (itemLines.length > 0) {
        for (const [fIdx, line] of itemLines.entries()) {
          const parts = line.split('|').map((p) => p.trim());
          if (parts.length < 2) {
            errors.push(
              `List „Úlohy“, řádek ${rowNum}: Pole „${line}“ zapište ve tvaru „2.1 | Popisek | odpověď1; odpověď2 | math“.`
            );
            return;
          }
          let subNumber: string | undefined;
          let label = '';
          let acceptedRaw = '';
          let modeRaw = '';
          let extraRaw = '';

          if (parts.length === 2) {
            label = parts[0];
            acceptedRaw = parts[1];
          } else {
            subNumber = parts[0] || undefined;
            label = parts[1];
            acceptedRaw = parts[2];
            modeRaw = parts[3] || '';
            extraRaw = parts[4] || '';
          }

          const acceptedAnswers = acceptedRaw
            .split(';')
            .map((a) => a.trim())
            .filter(Boolean);
          if (acceptedAnswers.length === 0) {
            errors.push(`List „Úlohy“, řádek ${rowNum}: Pole „${line}“ nemá žádnou uznanou odpověď.`);
            return;
          }
          const evalMode: 'text' | 'math' =
            normalizeKey(modeRaw) === 'math'
              ? 'math'
              : normalizeKey(modeRaw) === 'text'
                ? 'text'
                : defaultMode;

          const extraTokens = parseSettingsTokens(extraRaw.replace(/,/g, ';'));
          fields.push({
            id: `${qId}-f${fIdx + 1}`,
            ...(subNumber ? { subNumber } : {}),
            ...(label ? { label } : {}),
            ...(extraTokens.prefix ? { prefix: extraTokens.prefix } : {}),
            ...(extraTokens.suffix ? { suffix: extraTokens.suffix } : {}),
            ...(parseBool(extraTokens.citlive || '', false) ? { caseSensitive: true } : {}),
            acceptedAnswers,
            evaluationMode: evalMode,
          });
        }
      } else {
        const acceptedAnswers = answerRaw
          .split(';')
          .map((a) => a.trim())
          .filter(Boolean);
        if (acceptedAnswers.length === 0) {
          errors.push(`List „Úlohy“, řádek ${rowNum}: Krátká odpověď musí mít vyplněnou „Správnou odpověď / Klíč“ nebo pole v „Možnosti“.`);
          return;
        }
        fields.push({
          id: `${qId}-f1`,
          label: 'Výsledek',
          acceptedAnswers,
          evaluationMode: defaultMode,
        });
      }

      const unorderedSet = parseBool(tokens.libovolne_poradi || '', false);
      const showMathToolbar = parseBool(tokens.lista || '', subject === 'ma');
      const tablePart = settingsRaw.includes('tabulka:')
        ? settingsRaw.split('tabulka:')[1]
        : '';
      const pointsByCorrectCount = tablePart ? parsePointsMap(tablePart) : undefined;
      const scoringRules =
        tokens.body_za_pole || tokens.penalizace_navic || tokens.penalizace_chybi || pointsByCorrectCount
          ? {
              ...(tokens.body_za_pole ? { pointsPerCorrect: parseNum(tokens.body_za_pole, 1) } : {}),
              ...(tokens.penalizace_navic ? { penaltyPerExtra: parseNum(tokens.penalizace_navic, 0) } : {}),
              ...(tokens.penalizace_chybi ? { penaltyPerMissing: parseNum(tokens.penalizace_chybi, 0) } : {}),
              ...(pointsByCorrectCount ? { pointsByCorrectCount } : {}),
            }
          : undefined;

      const q: CermatShortTextInputQuestion = {
        ...base,
        type: 'short_text_input',
        fields,
        ...(unorderedSet ? { unorderedSet: true } : {}),
        ...(showMathToolbar ? { showMathToolbar: true } : {}),
        ...(scoringRules ? { scoringRules } : {}),
      };
      questions.push(q);
      return;
    }

    if (qType === 'open_math_step_by_step') {
      const sections = itemsRaw.replace(/\r\n/g, '\n').split(/^\s*---+\s*$/m);
      const resultFields: CermatOpenMathResultField[] = [];
      for (const [rIdx, line] of splitLines(sections[0] || '').entries()) {
        const parts = line.split('|').map((p) => p.trim());
        if (parts.length < 2) {
          errors.push(
            `List „Úlohy“, řádek ${rowNum}: Výsledkové pole „${line}“ zapište jako „id | Popisek | odpověď1; odpověď2 | jednotka | math“.`
          );
          return;
        }
        const rfId = parts.length >= 3 ? parts[0] || `res-${rIdx + 1}` : `res-${rIdx + 1}`;
        const label = parts.length >= 3 ? parts[1] : parts[0];
        const acceptedAnswers = (parts.length >= 3 ? parts[2] : parts[1])
          .split(';')
          .map((a) => a.trim())
          .filter(Boolean);
        const unit = parts[3] || undefined;
        const evalMode: 'math' | 'text' = normalizeKey(parts[4] || '') === 'text' ? 'text' : 'math';
        if (acceptedAnswers.length === 0) {
          errors.push(`List „Úlohy“, řádek ${rowNum}: Výsledkové pole „${label}“ nemá uznanou odpověď.`);
          return;
        }
        resultFields.push({
          id: rfId,
          label: label || `Výsledek ${rIdx + 1}`,
          acceptedAnswers,
          ...(unit ? { unit } : {}),
          evaluationMode: evalMode,
        });
      }
      if (resultFields.length === 0 && answerRaw) {
        resultFields.push({
          id: 'res-1',
          label: 'Výsledek',
          acceptedAnswers: answerRaw.split(';').map((a) => a.trim()).filter(Boolean),
          evaluationMode: 'math',
        });
      }
      if (resultFields.length === 0) {
        errors.push(`List „Úlohy“, řádek ${rowNum}: Otevřená matematika musí mít alespoň 1 výsledkové pole.`);
        return;
      }

      const intermediateChecks: CermatOpenMathIntermediateCheck[] = [];
      if (sections[1]) {
        for (const [iIdx, line] of splitLines(sections[1]).entries()) {
          const parts = line.split('|').map((p) => p.trim());
          if (parts.length >= 3) {
            const icId = parts[0] || `step-${iIdx + 1}`;
            const label = parts[1];
            const acceptedAnswers = parts[2].split(';').map((a) => a.trim()).filter(Boolean);
            const pts = parseNum(parts[3] || '1', 1);
            if (label && acceptedAnswers.length > 0) {
              intermediateChecks.push({ id: icId, label, acceptedAnswers, points: pts });
            }
          }
        }
      }

      const tokens = parseSettingsTokens(settingsRaw);
      const allowNotesWorkspace = parseBool(tokens.poznamky || '', true);
      const scoringRules =
        tokens.body_za_pole || tokens.vse_povinne
          ? {
              ...(tokens.body_za_pole ? { pointsPerResultField: parseNum(tokens.body_za_pole, 1) } : {}),
              ...(tokens.vse_povinne ? { allRequiredForFullPoints: parseBool(tokens.vse_povinne, false) } : {}),
            }
          : undefined;

      const q: CermatOpenMathStepByStepQuestion = {
        ...base,
        type: 'open_math_step_by_step',
        resultFields,
        ...(intermediateChecks.length > 0 ? { intermediateChecks } : {}),
        allowNotesWorkspace,
        ...(scoringRules ? { scoringRules } : {}),
      };
      questions.push(q);
      return;
    }

    // geometry_construction
    const selfAssessmentRubric: CermatGeometryRubricItem[] = [];
    for (const [rIdx, line] of splitLines(itemsRaw).entries()) {
      const parts = line.split('|').map((p) => p.trim());
      const criterion = parts[0];
      const pts = parseNum(parts[1] || '1', 1);
      if (criterion) {
        selfAssessmentRubric.push({
          id: `${qId}-r${rIdx + 1}`,
          criterion,
          points: pts,
        });
      }
    }

    let controlSubquestion: CermatGeometryControlSubquestion | undefined;
    if (answerRaw) {
      const parts = answerRaw.split('|').map((p) => p.trim());
      if (parts.length >= 3) {
        const csPrompt = parts[0];
        const csType = normalizeKey(parts[1]) === 'single_choice' ? 'single_choice' : 'number';
        const csPoints = parseNum(parts[3] || '1', 1);
        if (csType === 'single_choice') {
          const correctKey = parts[2].toUpperCase();
          const optsRaw = parts[4] || '';
          const options = optsRaw
            .split(';')
            .map((o) => o.trim())
            .filter(Boolean)
            .map((o) => {
              const m = o.match(/^([A-Za-z0-9]{1,8})\s*[:.)]\s*(.+)$/);
              return m ? { key: m[1].toUpperCase(), text: m[2].trim() } : null;
            })
            .filter((x): x is { key: string; text: string } => x !== null);
          controlSubquestion = {
            prompt: csPrompt,
            inputType: 'single_choice',
            options,
            correctKey,
            points: csPoints,
          };
        } else {
          const acceptedAnswers = parts[2].split(';').map((a) => a.trim()).filter(Boolean);
          controlSubquestion = {
            prompt: csPrompt,
            inputType: 'number',
            acceptedAnswers,
            points: csPoints,
          };
        }
      }
    }

    const q: CermatGeometryConstructionQuestion = {
      ...base,
      type: 'geometry_construction',
      ...(svgMain ? { printableDiagramSvg: svgMain } : {}),
      ...(svgSolution ? { solutionDiagramSvg: svgSolution } : {}),
      ...(controlSubquestion ? { controlSubquestion } : {}),
      selfAssessmentRubric,
    };
    questions.push(q);
  });

  if (questions.length === 0) {
    errors.push('List „Úlohy“ neobsahuje žádnou platnou úlohu.');
  }

  const totalPoints = questions.reduce((sum, q) => sum + q.maxPoints, 0);
  const declaredMaxPoints = Math.round(parseNum(getMeta(meta, 'Maximum bodů', 'Max bodů', 'maxPoints'), totalPoints || 50));
  const declaredCount = Math.round(parseNum(getMeta(meta, 'Počet úloh', 'Pocet uloh', 'officialQuestionCount'), questions.length || 1));

  if (errors.length > 0) {
    return {
      test: null,
      errors,
      warnings,
      summary: null,
    };
  }

  const test: CermatTest = {
    id,
    slug: id,
    title,
    subject,
    year,
    termLabel,
    officialQuestionCount: Math.max(1, declaredCount),
    maxPoints: Math.max(1, declaredMaxPoints),
    timeLimitMinutes: Math.max(1, Math.min(300, timeLimitMinutes)),
    description,
    isPublic,
    isHidden,
    parentContexts,
    questions,
  };

  return {
    test,
    errors: [],
    warnings,
    summary: {
      title: test.title,
      subject: test.subject,
      contextsCount: test.parentContexts.length,
      questionsCount: test.questions.length,
      totalPoints,
    },
  };
}

export async function parseCermatExcelFile(file: File): Promise<CermatExcelParseResult> {
  const buffer = await file.arrayBuffer();
  return parseCermatExcelBuffer(buffer);
}
