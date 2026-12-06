import type { CermatTest } from '../types/cermat';

/**
 * Authentic CERMAT-style 9th-grade entrance exam didactic tests:
 * - Matematika – 2026 (1. řádný termín)
 * - Matematika – 2025 (1. řádný termín)
 *
 * Each test has 16 questions, total 50 points, 70 minutes.
 * All inline SVGs use presentation attributes only (no <style>, <script>, or url()).
 */

export const CERMAT_TEST_MA_2026_1: CermatTest = {
  id: 'ma-2026-riadny-1',
  slug: 'ma-2026-riadny-1',
  title: 'Matematika – 2026 (1. řádný termín)',
  subject: 'ma',
  year: 2026,
  termLabel: '2026 – 1. řádný termín',
  officialQuestionCount: 16,
  maxPoints: 50,
  timeLimitMinutes: 70,
  description:
    'Kompletní didaktický test z matematiky ve formátu jednotné přijímací zkoušky (16 úloh, 50 bodů, 70 minut). Zahrnuje zlomky, algebraické výrazy, rovnice a soustavy, práci s grafy, konstrukční rýsování, planimetrii, stereometrii i gradované úlohy.',
  isPublic: true,
  parentContexts: [
    {
      id: 'ma26-ctx-1',
      label: 'VÝCHOZÍ GRAF K ÚLOHÁM 7 A 8',
      title: 'Prodej vstupenek v městském kině (pondělí až pátek)',
      questionNumbers: [7, 8],
      htmlContent:
        '<p>Sloupcový graf znázorňuje počet prodaných vstupenek v městském kině v jednotlivých pracovních dnech jednoho týdne. Za všech pět dnů se prodalo celkem <strong>500 vstupenek</strong>.</p>',
      isIllustrativeImage: true,
      svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 250" role="img" aria-label="Sloupcový graf počtu prodaných vstupenek od pondělí do pátku">
  <rect x="0" y="0" width="460" height="250" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1"/>
  <text x="230" y="22" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="#1E1B18">Počet prodaných vstupenek v pracovním týdnu</text>
  <line x1="56" y1="200" x2="430" y2="200" stroke="#374151" stroke-width="1.5"/>
  <line x1="56" y1="36" x2="56" y2="200" stroke="#374151" stroke-width="1.5"/>
  <line x1="56" y1="166" x2="430" y2="166" stroke="#E5E7EB" stroke-width="1" stroke-dasharray="4 4"/>
  <line x1="56" y1="132" x2="430" y2="132" stroke="#E5E7EB" stroke-width="1" stroke-dasharray="4 4"/>
  <line x1="56" y1="98" x2="430" y2="98" stroke="#E5E7EB" stroke-width="1" stroke-dasharray="4 4"/>
  <line x1="56" y1="64" x2="430" y2="64" stroke="#E5E7EB" stroke-width="1" stroke-dasharray="4 4"/>
  <text x="48" y="204" text-anchor="end" font-family="sans-serif" font-size="11" fill="#4B5563">0</text>
  <text x="48" y="170" text-anchor="end" font-family="sans-serif" font-size="11" fill="#4B5563">40</text>
  <text x="48" y="136" text-anchor="end" font-family="sans-serif" font-size="11" fill="#4B5563">80</text>
  <text x="48" y="102" text-anchor="end" font-family="sans-serif" font-size="11" fill="#4B5563">120</text>
  <text x="48" y="68" text-anchor="end" font-family="sans-serif" font-size="11" fill="#4B5563">160</text>
  <rect x="78" y="132" width="44" height="68" rx="4" fill="#2B44B8"/>
  <text x="100" y="125" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="700" fill="#1E1B18">80</text>
  <text x="100" y="218" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#374151">Po</text>
  <rect x="148" y="149" width="44" height="51" rx="4" fill="#2B44B8"/>
  <text x="170" y="142" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="700" fill="#1E1B18">60</text>
  <text x="170" y="218" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#374151">Út</text>
  <rect x="218" y="115" width="44" height="85" rx="4" fill="#2B44B8"/>
  <text x="240" y="108" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="700" fill="#1E1B18">100</text>
  <text x="240" y="218" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#374151">St</text>
  <rect x="288" y="123.5" width="44" height="76.5" rx="4" fill="#2B44B8"/>
  <text x="310" y="116" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="700" fill="#1E1B18">90</text>
  <text x="310" y="218" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#374151">Čt</text>
  <rect x="358" y="55.5" width="44" height="144.5" rx="4" fill="#B80053"/>
  <text x="380" y="48" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="700" fill="#B80053">170</text>
  <text x="380" y="218" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#374151">Pá</text>
</svg>`,
    },
    {
      id: 'ma26-ctx-2',
      label: 'VÝCHOZÍ OBRÁZEK A TEXT K ÚLOHÁM 11 A 12',
      title: 'Obdélník ABCD s vepsaným trojúhelníkem ABE',
      questionNumbers: [11, 12],
      htmlContent:
        '<p>Na obrázku je obdélník $ABCD$ o rozměrech $|AB| = 12\\text{ cm}$ a $|BC| = 8\\text{ cm}$. Bod $E$ je střed strany $CD$ (platí tedy $|DE| = |EC| = 6\\text{ cm}$).</p>',
      isIllustrativeImage: true,
      svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 240" role="img" aria-label="Obdélník ABCD s rozměry 12 cm a 8 cm a vybarveným trojúhelníkem ABE">
  <rect x="0" y="0" width="420" height="240" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1"/>
  <rect x="70" y="50" width="280" height="140" fill="#F9FAFB" stroke="#1E1B18" stroke-width="2"/>
  <polygon points="70,190 350,190 210,50" fill="#DBEAFE" stroke="#2B44B8" stroke-width="2.2"/>
  <rect x="70" y="50" width="12" height="12" fill="none" stroke="#6B7280" stroke-width="1.2"/>
  <rect x="338" y="50" width="12" height="12" fill="none" stroke="#6B7280" stroke-width="1.2"/>
  <circle cx="210" cy="50" r="3.5" fill="#2B44B8"/>
  <text x="56" y="202" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">A</text>
  <text x="358" y="202" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">B</text>
  <text x="358" y="48" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">C</text>
  <text x="55" y="48" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">D</text>
  <text x="210" y="38" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#2B44B8">E</text>
  <text x="210" y="216" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#374151">12 cm</text>
  <text x="384" y="124" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#374151">8 cm</text>
  <text x="140" y="42" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#4B5563">6 cm</text>
  <text x="280" y="42" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#4B5563">6 cm</text>
</svg>`,
    },
    {
      id: 'ma26-ctx-3',
      label: 'VÝCHOZÍ OBRÁZEK A TEXT K ÚLOHÁM 13 A 14',
      title: 'Kolmý trojboký hranol s pravoúhlou podstavou',
      questionNumbers: [13, 14],
      htmlContent:
        '<p>Kolmý trojboký hranol má jako podstavu pravoúhlý trojúhelník s odvěsnami $a = 6\\text{ cm}$ a $b = 8\\text{ cm}$ (přepona $c = 10\\text{ cm}$). Výška hranolu je $v = 15\\text{ cm}$.</p>',
      isIllustrativeImage: true,
      svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 250" role="img" aria-label="Kolmý trojboký hranol s podstavou o stranách 6 cm, 8 cm, 10 cm a výškou 15 cm">
  <rect x="0" y="0" width="420" height="250" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1"/>
  <polygon points="110,80 280,80 175,32" fill="#EFF6FF" stroke="#1E1B18" stroke-width="2"/>
  <line x1="110" y1="80" x2="110" y2="200" stroke="#1E1B18" stroke-width="2"/>
  <line x1="280" y1="80" x2="280" y2="200" stroke="#1E1B18" stroke-width="2"/>
  <line x1="175" y1="32" x2="175" y2="152" stroke="#6B7280" stroke-width="1.6" stroke-dasharray="5 4"/>
  <line x1="110" y1="200" x2="280" y2="200" stroke="#1E1B18" stroke-width="2"/>
  <line x1="110" y1="200" x2="175" y2="152" stroke="#6B7280" stroke-width="1.6" stroke-dasharray="5 4"/>
  <line x1="280" y1="200" x2="175" y2="152" stroke="#6B7280" stroke-width="1.6" stroke-dasharray="5 4"/>
  <polyline points="164,37 174,45 185,37" fill="none" stroke="#B80053" stroke-width="1.6"/>
  <text x="128" y="48" font-family="sans-serif" font-size="12" font-weight="600" fill="#2B44B8">a = 6 cm</text>
  <text x="235" y="48" font-family="sans-serif" font-size="12" font-weight="600" fill="#2B44B8">b = 8 cm</text>
  <text x="195" y="98" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="600" fill="#374151">c = 10 cm</text>
  <text x="325" y="144" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="#B80053">v = 15 cm</text>
  <line x1="292" y1="80" x2="292" y2="200" stroke="#B80053" stroke-width="1.2" stroke-dasharray="3 3"/>
</svg>`,
    },
  ],
  questions: [
    // Q1 (1 pt)
    {
      id: 'ma26-q1',
      number: 1,
      displayNumber: '1',
      type: 'short_text_input',
      prompt: 'Vypočítejte výsledek v litrech: $$0{,}45\\text{ m}^3 - 180\\text{ dm}^3 + 35\\text{ l}$$',
      maxPoints: 1,
      topic: 'Převody jednotek objemu',
      showMathToolbar: true,
      scoringRules: { pointsPerCorrect: 1 },
      fields: [
        {
          id: '1.1',
          label: 'Výsledek',
          suffix: 'l',
          placeholder: 'zadejte číslo',
          acceptedAnswers: ['305'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        'Převedeme všechny objemy na litry ($1\\text{ dm}^3 = 1\\text{ l}$, $1\\text{ m}^3 = 1\\,000\\text{ l}$).',
        '$0{,}45\\text{ m}^3 = 450\\text{ l}$ a $180\\text{ dm}^3 = 180\\text{ l}$.',
        'Vypočítáme: $450 - 180 + 35 = 270 + 35 = 305\\text{ l}$.',
      ],
    },

    // Q2 (2 pts)
    {
      id: 'ma26-q2',
      number: 2,
      displayNumber: '2',
      type: 'short_text_input',
      prompt: 'Vypočítejte a výsledek zapište v základním tvaru zlomku nebo desetinným číslem:',
      maxPoints: 2,
      topic: 'Zlomky a pořadí operací',
      showMathToolbar: true,
      scoringRules: { pointsPerCorrect: 1 },
      fields: [
        {
          id: '2.1',
          subNumber: '2.1',
          label: '$\\dfrac{3}{4} - \\dfrac{5}{8} \\cdot \\dfrac{2}{5} =$',
          placeholder: 'např. 1/2',
          acceptedAnswers: ['1/2', '0,5', '0.5'],
          evaluationMode: 'math',
        },
        {
          id: '2.2',
          subNumber: '2.2',
          label: '$\\left(\\dfrac{2}{3} + \\dfrac{5}{6}\\right) : \\dfrac{3}{4} =$',
          placeholder: 'výsledek',
          acceptedAnswers: ['2'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        '2.1: Nejprve násobíme: $\\dfrac{5}{8} \\cdot \\dfrac{2}{5} = \\dfrac{2}{8} = \\dfrac{1}{4}$. Poté odečteme: $\\dfrac{3}{4} - \\dfrac{1}{4} = \\dfrac{2}{4} = \\dfrac{1}{2} = 0{,}5$.',
        '2.2: V závorce převedeme na společného jmenovatele: $\\dfrac{4}{6} + \\dfrac{5}{6} = \\dfrac{9}{6} = \\dfrac{3}{2}$. Dělení převedeme na násobení převráceným zlomkem: $\\dfrac{3}{2} \\cdot \\dfrac{4}{3} = 2$.',
      ],
    },

    // Q3 (3 pts)
    {
      id: 'ma26-q3',
      number: 3,
      displayNumber: '3',
      type: 'short_text_input',
      prompt: 'Upravte a rozložte následující algebraické výrazy:',
      maxPoints: 3,
      topic: 'Algebraické výrazy a rozklad na součin',
      showMathToolbar: true,
      scoringRules: { pointsPerCorrect: 1 },
      fields: [
        {
          id: '3.1',
          subNumber: '3.1',
          label: 'Rozložte výraz $1 - 16n^2$ na součin pomocí vzorce:',
          placeholder: 'např. (1-4n)(1+4n)',
          acceptedAnswers: ['(1-4n)(1+4n)'],
          evaluationMode: 'math',
        },
        {
          id: '3.2',
          subNumber: '3.2',
          label: 'Zjednodušte bez závorek: $(2x - 3)^2 - 4x(x - 5) =$',
          placeholder: 'zjednodušený výraz',
          acceptedAnswers: ['8x+9'],
          evaluationMode: 'math',
        },
        {
          id: '3.3',
          subNumber: '3.3',
          label: 'Zjednodušte bez závorek: $(3a + 2b)^2 - 12ab =$',
          placeholder: 'zjednodušený výraz',
          acceptedAnswers: ['9a^2+4b^2'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        '3.1: Použijeme vzorec $a^2 - b^2 = (a - b)(a + b)$ pro $a = 1$ a $b = 4n$: $1 - 16n^2 = (1 - 4n)(1 + 4n)$.',
        '3.2: $(2x - 3)^2 - 4x(x - 5) = 4x^2 - 12x + 9 - 4x^2 + 20x = 8x + 9$.',
        '3.3: $(3a + 2b)^2 - 12ab = 9a^2 + 12ab + 4b^2 - 12ab = 9a^2 + 4b^2$.',
      ],
    },

    // Q4 (4 pts)
    {
      id: 'ma26-q4',
      number: 4,
      displayNumber: '4',
      type: 'open_math_step_by_step',
      prompt:
        'Vyřešte obě lineární rovnice (svůj postup si můžete zapsat do poznámkového bloku a výsledné kořeny zapište do polí níže):<br/><strong>4.1)</strong> $\\dfrac{2x - 1}{3} - \\dfrac{x + 2}{6} = \\dfrac{5}{6}$<br/><strong>4.2)</strong> $3(2y - 5) - 4(y - 2) = 9$',
      maxPoints: 4,
      topic: 'Lineární rovnice',
      allowNotesWorkspace: true,
      scoringRules: { pointsPerResultField: 2 },
      resultFields: [
        {
          id: '4.1',
          label: '4.1) $x =$',
          acceptedAnswers: ['3'],
          evaluationMode: 'math',
        },
        {
          id: '4.2',
          label: '4.2) $y =$',
          acceptedAnswers: ['8'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        '4.1: Celou rovnici vynásobíme společným jmenovatelem $6$: $2(2x - 1) - (x + 2) = 5$.',
        '4.1: Odstraníme závorky: $4x - 2 - x - 2 = 5 \\Rightarrow 3x - 4 = 5 \\Rightarrow 3x = 9 \\Rightarrow x = 3$.',
        '4.2: Roznásobíme závorky: $6y - 15 - 4y + 8 = 9 \\Rightarrow 2y - 7 = 9 \\Rightarrow 2y = 16 \\Rightarrow y = 8$.',
      ],
    },

    // Q5 (4 pts)
    {
      id: 'ma26-q5',
      number: 5,
      displayNumber: '5',
      type: 'open_math_step_by_step',
      prompt:
        'Vyřešte soustavu dvou lineárních rovnic o dvou neznámých: $$\\begin{aligned} 2x + 3y &= 19 \\\\ 5x - y &= 5 \\end{aligned}$$',
      maxPoints: 4,
      topic: 'Soustavy dvou lineárních rovnic',
      allowNotesWorkspace: true,
      scoringRules: { pointsPerResultField: 2 },
      resultFields: [
        {
          id: 'x',
          label: '$x =$',
          acceptedAnswers: ['2'],
          evaluationMode: 'math',
        },
        {
          id: 'y',
          label: '$y =$',
          acceptedAnswers: ['5'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        'Z druhé rovnice vyjádříme neznámou $y$: $y = 5x - 5$.',
        'Dosadíme do první rovnice: $2x + 3(5x - 5) = 19 \\Rightarrow 2x + 15x - 15 = 19 \\Rightarrow 17x = 34 \\Rightarrow x = 2$.',
        'Dopočítáme $y$: $y = 5 \\cdot 2 - 5 = 5$.',
        'Zkouška: $2\\cdot 2 + 3\\cdot 5 = 4 + 15 = 19$ a $5\\cdot 2 - 5 = 5$. Řešením je dvojice $x = 2$, $y = 5$.',
      ],
    },

    // Q6 (3 pts)
    {
      id: 'ma26-q6',
      number: 6,
      displayNumber: '6',
      type: 'short_text_input',
      prompt:
        'Horské kolo původně stálo $12\\,000\\text{ Kč}$. V jarní akci bylo zlevněno o $15\\,\\%$. Později obchodník zlevněnou cenu ještě jednou snížil, tentokrát o $10\\,\\%$.',
      maxPoints: 3,
      topic: 'Slovní úlohy na procenta',
      showMathToolbar: true,
      scoringRules: { pointsPerCorrect: 1 },
      fields: [
        {
          id: '6.1',
          subNumber: '6.1',
          label: 'O kolik korun bylo kolo zlevněno v jarní akci?',
          suffix: 'Kč',
          placeholder: 'částka v Kč',
          acceptedAnswers: ['1800'],
          evaluationMode: 'math',
        },
        {
          id: '6.2',
          subNumber: '6.2',
          label: 'Jaká byla výsledná cena kola po druhém zlevnění?',
          suffix: 'Kč',
          placeholder: 'částka v Kč',
          acceptedAnswers: ['9180'],
          evaluationMode: 'math',
        },
        {
          id: '6.3',
          subNumber: '6.3',
          label: 'O kolik procent celkově klesla cena oproti původní ceně $12\\,000\\text{ Kč}$?',
          suffix: '%',
          placeholder: 'např. 23,5',
          acceptedAnswers: ['23,5', '23.5', '47/2'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        '6.1: $15\\,\\%$ z $12\\,000\\text{ Kč} = 0{,}15 \\cdot 12\\,000 = 1\\,800\\text{ Kč}$. Cena po prvním zlevnění je $10\\,200\\text{ Kč}$.',
        '6.2: Druhá sleva činí $10\\,\\%$ z $10\\,200\\text{ Kč} = 1\\,020\\text{ Kč}$. Výsledná cena je $10\\,200 - 1\\,020 = 9\\,180\\text{ Kč}$.',
        '6.3: Celkový pokles je $12\\,000 - 9\\,180 = 2\\,820\\text{ Kč}$. V procentech: $\\dfrac{2\\,820}{12\\,000} \\cdot 100\\,\\% = 23{,}5\\,\\%$.',
      ],
    },

    // Q7 (2 pts, ctx-1)
    {
      id: 'ma26-q7',
      number: 7,
      displayNumber: '7',
      type: 'short_text_input',
      parentContextId: 'ma26-ctx-1',
      prompt: 'Na základě výchozího grafu vypočítejte:',
      maxPoints: 2,
      topic: 'Statistika a práce s grafem',
      showMathToolbar: true,
      scoringRules: { pointsPerCorrect: 1 },
      fields: [
        {
          id: '7.1',
          subNumber: '7.1',
          label: 'Průměrný počet prodaných vstupenek za jeden pracovní den (pondělí až pátek):',
          suffix: 'vstupenek',
          placeholder: 'počet',
          acceptedAnswers: ['100'],
          evaluationMode: 'math',
        },
        {
          id: '7.2',
          subNumber: '7.2',
          label: 'Kolik procent ze všech $500$ prodaných vstupenek se prodalo v pátek?',
          suffix: '%',
          placeholder: 'procenta',
          acceptedAnswers: ['34'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        '7.1: Součet všech vstupenek je $80 + 60 + 100 + 90 + 170 = 500$. Aritmetický průměr za $5$ dnů je $\\dfrac{500}{5} = 100$ vstupenek.',
        '7.2: V pátek se prodalo $170$ vstupenek z celkových $500$: $\\dfrac{170}{500} = \\dfrac{34}{100} = 34\\,\\%$.',
      ],
    },

    // Q8 (2 pts, ctx-1)
    {
      id: 'ma26-q8',
      number: 8,
      displayNumber: '8',
      type: 'single_choice',
      parentContextId: 'ma26-ctx-1',
      prompt: 'O kolik procent více vstupenek se prodalo ve čtvrtek než v úterý?',
      maxPoints: 2,
      topic: 'Procenta a srovnávání dat z grafu',
      options: [
        { key: 'A', text: 'o $25\\,\\%$' },
        { key: 'B', text: 'o $30\\,\\%$' },
        { key: 'C', text: 'o $33{,}3\\,\\%$' },
        { key: 'D', text: 'o $50\\,\\%$' },
        { key: 'E', text: 'o $150\\,\\%$' },
      ],
      correctKey: 'D',
      solutionSteps: [
        'V úterý se prodalo $60$ vstupenek (základ $100\\,\\%$) a ve čtvrtek $90$ vstupenek.',
        'Rozdíl činí $90 - 60 = 30$ vstupenek.',
        'Poměr rozdílu k úternímu základu: $\\dfrac{30}{60} = 0{,}5 = 50\\,\\%$. Správná odpověď je D.',
      ],
    },

    // Q9 (4 pts – geometry construction 1)
    {
      id: 'ma26-q9',
      number: 9,
      displayNumber: '9',
      type: 'geometry_construction',
      prompt:
        'V rovině je dána úsečka $AB$ délky $|AB| = 7\\text{ cm}$. Sestrojte na papír pravoúhlý trojúhelník $ABC$ s pravým úhlem při vrcholu $C$ tak, aby délka odvěsny $BC$ byla $a = 4\\text{ cm}$.',
      maxPoints: 4,
      topic: 'Konstrukční geometrie – Thaletova kružnice',
      isIllustrativeImage: true,
      printableDiagramSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 190" role="img" aria-label="Zadání konstrukce: úsečka AB délky 7 cm">
  <rect x="0" y="0" width="420" height="190" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1"/>
  <line x1="90" y1="115" x2="330" y2="115" stroke="#1E1B18" stroke-width="2.2"/>
  <line x1="90" y1="108" x2="90" y2="122" stroke="#1E1B18" stroke-width="2"/>
  <line x1="330" y1="108" x2="330" y2="122" stroke="#1E1B18" stroke-width="2"/>
  <text x="86" y="142" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">A</text>
  <text x="334" y="142" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">B</text>
  <text x="210" y="103" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#4B5563">|AB| = 7 cm</text>
</svg>`,
      solutionDiagramSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 290" role="img" aria-label="Vzorová konstrukce pravoúhlého trojúhelníku ABC pomocí Thaletovy kružnice">
  <rect x="0" y="0" width="420" height="290" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1"/>
  <circle cx="210" cy="145" r="120" fill="none" stroke="#2B44B8" stroke-width="1.4" stroke-dasharray="5 4"/>
  <path d="M 218,67 A 137,137 0 0,1 278,19" fill="none" stroke="#B80053" stroke-width="1.4" stroke-dasharray="5 4"/>
  <path d="M 218,223 A 137,137 0 0,0 278,271" fill="none" stroke="#B80053" stroke-width="1.4" stroke-dasharray="5 4"/>
  <line x1="210" y1="138" x2="210" y2="152" stroke="#2B44B8" stroke-width="1.8"/>
  <polygon points="90,145 330,145 251.6,32.5" fill="#DBEAFE" fill-opacity="0.45" stroke="#1E1B18" stroke-width="2.4"/>
  <polygon points="90,145 330,145 251.6,257.5" fill="none" stroke="#6B7280" stroke-width="1.4" stroke-dasharray="4 4"/>
  <circle cx="251.6" cy="32.5" r="3.5" fill="#B80053"/>
  <circle cx="251.6" cy="257.5" r="3" fill="#6B7280"/>
  <circle cx="210" cy="145" r="3" fill="#2B44B8"/>
  <text x="78" y="150" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">A</text>
  <text x="338" y="150" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">B</text>
  <text x="210" y="166" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="700" fill="#2B44B8">S</text>
  <text x="256" y="25" font-family="sans-serif" font-size="14" font-weight="700" fill="#B80053">C</text>
  <text x="258" y="274" font-family="sans-serif" font-size="12" fill="#6B7280">C'</text>
  <text x="112" y="54" font-family="sans-serif" font-size="11" fill="#2B44B8">k₁ (Thaletova)</text>
  <text x="304" y="84" font-family="sans-serif" font-size="11" fill="#B80053">k₂ (r = 4 cm)</text>
</svg>`,
      controlSubquestion: {
        prompt: 'Kolik různých trojúhelníků $ABC$ v celé rovině splňuje zadané podmínky (pokud není určena polorovina)?',
        inputType: 'single_choice',
        options: [
          { key: 'A', text: '0 řešení' },
          { key: 'B', text: '1 řešení' },
          { key: 'C', text: '2 řešení' },
          { key: 'D', text: 'nekonečně mnoho řešení' },
        ],
        correctKey: 'C',
        points: 1,
      },
      selfAssessmentRubric: [
        {
          id: 'ma26-q9-r1',
          criterion: 'Sestrojil(a) jsem přesný střed $S$ úsečky $AB$ a Thaletovu kružnici $k_1(S; 3{,}5\\text{ cm})$.',
          points: 1,
        },
        {
          id: 'ma26-q9-r2',
          criterion: 'Sestrojil(a) jsem oblouk kružnice $k_2(B; 4\\text{ cm})$ a našel(a) vrchol $C$ jako průsečík $k_1 \\cap k_2$.',
          points: 1,
        },
        {
          id: 'ma26-q9-r3',
          criterion: 'Narýsoval(a) a zřetelně obtáhl(a) jsem celý pravoúhlý trojúhelník $ABC$ s označenými vrcholy.',
          points: 1,
        },
      ],
      solutionSteps: [
        'Protože má být úhel při vrcholu $C$ pravý, leží vrchol $C$ na Thaletově kružnici $k_1$ nad průměrem $AB$ se středem $S$ a poloměrem $r_1 = 3{,}5\\text{ cm}$.',
        'Délka strany $BC$ je $4\\text{ cm}$, proto vrchol $C$ leží zároveň na kružnici $k_2(B; 4\\text{ cm})$.',
        'Kružnice $k_1$ a $k_2$ se protínají ve dvou bodech ($C$ a $C\'$, v každé polorovině od přímky $AB$ jeden) – úloha má tedy v celé rovině $2$ řešení.',
      ],
    },

    // Q10 (3 pts – geometry construction 2)
    {
      id: 'ma26-q10',
      number: 10,
      displayNumber: '10',
      type: 'geometry_construction',
      prompt:
        'V rovině leží tři nekolineární body $A, B, C$, které jsou vrcholy rovnoběžníku $ABCD$ (úsečka $AC$ je tedy jeho úhlopříčkou). Sestrojte na papír chybějící vrchol $D$ a narýsujte celý rovnoběžník $ABCD$.',
      maxPoints: 3,
      topic: 'Konstrukční geometrie – rovnoběžník a středová souměrnost',
      isIllustrativeImage: true,
      printableDiagramSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 220" role="img" aria-label="Zadání konstrukce: tři body A, B, C v rovině">
  <rect x="0" y="0" width="420" height="220" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1"/>
  <line x1="85" y1="165" x2="95" y2="165" stroke="#1E1B18" stroke-width="2"/>
  <line x1="90" y1="160" x2="90" y2="170" stroke="#1E1B18" stroke-width="2"/>
  <text x="76" y="182" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">A</text>
  <line x1="225" y1="175" x2="235" y2="175" stroke="#1E1B18" stroke-width="2"/>
  <line x1="230" y1="170" x2="230" y2="180" stroke="#1E1B18" stroke-width="2"/>
  <text x="234" y="196" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">B</text>
  <line x1="305" y1="65" x2="315" y2="65" stroke="#1E1B18" stroke-width="2"/>
  <line x1="310" y1="60" x2="310" y2="70" stroke="#1E1B18" stroke-width="2"/>
  <text x="320" y="64" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">C</text>
</svg>`,
      solutionDiagramSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 220" role="img" aria-label="Vzorová konstrukce rovnoběžníku ABCD pomocí středu úhlopříčky AC">
  <rect x="0" y="0" width="420" height="220" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1"/>
  <polygon points="90,165 230,175 310,65 170,55" fill="#DBEAFE" fill-opacity="0.45" stroke="#1E1B18" stroke-width="2.4"/>
  <line x1="90" y1="165" x2="310" y2="65" stroke="#2B44B8" stroke-width="1.4" stroke-dasharray="5 4"/>
  <line x1="230" y1="175" x2="170" y2="55" stroke="#B80053" stroke-width="1.4" stroke-dasharray="5 4"/>
  <circle cx="200" cy="115" r="67.1" fill="none" stroke="#B80053" stroke-width="1.2" stroke-dasharray="3 4"/>
  <circle cx="200" cy="115" r="3.2" fill="#2B44B8"/>
  <circle cx="170" cy="55" r="3.5" fill="#B80053"/>
  <text x="74" y="176" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">A</text>
  <text x="234" y="192" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">B</text>
  <text x="318" y="66" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">C</text>
  <text x="155" y="48" font-family="sans-serif" font-size="14" font-weight="700" fill="#B80053">D</text>
  <text x="208" y="114" font-family="sans-serif" font-size="12" font-weight="700" fill="#2B44B8">S</text>
</svg>`,
      controlSubquestion: {
        prompt: 'Kolik různých rovnoběžníků $ABCD$ s pevně daným pořadím vrcholů $A, B, C, D$ lze z těchto tří bodů sestrojit?',
        inputType: 'single_choice',
        options: [
          { key: 'A', text: '0 řešení' },
          { key: 'B', text: '1 řešení' },
          { key: 'C', text: '2 řešení' },
          { key: 'D', text: '3 řešení' },
        ],
        correctKey: 'B',
        points: 1,
      },
      selfAssessmentRubric: [
        {
          id: 'ma26-q10-r1',
          criterion: 'Sestrojil(a) jsem úhlopříčku $AC$, její střed $S$ a přenesl(a) délku $|SB|$ na polopřímku $BS$ (nebo použil(a) rovnoběžky) k nalezení bodu $D$.',
          points: 1,
        },
        {
          id: 'ma26-q10-r2',
          criterion: 'Narýsoval(a) a zřetelně obtáhl(a) jsem celý rovnoběžník $ABCD$ s popsaným vrcholem $D$.',
          points: 1,
        },
      ],
      solutionSteps: [
        'V každém rovnoběžníku $ABCD$ se úhlopříčky $AC$ a $BD$ navzájem půlí ve svém společném středu $S$.',
        'Sestrojíme tedy střed $S$ úsečky $AC$ a zobrazíme bod $B$ ve středové souměrnosti podle středu $S$ (průsečík polopřímky $BS$ a kružnice $(S; |SB|)$) – získáme bod $D$.',
        'Protože je pořadí vrcholů $A, B, C, D$ pevně dáno, je poloha vrcholu $D$ jednoznačná (právě $1$ řešení).',
      ],
    },

    // Q11 (4 pts, ctx-2 – true/false group)
    {
      id: 'ma26-q11',
      number: 11,
      displayNumber: '11',
      type: 'true_false_group',
      parentContextId: 'ma26-ctx-2',
      prompt: 'Rozhodněte o každém z následujících tvrzení o útvaru na obrázku, zda je pravdivé (ANO), či nikoli (NE).',
      maxPoints: 4,
      topic: 'Planimetrie – Pythagorova věta, obvod a obsah',
      scoringRules: {
        pointsByCorrectCount: { 3: 4, 2: 2, 1: 1, 0: 0 },
      },
      statements: [
        {
          id: '11.1',
          subNumber: '11.1',
          text: 'Obsah vybarveného trojúhelníku $ABE$ je přesně polovina obsahu obdélníku $ABCD$.',
          correct: true,
        },
        {
          id: '11.2',
          subNumber: '11.2',
          text: 'Délka úsečky $AE$ je větší než $11\\text{ cm}$.',
          correct: false,
        },
        {
          id: '11.3',
          subNumber: '11.3',
          text: 'Obvod trojúhelníku $ABE$ tvoří přesně $80\\,\\%$ obvodu obdélníku $ABCD$.',
          correct: true,
        },
      ],
      solutionSteps: [
        '11.1 ANO – obsah obdélníku je $12 \\cdot 8 = 96\\text{ cm}^2$; obsah trojúhelníku $ABE$ je $\\dfrac{12 \\cdot 8}{2} = 48\\text{ cm}^2$, tedy přesně polovina.',
        '11.2 NE – v pravoúhlém trojúhelníku $ADE$ platí $|AE| = \\sqrt{8^2 + 6^2} = \\sqrt{64 + 36} = \\sqrt{100} = 10\\text{ cm} < 11\\text{ cm}$.',
        '11.3 ANO – obvod $\\triangle ABE$ je $12 + 10 + 10 = 32\\text{ cm}$, obvod obdélníku je $2\\cdot(12 + 8) = 40\\text{ cm}$. Podíl $\\dfrac{32}{40} = 0{,}8 = 80\\,\\%$.',
      ],
    },

    // Q12 (2 pts, ctx-2)
    {
      id: 'ma26-q12',
      number: 12,
      displayNumber: '12',
      type: 'single_choice',
      parentContextId: 'ma26-ctx-2',
      prompt: 'Bod $F$ je střed strany $BC$ obdélníku $ABCD$. Jaký je obsah pravoúhlého trojúhelníku $EFC$?',
      maxPoints: 2,
      topic: 'Obsah trojúhelníku',
      options: [
        { key: 'A', text: '$8\\text{ cm}^2$' },
        { key: 'B', text: '$12\\text{ cm}^2$' },
        { key: 'C', text: '$16\\text{ cm}^2$' },
        { key: 'D', text: '$24\\text{ cm}^2$' },
        { key: 'E', text: 'jiný výsledek' },
      ],
      correctKey: 'B',
      solutionSteps: [
        'Bod $E$ je střed strany $CD$, takže $|EC| = 6\\text{ cm}$. Bod $F$ je střed strany $BC$, takže $|FC| = \\dfrac{8}{2} = 4\\text{ cm}$.',
        'Trojúhelník $EFC$ je pravoúhlý při vrcholu $C$, jeho obsah je $S = \\dfrac{|EC| \\cdot |FC|}{2} = \\dfrac{6 \\cdot 4}{2} = 12\\text{ cm}^2$.',
      ],
    },

    // Q13 (2 pts, ctx-3)
    {
      id: 'ma26-q13',
      number: 13,
      displayNumber: '13',
      type: 'single_choice',
      parentContextId: 'ma26-ctx-3',
      prompt: 'Jaký je objem kolmého trojbokého hranolu na obrázku?',
      maxPoints: 2,
      topic: 'Stereometrie – objem hranolu',
      options: [
        { key: 'A', text: '$240\\text{ cm}^3$' },
        { key: 'B', text: '$360\\text{ cm}^3$' },
        { key: 'C', text: '$480\\text{ cm}^3$' },
        { key: 'D', text: '$720\\text{ cm}^3$' },
        { key: 'E', text: 'jiný výsledek' },
      ],
      correctKey: 'B',
      solutionSteps: [
        'Obsah pravoúhlé trojúhelníkové podstavy: $S_p = \\dfrac{a \\cdot b}{2} = \\dfrac{6 \\cdot 8}{2} = 24\\text{ cm}^2$.',
        'Objem hranolu: $V = S_p \\cdot v = 24 \\cdot 15 = 360\\text{ cm}^3$. Správná možnost je B.',
      ],
    },

    // Q14 (2 pts, ctx-3)
    {
      id: 'ma26-q14',
      number: 14,
      displayNumber: '14',
      type: 'single_choice',
      parentContextId: 'ma26-ctx-3',
      prompt: 'Jaký je celkový povrch tohoto kolmého trojbokého hranolu?',
      maxPoints: 2,
      topic: 'Stereometrie – povrch hranolu',
      options: [
        { key: 'A', text: '$360\\text{ cm}^2$' },
        { key: 'B', text: '$384\\text{ cm}^2$' },
        { key: 'C', text: '$408\\text{ cm}^2$' },
        { key: 'D', text: '$432\\text{ cm}^2$' },
        { key: 'E', text: 'jiný výsledek' },
      ],
      correctKey: 'C',
      solutionSteps: [
        'Obvod podstavy je $o_p = 6 + 8 + 10 = 24\\text{ cm}$.',
        'Obsah pláště: $S_{pl} = o_p \\cdot v = 24 \\cdot 15 = 360\\text{ cm}^2$.',
        'Celkový povrch: $S = 2S_p + S_{pl} = 2 \\cdot 24 + 360 = 48 + 360 = 408\\text{ cm}^2$. Správná možnost je C.',
      ],
    },

    // Q15 (6 pts – matching A-F)
    {
      id: 'ma26-q15',
      number: 15,
      displayNumber: '15',
      type: 'matching',
      prompt:
        'Na cyklistický výlet vyrazily tři skupiny. První skupina ujela $45\\text{ km}$ za $2{,}5\\text{ hodiny}$. Druhá skupina jela průměrnou rychlostí $15\\text{ km/h}$ po dobu $1\\text{ hodiny a }40\\text{ minut}$. Třetí skupina ujela $36\\text{ km}$ průměrnou rychlostí $24\\text{ km/h}$. Přiřaďte ke každé podúloze (15.1–15.3) správnou číselnou hodnotu (A–F).',
      maxPoints: 6,
      topic: 'Slovní úlohy o pohybu',
      allowDuplicateChoices: false,
      pointsPerCorrect: 2,
      choices: [
        { key: 'A', text: '$16$' },
        { key: 'B', text: '$18$' },
        { key: 'C', text: '$22{,}5$' },
        { key: 'D', text: '$25$' },
        { key: 'E', text: '$75$' },
        { key: 'F', text: '$90$' },
      ],
      items: [
        {
          id: '15.1',
          subNumber: '15.1',
          prompt: 'Průměrná rychlost první skupiny (v $\\text{km/h}$)',
          correctChoiceKey: 'B',
        },
        {
          id: '15.2',
          subNumber: '15.2',
          prompt: 'Vzdálenost, kterou ujela druhá skupina (v $\\text{km}$)',
          correctChoiceKey: 'D',
        },
        {
          id: '15.3',
          subNumber: '15.3',
          prompt: 'Doba jízdy třetí skupiny (v minutách)',
          correctChoiceKey: 'F',
        },
      ],
      solutionSteps: [
        '15.1 → B: $v_1 = \\dfrac{s_1}{t_1} = \\dfrac{45}{2{,}5} = 18\\text{ km/h}$.',
        '15.2 → D: $t_2 = 1\\text{ h }40\\text{ min} = \\dfrac{5}{3}\\text{ h}$, tedy $s_2 = 15 \\cdot \\dfrac{5}{3} = 25\\text{ km}$.',
        '15.3 → F: $t_3 = \\dfrac{36}{24} = 1{,}5\\text{ h} = 90\\text{ min}$.',
      ],
    },

    // Q16 (6 pts – open math sequence pattern)
    {
      id: 'ma26-q16',
      number: 16,
      displayNumber: '16',
      type: 'open_math_step_by_step',
      prompt:
        'Z bílých a šedých čtvercových dlaždic skládáme podle pravidla čtvercové obrazce:<br/>• <strong>1. obrazec ($n = 1$):</strong> uprostřed je $1 \\times 1 = 1$ bílá dlaždice a kolem ní okraj z $8$ šedých dlaždic (celkem $3 \\times 3$).<br/>• <strong>2. obrazec ($n = 2$):</strong> uprostřed jsou $2 \\times 2 = 4$ bílé dlaždice a kolem okraj z $12$ šedých dlaždic (celkem $4 \\times 4$).<br/>• <strong>3. obrazec ($n = 3$):</strong> uprostřed je $3 \\times 3 = 9$ bílých dlaždic a kolem okraj z $16$ šedých dlaždic (celkem $5 \\times 5$).',
      maxPoints: 6,
      topic: 'Posloupnosti a zobecňování vztahů',
      allowNotesWorkspace: true,
      scoringRules: { pointsPerResultField: 2 },
      resultFields: [
        {
          id: '16.1',
          label: '16.1) Počet šedých dlaždic v 10. obrazci',
          acceptedAnswers: ['44'],
          unit: 'dlaždic',
          evaluationMode: 'math',
        },
        {
          id: '16.2',
          label: '16.2) Počet bílých dlaždic v obrazci, který má přesně $64$ šedých dlaždic',
          acceptedAnswers: ['225'],
          unit: 'dlaždic',
          evaluationMode: 'math',
        },
        {
          id: '16.3',
          label: '16.3) Obecný výraz pro počet šedých dlaždic v $n$-tém obrazci (pomocí proměnné $n$)',
          acceptedAnswers: ['4n+4'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        'Pro $n$-tý obrazec platí: počet bílých dlaždic je $n^2$ a celkový počet dlaždic je $(n + 2)^2$.',
        'Počet šedých dlaždic je tedy $(n + 2)^2 - n^2 = n^2 + 4n + 4 - n^2 = 4n + 4$ (odpověď pro 16.3).',
        '16.1: Pro $n = 10$ je počet šedých dlaždic $4 \\cdot 10 + 4 = 44$.',
        '16.2: Řešíme rovnici $4n + 4 = 64 \\Rightarrow 4n = 60 \\Rightarrow n = 15$. Počet bílých dlaždic je $15^2 = 225$.',
      ],
    },
  ],
};

export const CERMAT_TEST_MA_2025_1: CermatTest = {
  id: 'ma-2025-riadny-1',
  slug: 'ma-2025-riadny-1',
  title: 'Matematika – 2025 (1. řádný termín)',
  subject: 'ma',
  year: 2025,
  termLabel: '2025 – 1. řádný termín',
  officialQuestionCount: 16,
  maxPoints: 50,
  timeLimitMinutes: 70,
  description:
    'Kompletní didaktický test z matematiky z roku 2025 (16 úloh, 50 bodů, 70 minut). Obsahuje mocniny, zlomky, lomené výrazy, rovnice, soustavu rovnic, poměry, spojnicový graf, rýsování, lichoběžník, válec a gradovanou úlohu.',
  isPublic: true,
  parentContexts: [
    {
      id: 'ma25-ctx-1',
      label: 'VÝCHOZÍ GRAF K ÚLOHÁM 7 A 8',
      title: 'Průběh venkovní teploty během jarního dne',
      questionNumbers: [7, 8],
      htmlContent:
        '<p>Spojnicový graf zobrazuje venkovní teplotu vzduchu (ve stupních Celsia) naměřenou meteorologickou stanicí v pravidelných tříhodinových intervalech od 6:00 do 18:00.</p>',
      isIllustrativeImage: true,
      svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 250" role="img" aria-label="Spojnicový graf venkovní teploty od 6:00 do 18:00">
  <rect x="0" y="0" width="460" height="250" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1"/>
  <text x="230" y="22" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="#1E1B18">Venkovní teplota vzduchu (°C)</text>
  <line x1="56" y1="200" x2="430" y2="200" stroke="#374151" stroke-width="1.5"/>
  <line x1="56" y1="36" x2="56" y2="200" stroke="#374151" stroke-width="1.5"/>
  <line x1="56" y1="160" x2="430" y2="160" stroke="#E5E7EB" stroke-width="1" stroke-dasharray="4 4"/>
  <line x1="56" y1="120" x2="430" y2="120" stroke="#E5E7EB" stroke-width="1" stroke-dasharray="4 4"/>
  <line x1="56" y1="80" x2="430" y2="80" stroke="#E5E7EB" stroke-width="1" stroke-dasharray="4 4"/>
  <line x1="56" y1="40" x2="430" y2="40" stroke="#E5E7EB" stroke-width="1" stroke-dasharray="4 4"/>
  <text x="48" y="204" text-anchor="end" font-family="sans-serif" font-size="11" fill="#4B5563">0</text>
  <text x="48" y="164" text-anchor="end" font-family="sans-serif" font-size="11" fill="#4B5563">5</text>
  <text x="48" y="124" text-anchor="end" font-family="sans-serif" font-size="11" fill="#4B5563">10</text>
  <text x="48" y="84" text-anchor="end" font-family="sans-serif" font-size="11" fill="#4B5563">15</text>
  <text x="48" y="44" text-anchor="end" font-family="sans-serif" font-size="11" fill="#4B5563">20</text>
  <polyline points="85,168 165,120 245,72 325,56 405,104" fill="none" stroke="#2B44B8" stroke-width="2.6"/>
  <circle cx="85" cy="168" r="4.5" fill="#B80053"/>
  <text x="85" y="156" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="700" fill="#1E1B18">4 °C</text>
  <text x="85" y="218" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#374151">6:00</text>
  <circle cx="165" cy="120" r="4.5" fill="#B80053"/>
  <text x="165" y="108" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="700" fill="#1E1B18">10 °C</text>
  <text x="165" y="218" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#374151">9:00</text>
  <circle cx="245" cy="72" r="4.5" fill="#B80053"/>
  <text x="245" y="60" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="700" fill="#1E1B18">16 °C</text>
  <text x="245" y="218" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#374151">12:00</text>
  <circle cx="325" cy="56" r="4.5" fill="#B80053"/>
  <text x="325" y="45" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="700" fill="#B80053">18 °C</text>
  <text x="325" y="218" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#374151">15:00</text>
  <circle cx="405" cy="104" r="4.5" fill="#B80053"/>
  <text x="405" y="92" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="700" fill="#1E1B18">12 °C</text>
  <text x="405" y="218" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#374151">18:00</text>
</svg>`,
    },
    {
      id: 'ma25-ctx-2',
      label: 'VÝCHOZÍ OBRÁZEK A TEXT K ÚLOHÁM 11 A 12',
      title: 'Rovnoramenný lichoběžník ABCD',
      questionNumbers: [11, 12],
      htmlContent:
        '<p>Na obrázku je rovnoramenný lichoběžník $ABCD$ se základnami $a = |AB| = 16\\text{ cm}$, $c = |CD| = 10\\text{ cm}$ a výškou $v = 4\\text{ cm}$.</p>',
      isIllustrativeImage: true,
      svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 225" role="img" aria-label="Rovnoramenný lichoběžník ABCD se základnami 16 cm, 10 cm a výškou 4 cm">
  <rect x="0" y="0" width="420" height="225" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1"/>
  <polygon points="60,175 360,175 304,100 116,100" fill="#EFF6FF" stroke="#1E1B18" stroke-width="2.2"/>
  <line x1="116" y1="100" x2="116" y2="175" stroke="#B80053" stroke-width="1.6" stroke-dasharray="5 4"/>
  <line x1="304" y1="100" x2="304" y2="175" stroke="#B80053" stroke-width="1.6" stroke-dasharray="5 4"/>
  <rect x="116" y="163" width="12" height="12" fill="none" stroke="#B80053" stroke-width="1.2"/>
  <rect x="292" y="163" width="12" height="12" fill="none" stroke="#B80053" stroke-width="1.2"/>
  <text x="48" y="184" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">A</text>
  <text x="366" y="184" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">B</text>
  <text x="310" y="94" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">C</text>
  <text x="102" y="94" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">D</text>
  <text x="210" y="200" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="600" fill="#374151">a = 16 cm</text>
  <text x="210" y="88" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="600" fill="#374151">c = 10 cm</text>
  <text x="150" y="142" font-family="sans-serif" font-size="12" font-weight="700" fill="#B80053">v = 4 cm</text>
</svg>`,
    },
    {
      id: 'ma25-ctx-3',
      label: 'VÝCHOZÍ OBRÁZEK A TEXT K ÚLOHÁM 13 A 14',
      title: 'Rotační válec',
      questionNumbers: [13, 14],
      htmlContent:
        '<p>Rotační válec má poloměr kruhové podstavy $r = 4\\text{ cm}$ a výšku $v = 10\\text{ cm}$. Výsledky v úlohách 13 a 14 vyjadřujte přesně pomocí čísla $\\pi$.</p>',
      isIllustrativeImage: true,
      svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 250" role="img" aria-label="Rotační válec o poloměru r = 4 cm a výšce v = 10 cm">
  <rect x="0" y="0" width="380" height="250" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1"/>
  <path d="M 114,192 A 76,22 0 0,1 266,192" fill="none" stroke="#6B7280" stroke-width="1.6" stroke-dasharray="5 4"/>
  <path d="M 114,58 L 114,192 A 76,22 0 0,0 266,192 L 266,58" fill="#EFF6FF" fill-opacity="0.55" stroke="#1E1B18" stroke-width="2"/>
  <ellipse cx="190" cy="58" rx="76" ry="22" fill="#DBEAFE" stroke="#1E1B18" stroke-width="2"/>
  <circle cx="190" cy="58" r="3" fill="#2B44B8"/>
  <line x1="190" y1="58" x2="266" y2="58" stroke="#2B44B8" stroke-width="2"/>
  <text x="228" y="51" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="700" fill="#2B44B8">r = 4 cm</text>
  <line x1="286" y1="58" x2="286" y2="192" stroke="#B80053" stroke-width="1.4" stroke-dasharray="3 3"/>
  <text x="326" y="129" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="#B80053">v = 10 cm</text>
</svg>`,
    },
  ],
  questions: [
    // Q1 (1 pt)
    {
      id: 'ma25-q1',
      number: 1,
      displayNumber: '1',
      type: 'short_text_input',
      prompt: 'Vypočítejte hodnotu číselného výrazu: $$(-3)^2 - 2 \\cdot (5 - 8) + \\sqrt{49}$$',
      maxPoints: 1,
      topic: 'Celá čísla, mocniny a odmocniny',
      showMathToolbar: true,
      scoringRules: { pointsPerCorrect: 1 },
      fields: [
        {
          id: '1.1',
          label: 'Výsledek',
          placeholder: 'celé číslo',
          acceptedAnswers: ['22'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        'Vypočítáme mocninu, závorku a odmocninu: $(-3)^2 = 9$, $5 - 8 = -3$, $\\sqrt{49} = 7$.',
        'Dosadíme do výrazu: $9 - 2 \\cdot (-3) + 7 = 9 + 6 + 7 = 22$.',
      ],
    },

    // Q2 (2 pts)
    {
      id: 'ma25-q2',
      number: 2,
      displayNumber: '2',
      type: 'short_text_input',
      prompt: 'Vypočítejte a výsledek uveďte v základním tvaru zlomku nebo jako celé číslo:',
      maxPoints: 2,
      topic: 'Počítání se zlomky',
      showMathToolbar: true,
      scoringRules: { pointsPerCorrect: 1 },
      fields: [
        {
          id: '2.1',
          subNumber: '2.1',
          label: '$\\dfrac{5}{6} - \\dfrac{1}{3} \\cdot \\dfrac{3}{4} =$',
          placeholder: 'např. 7/12',
          acceptedAnswers: ['7/12'],
          evaluationMode: 'math',
        },
        {
          id: '2.2',
          subNumber: '2.2',
          label: '$\\dfrac{\\frac{3}{5} + \\frac{2}{5}}{\\frac{1}{2} - \\frac{1}{4}} =$',
          placeholder: 'výsledek',
          acceptedAnswers: ['4'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        '2.1: Nejprve vynásobíme: $\\dfrac{1}{3} \\cdot \\dfrac{3}{4} = \\dfrac{1}{4}$. Pak odečteme: $\\dfrac{5}{6} - \\dfrac{1}{4} = \\dfrac{10 - 3}{12} = \\dfrac{7}{12}$.',
        '2.2: Čitatel: $\\dfrac{3}{5} + \\dfrac{2}{5} = 1$. Jmenovatel: $\\dfrac{1}{2} - \\dfrac{1}{4} = \\dfrac{1}{4}$. Složený zlomek: $1 : \\dfrac{1}{4} = 4$.',
      ],
    },

    // Q3 (3 pts)
    {
      id: 'ma25-q3',
      number: 3,
      displayNumber: '3',
      type: 'short_text_input',
      prompt: 'Upravte následující algebraické výrazy:',
      maxPoints: 3,
      topic: 'Algebraické a lomené výrazy',
      showMathToolbar: true,
      scoringRules: { pointsPerCorrect: 1 },
      fields: [
        {
          id: '3.1',
          subNumber: '3.1',
          label: 'Rozložte na součin: $25x^2 - 9 =$',
          placeholder: 'např. (5x-3)(5x+3)',
          acceptedAnswers: ['(5x-3)(5x+3)'],
          evaluationMode: 'math',
        },
        {
          id: '3.2',
          subNumber: '3.2',
          label: 'Upravte bez závorek: $(a + 4)^2 - (a - 2)(a + 2) =$',
          placeholder: 'zjednodušený výraz',
          acceptedAnswers: ['8a+20'],
          evaluationMode: 'math',
        },
        {
          id: '3.3',
          subNumber: '3.3',
          label: 'Zkraťte lomený výraz (pro $m \\neq -3$): $\\dfrac{m^2 - 9}{m + 3} =$',
          placeholder: 'zkrácený výraz',
          acceptedAnswers: ['m-3'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        '3.1: Podle vzorce $a^2 - b^2 = (a - b)(a + b)$ dostaneme $(5x - 3)(5x + 3)$.',
        '3.2: $(a + 4)^2 - (a^2 - 4) = a^2 + 8a + 16 - a^2 + 4 = 8a + 20$.',
        '3.3: Čitatel rozložíme: $\\dfrac{(m - 3)(m + 3)}{m + 3} = m - 3$.',
      ],
    },

    // Q4 (4 pts)
    {
      id: 'ma25-q4',
      number: 4,
      displayNumber: '4',
      type: 'open_math_step_by_step',
      prompt:
        'Vyřešte obě lineární rovnice:<br/><strong>4.1)</strong> $\\dfrac{x + 3}{4} - \\dfrac{x - 1}{2} = 1$<br/><strong>4.2)</strong> $5(2y - 1) - 3(3y + 2) = -7$',
      maxPoints: 4,
      topic: 'Lineární rovnice',
      allowNotesWorkspace: true,
      scoringRules: { pointsPerResultField: 2 },
      resultFields: [
        {
          id: '4.1',
          label: '4.1) $x =$',
          acceptedAnswers: ['1'],
          evaluationMode: 'math',
        },
        {
          id: '4.2',
          label: '4.2) $y =$',
          acceptedAnswers: ['4'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        '4.1: Vynásobíme rovnici číslem $4$: $(x + 3) - 2(x - 1) = 4 \\Rightarrow x + 3 - 2x + 2 = 4 \\Rightarrow -x + 5 = 4 \\Rightarrow x = 1$.',
        '4.2: Odstraníme závorky: $10y - 5 - 9y - 6 = -7 \\Rightarrow y - 11 = -7 \\Rightarrow y = 4$.',
      ],
    },

    // Q5 (4 pts)
    {
      id: 'ma25-q5',
      number: 5,
      displayNumber: '5',
      type: 'open_math_step_by_step',
      prompt:
        'Vyřešte soustavu rovnic: $$\\begin{aligned} 3x - 2y &= 5 \\\\ x + 4y &= 11 \\end{aligned}$$',
      maxPoints: 4,
      topic: 'Soustavy dvou lineárních rovnic',
      allowNotesWorkspace: true,
      scoringRules: { pointsPerResultField: 2 },
      resultFields: [
        {
          id: 'x',
          label: '$x =$',
          acceptedAnswers: ['3'],
          evaluationMode: 'math',
        },
        {
          id: 'y',
          label: '$y =$',
          acceptedAnswers: ['2'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        'Z druhé rovnice vyjádříme $x = 11 - 4y$ a dosadíme do první rovnice.',
        '$3(11 - 4y) - 2y = 5 \\Rightarrow 33 - 12y - 2y = 5 \\Rightarrow 14y = 28 \\Rightarrow y = 2$.',
        'Dopočítáme $x = 11 - 4 \\cdot 2 = 3$. Zkouška: $3\\cdot 3 - 2\\cdot 2 = 5$ a $3 + 4\\cdot 2 = 11$.',
      ],
    },

    // Q6 (3 pts)
    {
      id: 'ma25-q6',
      number: 6,
      displayNumber: '6',
      type: 'short_text_input',
      prompt:
        'Tři sourozenci Adam, Bára a Cyril si rozdělili peněžní výhru $7\\,200\\text{ Kč}$ v poměru $2 : 3 : 4$.',
      maxPoints: 3,
      topic: 'Poměr a dělení celku v daném poměru',
      showMathToolbar: true,
      scoringRules: { pointsPerCorrect: 1 },
      fields: [
        {
          id: '6.1',
          subNumber: '6.1',
          label: 'Kolik korun dostal Adam?',
          suffix: 'Kč',
          placeholder: 'částka v Kč',
          acceptedAnswers: ['1600'],
          evaluationMode: 'math',
        },
        {
          id: '6.2',
          subNumber: '6.2',
          label: 'O kolik korun více dostal Cyril než Bára?',
          suffix: 'Kč',
          placeholder: 'rozdíl v Kč',
          acceptedAnswers: ['800'],
          evaluationMode: 'math',
        },
        {
          id: '6.3',
          subNumber: '6.3',
          label: 'Jakou část celé výhry (zapište zlomkem v základním tvaru) dostala Bára?',
          placeholder: 'např. 1/3',
          acceptedAnswers: ['1/3'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        'Celkem je $2 + 3 + 4 = 9$ dílů. Jeden díl odpovídá $\\dfrac{7\\,200}{9} = 800\\text{ Kč}$.',
        '6.1: Adam dostal $2$ díly: $2 \\cdot 800 = 1\\,600\\text{ Kč}$.',
        '6.2: Cyril má o $4 - 3 = 1$ díl více než Bára, tedy o $800\\text{ Kč}$ více.',
        '6.3: Bára dostala $3$ díly z $9$, což je $\\dfrac{3}{9} = \\dfrac{1}{3}$ celé výhry.',
      ],
    },

    // Q7 (2 pts, ctx-1)
    {
      id: 'ma25-q7',
      number: 7,
      displayNumber: '7',
      type: 'short_text_input',
      parentContextId: 'ma25-ctx-1',
      prompt: 'Určete na základě výchozího spojnicového grafu:',
      maxPoints: 2,
      topic: 'Statistika a čtení dat z grafu',
      showMathToolbar: true,
      scoringRules: { pointsPerCorrect: 1 },
      fields: [
        {
          id: '7.1',
          subNumber: '7.1',
          label: 'Rozdíl mezi nejvyšší a nejnižší naměřenou teplotou:',
          suffix: '°C',
          placeholder: 'rozdíl',
          acceptedAnswers: ['14'],
          evaluationMode: 'math',
        },
        {
          id: '7.2',
          subNumber: '7.2',
          label: 'Aritmetický průměr všech pěti naměřených teplot:',
          suffix: '°C',
          placeholder: 'průměr',
          acceptedAnswers: ['12'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        '7.1: Nejvyšší teplota byla v 15:00 ($18\\,^\\circ\\text{C}$), nejnižší v 6:00 ($4\\,^\\circ\\text{C}$). Rozdíl je $18 - 4 = 14\\,^\\circ\\text{C}$.',
        '7.2: Součet všech pěti hodnot je $4 + 10 + 16 + 18 + 12 = 60\\,^\\circ\\text{C}$. Průměr činí $\\dfrac{60}{5} = 12\\,^\\circ\\text{C}$.',
      ],
    },

    // Q8 (2 pts, ctx-1)
    {
      id: 'ma25-q8',
      number: 8,
      displayNumber: '8',
      type: 'single_choice',
      parentContextId: 'ma25-ctx-1',
      prompt: 'O kolik procent vzrostla naměřená teplota mezi 9:00 a 15:00?',
      maxPoints: 2,
      topic: 'Procenta a srovnávání dat',
      options: [
        { key: 'A', text: 'o $44\\,\\%$' },
        { key: 'B', text: 'o $60\\,\\%$' },
        { key: 'C', text: 'o $80\\,\\%$' },
        { key: 'D', text: 'o $120\\,\\%$' },
        { key: 'E', text: 'o $180\\,\\%$' },
      ],
      correctKey: 'C',
      solutionSteps: [
        'V 9:00 byla teplota $10\\,^\\circ\\text{C}$ (základ $100\\,\\%$) a v 15:00 dosáhla $18\\,^\\circ\\text{C}$.',
        'Nárůst je $18 - 10 = 8\\,^\\circ\\text{C}$, což vůči základu $10\\,^\\circ\\text{C}$ představuje $\\dfrac{8}{10} = 80\\,\\%$.',
      ],
    },

    // Q9 (4 pts – geometry construction 1)
    {
      id: 'ma25-q9',
      number: 9,
      displayNumber: '9',
      type: 'geometry_construction',
      prompt:
        'V rovině je dána úsečka $AB$ délky $|AB| = 6\\text{ cm}$. Sestrojte na papír rovnoramenný trojúhelník $ABC$ se základnou $AB$ a výškou na základnu $v_c = 5\\text{ cm}$.',
      maxPoints: 4,
      topic: 'Konstrukční geometrie – osa úsečky a rovnoramenný trojúhelník',
      isIllustrativeImage: true,
      printableDiagramSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 190" role="img" aria-label="Zadání konstrukce: základna AB délky 6 cm">
  <rect x="0" y="0" width="420" height="190" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1"/>
  <line x1="135" y1="115" x2="285" y2="115" stroke="#1E1B18" stroke-width="2.2"/>
  <line x1="135" y1="108" x2="135" y2="122" stroke="#1E1B18" stroke-width="2"/>
  <line x1="285" y1="108" x2="285" y2="122" stroke="#1E1B18" stroke-width="2"/>
  <text x="131" y="142" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">A</text>
  <text x="289" y="142" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">B</text>
  <text x="210" y="103" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#4B5563">|AB| = 6 cm</text>
</svg>`,
      solutionDiagramSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 290" role="img" aria-label="Vzorová konstrukce rovnoramenného trojúhelníku ABC se základnou AB a výškou 5 cm">
  <rect x="0" y="0" width="420" height="290" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1"/>
  <line x1="210" y1="10" x2="210" y2="280" stroke="#2B44B8" stroke-width="1.4" stroke-dasharray="5 4"/>
  <path d="M 192,70 A 105,105 0 0,1 228,70" fill="none" stroke="#9CA3AF" stroke-width="1.2" stroke-dasharray="3 3"/>
  <path d="M 192,220 A 105,105 0 0,0 228,220" fill="none" stroke="#9CA3AF" stroke-width="1.2" stroke-dasharray="3 3"/>
  <polygon points="135,145 285,145 210,20" fill="#DBEAFE" fill-opacity="0.45" stroke="#1E1B18" stroke-width="2.4"/>
  <polygon points="135,145 285,145 210,270" fill="none" stroke="#6B7280" stroke-width="1.4" stroke-dasharray="4 4"/>
  <rect x="210" y="133" width="12" height="12" fill="none" stroke="#2B44B8" stroke-width="1.2"/>
  <circle cx="210" cy="20" r="3.5" fill="#B80053"/>
  <circle cx="210" cy="270" r="3" fill="#6B7280"/>
  <circle cx="210" cy="145" r="3" fill="#2B44B8"/>
  <text x="122" y="150" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">A</text>
  <text x="292" y="150" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">B</text>
  <text x="220" y="25" font-family="sans-serif" font-size="14" font-weight="700" fill="#B80053">C</text>
  <text x="220" y="276" font-family="sans-serif" font-size="12" fill="#6B7280">C'</text>
  <text x="224" y="160" font-family="sans-serif" font-size="12" font-weight="700" fill="#2B44B8">S</text>
  <text x="222" y="92" font-family="sans-serif" font-size="11" fill="#B80053">v_c = 5 cm</text>
</svg>`,
      controlSubquestion: {
        prompt: 'Kolik různých rovnoramenných trojúhelníků $ABC$ se základnou $AB$ a výškou $v_c = 5\\text{ cm}$ existuje v celé rovině (bez určení poloroviny)?',
        inputType: 'single_choice',
        options: [
          { key: 'A', text: '1 řešení' },
          { key: 'B', text: '2 řešení' },
          { key: 'C', text: '4 řešení' },
          { key: 'D', text: 'nekonečně mnoho řešení' },
        ],
        correctKey: 'B',
        points: 1,
      },
      selfAssessmentRubric: [
        {
          id: 'ma25-q9-r1',
          criterion: 'Sestrojil(a) jsem přesnou osu $o$ úsečky $AB$ kolmou na $AB$ v jejím středu $S$.',
          points: 1,
        },
        {
          id: 'ma25-q9-r2',
          criterion: 'Nanesl(a) jsem na osu $o$ kružítkem vzdálenost $5\\text{ cm}$ od bodu $S$ a vyznačil(a) vrchol $C$.',
          points: 1,
        },
        {
          id: 'ma25-q9-r3',
          criterion: 'Obtáhl(a) jsem celý rovnoramenný trojúhelník $ABC$ a čitelně popsal(a) všechny vrcholy.',
          points: 1,
        },
      ],
      solutionSteps: [
        'Hlavní vrchol $C$ rovnoramenného trojúhelníku leží na ose $o$ základny $AB$ ve vzdálenosti $v_c = 5\\text{ cm}$ od středu $S$.',
        'Kružnice $(S; 5\\text{ cm})$ protíná osu $o$ ve dvou bodech ($C$ a $C\'$, jeden v každé polorovině). Úloha má proto v celé rovině $2$ řešení.',
      ],
    },

    // Q10 (3 pts – geometry construction 2)
    {
      id: 'ma25-q10',
      number: 10,
      displayNumber: '10',
      type: 'geometry_construction',
      prompt:
        'V rovině je dána úhlopříčka $AC$ čtverce $ABCD$ o délce $|AC| = 6\\text{ cm}$. Sestrojte na papír chybějící vrcholy $B, D$ a narýsujte celý čtverec $ABCD$.',
      maxPoints: 3,
      topic: 'Konstrukční geometrie – čtverec z úhlopříčky',
      isIllustrativeImage: true,
      printableDiagramSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 190" role="img" aria-label="Zadání konstrukce: úhlopříčka AC čtverce délky 6 cm">
  <rect x="0" y="0" width="420" height="190" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1"/>
  <line x1="110" y1="100" x2="310" y2="100" stroke="#1E1B18" stroke-width="2.2"/>
  <line x1="110" y1="93" x2="110" y2="107" stroke="#1E1B18" stroke-width="2"/>
  <line x1="310" y1="93" x2="310" y2="107" stroke="#1E1B18" stroke-width="2"/>
  <text x="102" y="126" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">A</text>
  <text x="318" y="126" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">C</text>
  <text x="210" y="88" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#4B5563">|AC| = 6 cm</text>
</svg>`,
      solutionDiagramSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 260" role="img" aria-label="Vzorová konstrukce čtverce ABCD z úhlopříčky AC">
  <rect x="0" y="0" width="420" height="260" rx="12" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="1"/>
  <circle cx="210" cy="130" r="95" fill="none" stroke="#2B44B8" stroke-width="1.4" stroke-dasharray="5 4"/>
  <line x1="210" y1="14" x2="210" y2="246" stroke="#B80053" stroke-width="1.4" stroke-dasharray="5 4"/>
  <line x1="115" y1="130" x2="305" y2="130" stroke="#2B44B8" stroke-width="1.4" stroke-dasharray="5 4"/>
  <polygon points="115,130 210,225 305,130 210,35" fill="#DBEAFE" fill-opacity="0.45" stroke="#1E1B18" stroke-width="2.4"/>
  <rect x="210" y="118" width="12" height="12" fill="none" stroke="#B80053" stroke-width="1.2"/>
  <circle cx="210" cy="130" r="3" fill="#2B44B8"/>
  <circle cx="210" cy="225" r="3.5" fill="#B80053"/>
  <circle cx="210" cy="35" r="3.5" fill="#B80053"/>
  <text x="98" y="135" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">A</text>
  <text x="314" y="135" font-family="sans-serif" font-size="14" font-weight="700" fill="#1E1B18">C</text>
  <text x="220" y="240" font-family="sans-serif" font-size="14" font-weight="700" fill="#B80053">B</text>
  <text x="220" y="30" font-family="sans-serif" font-size="14" font-weight="700" fill="#B80053">D</text>
  <text x="195" y="146" font-family="sans-serif" font-size="12" font-weight="700" fill="#2B44B8">S</text>
</svg>`,
      controlSubquestion: {
        prompt: 'Jaký úhel (ve stupních) svírají úhlopříčky čtverce $ABCD$?',
        inputType: 'number',
        acceptedAnswers: ['90'],
        points: 1,
      },
      selfAssessmentRubric: [
        {
          id: 'ma25-q10-r1',
          criterion: 'Sestrojil(a) jsem osu $o$ úhlopříčky $AC$ a opsal(a) kružnici $k(S; |SA|)$ pro určení vrcholů $B$ a $D$.',
          points: 1,
        },
        {
          id: 'ma25-q10-r2',
          criterion: 'Obtáhl(a) jsem celý čtverec $ABCD$ a správně označil(a) vrcholy proti směru hodinových ručiček.',
          points: 1,
        },
      ],
      solutionSteps: [
        'Úhlopříčky čtverce jsou stejně dlouhé, navzájem se půlí ve středu $S$ a jsou na sebe kolmé (svírají úhel $90^\\circ$).',
        'Sestrojíme osu $o$ úsečky $AC$ a kružnici opsanou $k(S; 3\\text{ cm})$. Průsečíky kružnice $k$ s osou $o$ jsou vrcholy $B$ a $D$.',
      ],
    },

    // Q11 (4 pts, ctx-2 – true/false group)
    {
      id: 'ma25-q11',
      number: 11,
      displayNumber: '11',
      type: 'true_false_group',
      parentContextId: 'ma25-ctx-2',
      prompt: 'Rozhodněte o každém z následujících tvrzení o rovnoramenném lichoběžníku $ABCD$, zda je pravdivé (ANO), či nikoli (NE).',
      maxPoints: 4,
      topic: 'Planimetrie – lichoběžník a Pythagorova věta',
      scoringRules: {
        pointsByCorrectCount: { 3: 4, 2: 2, 1: 1, 0: 0 },
      },
      statements: [
        {
          id: '11.1',
          subNumber: '11.1',
          text: 'Délka každého ramene lichoběžníku $ABCD$ je $5\\text{ cm}$.',
          correct: true,
        },
        {
          id: '11.2',
          subNumber: '11.2',
          text: 'Obsah lichoběžníku $ABCD$ je větší než $55\\text{ cm}^2$.',
          correct: false,
        },
        {
          id: '11.3',
          subNumber: '11.3',
          text: 'Obvod lichoběžníku $ABCD$ je $36\\text{ cm}$.',
          correct: true,
        },
      ],
      solutionSteps: [
        '11.1 ANO – rozdíl základen na každé straně je $\\dfrac{16 - 10}{2} = 3\\text{ cm}$. Rameno spočítáme Pythagorovou větou: $b = \\sqrt{3^2 + 4^2} = \\sqrt{25} = 5\\text{ cm}$.',
        '11.2 NE – obsah lichoběžníku je $S = \\dfrac{a + c}{2} \\cdot v = \\dfrac{16 + 10}{2} \\cdot 4 = 13 \\cdot 4 = 52\\text{ cm}^2 < 55\\text{ cm}^2$.',
        '11.3 ANO – obvod je $o = 16 + 10 + 5 + 5 = 36\\text{ cm}$.',
      ],
    },

    // Q12 (2 pts, ctx-2)
    {
      id: 'ma25-q12',
      number: 12,
      displayNumber: '12',
      type: 'single_choice',
      parentContextId: 'ma25-ctx-2',
      prompt:
        'Výšky spuštěné z vrcholů $C$ a $D$ rozdělují lichoběžník na střední obdélník a dva shodné krajní pravoúhlé trojúhelníky. Jaký je obsah obou těchto krajních trojúhelníků dohromady?',
      maxPoints: 2,
      topic: 'Rozklad rovinných útvarů',
      options: [
        { key: 'A', text: '$6\\text{ cm}^2$' },
        { key: 'B', text: '$12\\text{ cm}^2$' },
        { key: 'C', text: '$15\\text{ cm}^2$' },
        { key: 'D', text: '$24\\text{ cm}^2$' },
        { key: 'E', text: 'jiný výsledek' },
      ],
      correctKey: 'B',
      solutionSteps: [
        'Každý krajní pravoúhlý trojúhelník má odvěsny $3\\text{ cm}$ a $4\\text{ cm}$, tedy obsah $\\dfrac{3 \\cdot 4}{2} = 6\\text{ cm}^2$.',
        'Oba krajní trojúhelníky dohromady mají obsah $2 \\cdot 6 = 12\\text{ cm}^2$ (kontrola: střední obdélník má $10 \\cdot 4 = 40\\text{ cm}^2$ a $40 + 12 = 52\\text{ cm}^2$).',
      ],
    },

    // Q13 (2 pts, ctx-3)
    {
      id: 'ma25-q13',
      number: 13,
      displayNumber: '13',
      type: 'single_choice',
      parentContextId: 'ma25-ctx-3',
      prompt: 'Jaký je přesný objem rotačního válce na obrázku?',
      maxPoints: 2,
      topic: 'Stereometrie – objem válce',
      options: [
        { key: 'A', text: '$40\\pi\\text{ cm}^3$' },
        { key: 'B', text: '$80\\pi\\text{ cm}^3$' },
        { key: 'C', text: '$160\\pi\\text{ cm}^3$' },
        { key: 'D', text: '$320\\pi\\text{ cm}^3$' },
        { key: 'E', text: '$640\\pi\\text{ cm}^3$' },
      ],
      correctKey: 'C',
      solutionSteps: [
        'Objem válce spočítáme podle vzorce $V = \\pi r^2 v$.',
        'Dosadíme $r = 4\\text{ cm}$ a $v = 10\\text{ cm}$: $V = \\pi \\cdot 4^2 \\cdot 10 = 160\\pi\\text{ cm}^3$. Správná možnost je C.',
      ],
    },

    // Q14 (2 pts, ctx-3)
    {
      id: 'ma25-q14',
      number: 14,
      displayNumber: '14',
      type: 'single_choice',
      parentContextId: 'ma25-ctx-3',
      prompt: 'Jaký je přesný celkový povrch tohoto rotačního válce?',
      maxPoints: 2,
      topic: 'Stereometrie – povrch válce',
      options: [
        { key: 'A', text: '$80\\pi\\text{ cm}^2$' },
        { key: 'B', text: '$96\\pi\\text{ cm}^2$' },
        { key: 'C', text: '$112\\pi\\text{ cm}^2$' },
        { key: 'D', text: '$144\\pi\\text{ cm}^2$' },
        { key: 'E', text: '$160\\pi\\text{ cm}^2$' },
      ],
      correctKey: 'C',
      solutionSteps: [
        'Celkový povrch válce je $S = 2\\pi r^2 + 2\\pi r v$.',
        'Obsah dvou podstav: $2 \\cdot \\pi \\cdot 4^2 = 32\\pi\\text{ cm}^2$. Obsah pláště: $2 \\cdot \\pi \\cdot 4 \\cdot 10 = 80\\pi\\text{ cm}^2$.',
        'Celkem: $S = 32\\pi + 80\\pi = 112\\pi\\text{ cm}^2$. Správná možnost je C.',
      ],
    },

    // Q15 (6 pts – matching A-F)
    {
      id: 'ma25-q15',
      number: 15,
      displayNumber: '15',
      type: 'matching',
      prompt:
        'V sáčku je celkem $40$ kuliček: $14$ červených, $16$ modrých a zbytek tvoří zelené kuličky. Přiřaďte ke každé podúloze (15.1–15.3) odpovídající procentuální výsledek (A–F).',
      maxPoints: 6,
      topic: 'Procenta a slovní úlohy',
      allowDuplicateChoices: false,
      pointsPerCorrect: 2,
      choices: [
        { key: 'A', text: '$20\\,\\%$' },
        { key: 'B', text: '$25\\,\\%$' },
        { key: 'C', text: '$35\\,\\%$' },
        { key: 'D', text: '$40\\,\\%$' },
        { key: 'E', text: '$60\\,\\%$' },
        { key: 'F', text: '$75\\,\\%$' },
      ],
      items: [
        {
          id: '15.1',
          subNumber: '15.1',
          prompt: 'Kolik procent ze všech kuliček tvoří zelené kuličky?',
          correctChoiceKey: 'B',
        },
        {
          id: '15.2',
          subNumber: '15.2',
          prompt: 'O kolik procent je modrých kuliček více než zelených?',
          correctChoiceKey: 'E',
        },
        {
          id: '15.3',
          subNumber: '15.3',
          prompt: 'Kolik procent ze všech kuliček tvoří červené kuličky?',
          correctChoiceKey: 'C',
        },
      ],
      solutionSteps: [
        'Nejprve spočítáme počet zelených kuliček: $40 - 14 - 16 = 10$.',
        '15.1 → B: Podíl zelených kuliček je $\\dfrac{10}{40} = 0{,}25 = 25\\,\\%$.',
        '15.2 → E: Modrých je o $16 - 10 = 6$ více než zelených (základ $10$): $\\dfrac{6}{10} = 60\\,\\%$.',
        '15.3 → C: Podíl červených kuliček je $\\dfrac{14}{40} = \\dfrac{7}{20} = 35\\,\\%$.',
      ],
    },

    // Q16 (6 pts – open math matchstick sequence)
    {
      id: 'ma25-q16',
      number: 16,
      displayNumber: '16',
      type: 'open_math_step_by_step',
      prompt:
        'Ze sirek skládáme za sebou řadu rovnostranných trojúhelníků tak, že každé dva sousední trojúhelníky mají jednu stranu společnou:<br/>• <strong>1. obrazec ($1$ trojúhelník):</strong> $3$ sirky.<br/>• <strong>2. obrazec ($2$ trojúhelníky):</strong> $5$ sirek.<br/>• <strong>3. obrazec ($3$ trojúhelníky):</strong> $7$ sirek.',
      maxPoints: 6,
      topic: 'Posloupnosti a algebraické vyjádření',
      allowNotesWorkspace: true,
      scoringRules: { pointsPerResultField: 2 },
      resultFields: [
        {
          id: '16.1',
          label: '16.1) Počet sirek potřebných na 15. obrazec',
          acceptedAnswers: ['31'],
          unit: 'sirek',
          evaluationMode: 'math',
        },
        {
          id: '16.2',
          label: '16.2) Počet trojúhelníků v obrazci složeném přesně z $85$ sirek',
          acceptedAnswers: ['42'],
          unit: 'trojúhelníků',
          evaluationMode: 'math',
        },
        {
          id: '16.3',
          label: '16.3) Obecný výraz pro počet sirek v $n$-tém obrazci (pomocí proměnné $n$)',
          acceptedAnswers: ['2n+1'],
          evaluationMode: 'math',
        },
      ],
      solutionSteps: [
        'První trojúhelník vyžaduje $3$ sirky a každý další přidaný trojúhelník přidá právě $2$ sirky.',
        'Obecný počet sirek v $n$-tém obrazci je $3 + 2(n - 1) = 2n + 1$ (odpověď pro 16.3).',
        '16.1: Pro $n = 15$ dostaneme $2 \\cdot 15 + 1 = 31$ sirek.',
        '16.2: Řešíme $2n + 1 = 85 \\Rightarrow 2n = 84 \\Rightarrow n = 42$ trojúhelníků.',
      ],
    },
  ],
};
