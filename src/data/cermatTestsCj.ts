import type { CermatTest } from '../types/cermat';

/**
 * Authentic CERMAT-style 9th-grade entrance exam didactic test:
 * Český jazyk a literatura – 2026 (1. řádný termín).
 *
 * 30 questions, total 50 points, 60 minutes.
 */
export const CERMAT_TEST_CJ_2026_1: CermatTest = {
  id: 'cj-2026-riadny-1',
  slug: 'cj-2026-riadny-1',
  title: 'Český jazyk a literatura – 2026 (1. řádný termín)',
  subject: 'cj',
  year: 2026,
  termLabel: '2026 – 1. řádný termín',
  officialQuestionCount: 30,
  maxPoints: 50,
  timeLimitMinutes: 60,
  description:
    'Kompletní didaktický test z českého jazyka a literatury ve formátu jednotné přijímací zkoušky (30 úloh, 50 bodů, 60 minut). Prověří porozumění uměleckému i věcnému textu, pravopis, tvarosloví, skladbu a základy literární teorie.',
  isPublic: true,
  parentContexts: [
    {
      id: 'cj26-ctx-1',
      label: 'VÝCHOZÍ TEXT K ÚLOHÁM 1–5',
      title: 'Zápisky z hodinářské dílny',
      questionNumbers: [1, 2, 3, 4, 5],
      htmlContent: `<p><strong>(1)</strong> Když mistr Hájek odemkl krámek na rohu maloměstského náměstí, vzduch uvnitř ještě voněl chladným ránem a starým strojním olejem. Na policích tikaly desítky hodin, přičemž každé z nich měly vlastní rytmus, jako by mezi sebou <u>vedly tichý rozhovor</u>. Teprve po chvíli se ozvalo těžké odbíjení pendlovek*<sup>1</sup> v zadní místnosti, které všechny drobnější hlasy přehlušilo.</p>
<p><strong>(2)</strong> Učedník Matěj si opatrně nasadil zvětšovací lupu a položil před sebe zašlé kapesní hodinky bez ručiček. Zákazník, jenž je přinesl předešlého dne, o nich věděl jen tolik, že patřily jeho pradědečkovi a po půl století ležely zapomenuté v půdní truhle. Matěj uvolnil zadní víčko a na jeho vnitřní straně spatřil <strong>nejjemnější</strong> rytinu, jakou kdy viděl: drobnou vlaštovku a letopočet 1918.</p>
<p><strong>(3)</strong> „Nelekej se, že <u>setrvačka</u>*<sup>2</sup> stojí,“ promluvil mistr, aniž zvedl oči od vlastního pracovního stolu. „Starý stroj nebývá mrtvý, jen unavený. Kdo na něj spěchá, ten mu spíše uškodí, ale trpělivá ruka mu dokáže vrátit dech.“ Matěj přikývl a uvědomil si, že mistr nemluví pouze o kolečkách a pružinách.</p>
<p><strong>(4)</strong> Ještě před polednem chlapec pečlivě vyčistil každé ozubené kolečko v benzinové lázni a sestavil strojek zpět. Když pak naposledy přitlačil korunku a ozvalo se pravidelné, jasné tikání, cítil takovou radost, jako by právě oživil dávno ztracený příběh.</p>`,
      footnotes: [
        { marker: '*1', text: 'pendlovky – nástěnné kyvadlové hodiny.' },
        { marker: '*2', text: 'setrvačka – kmitající součástka hodinového strojku regulující přesnost chodu.' },
      ],
    },
    {
      id: 'cj26-ctx-2',
      label: 'VÝCHOZÍ TEXT K ÚLOHÁM 7–11',
      title: 'Světla velkoměst a noční opylovači',
      questionNumbers: [7, 8, 9, 10, 11],
      htmlContent: `<p><strong>(1)</strong> Zatímco včely medonosné a čmeláci pracují především za denního světla, nezanedbatelnou část opylování rostlin zajišťuje noční hmyz, zejména můry. Dlouho se předpokládalo, že jejich úloha je ve srovnání s denními opylovači okrajová, avšak výzkumy posledního desetiletí tento názor výrazně poopravily. Noční motýli totiž přenášejí pyl i na mnohem větší vzdálenosti a navštěvují druhy rostlin, které včely běžně opomíjejí.</p>
<p><strong>(2)</strong> Stále hustší síť pouličních lamp však tento <u>křehký</u> systém narušuje. <strong>Umělé osvětlení mate noční hmyz a výrazně snižuje počet jeho návštěv na rozkvetlých loukách.</strong> Biologové zjistili, že na osvětlených plochách klesá návštěvnost nočních opylovačů až o dvě třetiny. Výsledkem je nižší tvorba semen u planých rostlin, což se následně nepříznivě promítá i do potravy denního hmyzu.</p>
<p><strong>(3)</strong> Situaci lze přitom zmírnit relativně dostupnými technickými kroky. Moderní svítidla se stínidly směřují světelný kužel pouze k zemi, nikoli k obloze či do přilehlé zeleně. Zásadní roli hraje také barevná teplota světla: zatímco chladné bílé LED záření hmyz silně přitahuje, teplé jantarové odstíny mají na jeho orientaci mnohem menší vliv.</p>
<p><strong>(4)</strong> Některá evropská města proto zavádějí noční tlumení veřejného osvětlení v parcích a na okrajích zástavby. Tato opatření přinášejí dvojí užitek – šetří elektrickou energii a zároveň <strong>chrání</strong> rozmanitost městské přírody, aniž by snižovala bezpečnost chodců na hlavních komunikacích*<sup>1</sup>.</p>`,
      footnotes: [
        { marker: '*1', text: 'komunikace – zde ve významu dopravní cesta (silnice, chodník).' },
      ],
    },
    {
      id: 'cj26-ctx-3',
      label: 'VÝCHOZÍ TEXT K ÚLOZE 16',
      title: 'Školní turnaj v šachu',
      questionNumbers: [16],
      htmlContent: `<p>V pátek se žáci devátých tříd zůčastnili krajského kola šachového turnaje, které se konalo v budově městské knihovny. Rozhodčí před zahájením soutěže všem vysvětlil pravidla tak srozumitelně, že jim každý bez potíží rozumněl. Naše družstvo bojovalo od prvního kola s velkým nasazením a bez jediné chyby si došlo pro cenné vítěztví. Pořadatelé udělali pro mladé šachisty malou vyjímku a věnovali diplom nejen prvním třem týmům, ale i všem náhradníkům.</p>`,
    },
    {
      id: 'cj26-ctx-4',
      label: 'VÝCHOZÍ TEXTY K ÚLOHÁM 22–26',
      questionNumbers: [22, 23, 24, 25, 26],
      htmlContent: `<p><strong>TEXT 1</strong></p>
<blockquote>
<p>Podzimní vítr česá rákosí,<br/>
nad tichou řekou mlha bílá pluje,<br/>
proudem si listí zlatou zprávu nosí<br/>
a chladný večer břehy <u>utišuje</u>.</p>
<p>Kameny na dně tiše poslouchají,<br/>
jak voda šeptá staré vzpomínky,<br/>
na hladině se hvězdy zrcadlí a hrají,<br/>
než spánek zavře vodní hladinky.</p>
</blockquote>
<p><strong>TEXT 2</strong></p>
<p>Řeka Vltava byla po staletí významnou obchodní tepnou českých zemí. Vorová doprava umožňovala přepravovat <strong>surové</strong> dřevo ze šumavských lesů až do Prahy, kde sloužilo jako stavební materiál i palivo. S rozvojem železnice v devatenáctém století a pozdější výstavbou vltavské kaskády přehrad však vorařství postupně zaniklo; dnes tuto <u>tradiční</u> dovednost připomínají především muzejní expozice a zápis na seznam nehmotného dědictví UNESCO*<sup>1</sup>.</p>`,
      footnotes: [
        { marker: '*1', text: 'UNESCO – Organizace OSN pro vzdělání, vědu a kulturu.' },
      ],
    },
  ],
  questions: [
    // --- ÚLOHY 1–5 (VÝCHOZÍ TEXT 1) ---
    {
      id: 'cj26-q1',
      number: 1,
      displayNumber: '1',
      type: 'single_choice',
      parentContextId: 'cj26-ctx-1',
      prompt: 'Které z následujících tvrzení jednoznačně vyplývá z výchozího textu?',
      maxPoints: 1,
      topic: 'Porozumění uměleckému textu',
      options: [
        { key: 'A', text: 'Mistr Hájek kapesní hodinky po vyčištění sám složil a předal zákazníkovi.' },
        { key: 'B', text: 'Kapesní hodinky patřily pradědečkovi zákazníka a dlouhou dobu nebyly používány.' },
        { key: 'C', text: 'Zákazník předem věděl, že uvnitř víčka hodinek je vyryta drobná vlaštovka.' },
        { key: 'D', text: 'Matějovi se nepodařilo rozběhnout strojek hodinek ani do poledne.' },
      ],
      correctKey: 'B',
      solutionSteps: [
        'V odstavci (2) se uvádí, že zákazník věděl jen to, že hodinky patřily jeho pradědečkovi a po půl století ležely zapomenuté v půdní truhle.',
        'Možnost A odporuje odstavci (4) – hodinky vyčistil a sestavil učedník Matěj.',
        'Možnosti C a D jsou v přímém rozporu s textem (o rytině zákazník nevěděl; Matěj hodinky opravil ještě před polednem).',
      ],
    },
    {
      id: 'cj26-q2',
      number: 2,
      displayNumber: '2',
      type: 'single_choice',
      parentContextId: 'cj26-ctx-1',
      prompt: 'Co vyjadřuje podtržené slovní spojení „vedly tichý rozhovor“ v odstavci (1)?',
      maxPoints: 1,
      topic: 'Umělecké jazykové prostředky',
      options: [
        { key: 'A', text: 'Hodiny vydávaly nepravidelné tiché tikání, které působilo dojmem lidské komunikace.' },
        { key: 'B', text: 'Mistr Hájek a Matěj si šeptali, aby nevyrušili zákazníky na náměstí.' },
        { key: 'C', text: 'Několik rozbitých hodin v dílně vydávalo hlasité odbíjení.' },
        { key: 'D', text: 'Zákazníci na policích zanechali písemné vzkazy k opravám.' },
      ],
      correctKey: 'A',
      solutionSteps: [
        'Jde o personifikaci (zosobnění) spojenou s přirovnáním („jako by mezi sebou vedly tichý rozhovor“).',
        'Různé rytmy tikání desítek hodin vytvářejí v dílně tichou zvukovou kulisu připomínající rozhovor.',
      ],
    },
    {
      id: 'cj26-q3',
      number: 3,
      displayNumber: '3',
      type: 'short_text_input',
      parentContextId: 'cj26-ctx-1',
      prompt: 'Vypište z odstavce (2) výchozího textu:',
      maxPoints: 2,
      topic: 'Tvarosloví a práce s textem',
      scoringRules: { pointsPerCorrect: 1 },
      fields: [
        {
          id: '3.1',
          subNumber: '3.1',
          label: 'tučně vyznačené přídavné jméno v 1. stupni (základní tvar, rod ženský, 1. pád j. č.)',
          placeholder: 'např. jemná',
          acceptedAnswers: ['jemná'],
          caseSensitive: false,
          evaluationMode: 'text',
        },
        {
          id: '3.2',
          subNumber: '3.2',
          label: 'vztažné zájmeno použité v druhé větě odstavce (2) (přesný tvar z textu)',
          placeholder: 'jedno slovo',
          acceptedAnswers: ['jenž'],
          caseSensitive: false,
          evaluationMode: 'text',
        },
      ],
      solutionSteps: [
        '3.1: Tučně vyznačené slovo „nejjemnější“ je 3. stupeň přídavného jména „jemný“; 1. stupeň v ženském rodě a 1. pádě jednotného čísla zní „jemná“.',
        '3.2: Ve druhé větě („Zákazník, jenž je přinesl…“) je vztažným zájmenem knižní tvar „jenž“.',
      ],
    },
    {
      id: 'cj26-q4',
      number: 4,
      displayNumber: '4',
      type: 'true_false_group',
      parentContextId: 'cj26-ctx-1',
      prompt: 'Rozhodněte o každém z následujících tvrzení, zda odpovídá výchozímu textu (ANO), či nikoli (NE).',
      maxPoints: 2,
      topic: 'Porozumění textu',
      scoringRules: {
        pointsByCorrectCount: { 4: 2, 3: 1, 2: 0, 1: 0, 0: 0 },
      },
      statements: [
        {
          id: '4.1',
          subNumber: '4.1',
          text: 'Hodinářská dílna ležela na okraji velkoměsta v nově postavené čtvrti.',
          correct: false,
        },
        {
          id: '4.2',
          subNumber: '4.2',
          text: 'Matěj opravoval hodinky, kterým chyběly ručičky.',
          correct: true,
        },
        {
          id: '4.3',
          subNumber: '4.3',
          text: 'Mistr Hájek při své promluvě k Matějovi nepřestal pracovat u svého stolu.',
          correct: true,
        },
        {
          id: '4.4',
          subNumber: '4.4',
          text: 'Opravené kapesní hodinky se podařilo uvést do chodu až pozdě odpoledne.',
          correct: false,
        },
      ],
      solutionSteps: [
        '4.1 NE – krámek se nacházel „na rohu maloměstského náměstí“.',
        '4.2 ANO – v odstavci (2) čteme „zašlé kapesní hodinky bez ručiček“.',
        '4.3 ANO – mistr promluvil, „aniž zvedl oči od vlastního pracovního stolu“.',
        '4.4 NE – Matěj opravil hodinky „ještě před polednem“.',
      ],
    },
    {
      id: 'cj26-q5',
      number: 5,
      displayNumber: '5',
      type: 'single_choice',
      parentContextId: 'cj26-ctx-1',
      prompt: 'Jaká vypravěčská forma je použita ve výchozím textu?',
      maxPoints: 1,
      topic: 'Literární teorie – vypravěč',
      options: [
        { key: 'A', text: 'Ich-forma – příběh vypráví sám učedník Matěj v 1. osobě.' },
        { key: 'B', text: 'Er-forma – vypravěč stojí mimo děj a vypráví ve 3. osobě.' },
        { key: 'C', text: 'Du-forma – text je psán formou oslovení čtenáře ve 2. osobě.' },
        { key: 'D', text: 'Dramatický dialog bez vypravěče, členěný pouze na repliky postav.' },
      ],
      correctKey: 'B',
      solutionSteps: [
        'Celý příběh je vyprávěn ve 3. osobě („mistr Hájek odemkl“, „Matěj si nasadil“, „chlapec vyčistil“).',
        'Jedná se tedy o klasickou er-formu (vševědoucího vypravěče, který zná i Matějovy pocity).',
      ],
    },

    // --- ÚLOHA 6 (SAMOSTATNÁ – TVAROSLOVÍ / TVOŘENÍ SLOV) ---
    {
      id: 'cj26-q6',
      number: 6,
      displayNumber: '6',
      type: 'short_text_input',
      prompt: 'Doplňte požadované spisovné tvary slov podle zadání:',
      maxPoints: 2,
      topic: 'Tvoření slov a tvarosloví',
      scoringRules: { pointsPerCorrect: 1 },
      fields: [
        {
          id: '6.1',
          subNumber: '6.1',
          label: 'Utvořte podstatné jméno dějové od slovesa „číst“ (1. pád j. č.)',
          placeholder: 'jedno slovo',
          acceptedAnswers: ['čtení'],
          caseSensitive: false,
          evaluationMode: 'text',
        },
        {
          id: '6.2',
          subNumber: '6.2',
          label: 'Napište spisovný tvar 2. pádu množného čísla podstatného jména „lžíce“',
          placeholder: 'jedno slovo',
          acceptedAnswers: ['lžic'],
          caseSensitive: false,
          evaluationMode: 'text',
        },
      ],
      solutionSteps: [
        '6.1: Podstatné jméno dějové od slovesa „číst“ se tvoří příponou -ní: „čtení“.',
        '6.2: Podstatné jméno „lžíce“ (vzor růže) má v 2. pádě množného čísla bezkoncovkový tvar se zkrácením kmenové samohlásky: „(bez) lžic“.',
      ],
    },

    // --- ÚLOHY 7–11 (VÝCHOZÍ TEXT 2) ---
    {
      id: 'cj26-q7',
      number: 7,
      displayNumber: '7',
      type: 'true_false_group',
      parentContextId: 'cj26-ctx-2',
      prompt: 'Rozhodněte o každém z následujících tvrzení, zda odpovídá výchozímu textu (ANO), či nikoli (NE).',
      maxPoints: 2,
      topic: 'Porozumění věcnému textu',
      scoringRules: {
        pointsByCorrectCount: { 4: 2, 3: 1, 2: 0, 1: 0, 0: 0 },
      },
      statements: [
        {
          id: '7.1',
          subNumber: '7.1',
          text: 'Noční motýli navštěvují výhradně tytéž druhy rostlin jako včely medonosné.',
          correct: false,
        },
        {
          id: '7.2',
          subNumber: '7.2',
          text: 'Úbytek nočních opylovačů může nepřímo ovlivnit i potravu denního hmyzu.',
          correct: true,
        },
        {
          id: '7.3',
          subNumber: '7.3',
          text: 'Teplé jantarové světlo ruší orientaci nočního hmyzu méně než chladné bílé LED světlo.',
          correct: true,
        },
        {
          id: '7.4',
          subNumber: '7.4',
          text: 'Evropská města kvůli ochraně hmyzu zcela vypínají osvětlení na hlavních silnicích.',
          correct: false,
        },
      ],
      solutionSteps: [
        '7.1 NE – v odstavci (1) stojí, že noční motýli navštěvují i druhy rostlin, které včely běžně opomíjejí.',
        '7.2 ANO – odstavec (2) uvádí, že nižší tvorba semen se nepříznivě promítá i do potravy denního hmyzu.',
        '7.3 ANO – odstavec (3) porovnává chladné bílé LED záření s teplými jantarovými odstíny.',
        '7.4 NE – v odstavci (4) jde o noční tlumení v parcích a na okrajích zástavby bez snížení bezpečnosti na hlavních komunikacích.',
      ],
    },
    {
      id: 'cj26-q8',
      number: 8,
      displayNumber: '8',
      type: 'single_choice',
      parentContextId: 'cj26-ctx-2',
      prompt: 'Která z následujících charakteristik nejlépe vystihuje výchozí text?',
      maxPoints: 1,
      topic: 'Slohové útvary a funkční styly',
      options: [
        { key: 'A', text: 'Jde o populárně-naučný text, který srozumitelně představuje přírodovědný problém a jeho řešení.' },
        { key: 'B', text: 'Jde o úřední vyhlášku nařizující občanům výměnu domácích svítidel.' },
        { key: 'C', text: 'Jde o umělecký popis krajiny plný básnických přívlastků a metafor.' },
        { key: 'D', text: 'Jde o subjektivní fejeton založený na humorných historkách z autorova života.' },
      ],
      correctKey: 'A',
      solutionSteps: [
        'Text je psán věcně, spisovně, opírá se o zjištění biologů a vysvětluje příčiny i řešení světelného znečištění pro širokou veřejnost.',
        'Splňuje tak všechny znaky populárně-naučného textu.',
      ],
    },
    {
      id: 'cj26-q9',
      number: 9,
      displayNumber: '9',
      type: 'single_choice',
      parentContextId: 'cj26-ctx-2',
      prompt: 'Jakým větným členem je podtržené slovo „křehký“ v odstavci (2)?',
      maxPoints: 1,
      topic: 'Skladba – větné členy',
      options: [
        { key: 'A', text: 'Přívlastek shodný' },
        { key: 'B', text: 'Přívlastek neshodný' },
        { key: 'C', text: 'Předmět' },
        { key: 'D', text: 'Příslovečné určení způsobu' },
      ],
      correctKey: 'A',
      solutionSteps: [
        'Ve spojení „tento křehký systém“ rozvíjí přídavné jméno „křehký“ podstatné jméno „systém“ (jaký systém? křehký).',
        'Shoduje se s řídícím podstatným jménem v pádě, čísle i rodě – jde tedy o přívlastek shodný (Pks).',
      ],
    },
    {
      id: 'cj26-q10',
      number: 10,
      displayNumber: '10',
      type: 'short_text_input',
      parentContextId: 'cj26-ctx-2',
      prompt:
        'Vypište z tučně vyznačené věty v odstavci (2) základní skladební dvojici (u přísudku vypište pouze první slovesný tvar; bez rozvíjejících členů):',
      maxPoints: 2,
      topic: 'Skladba – základní skladební dvojice',
      scoringRules: { pointsPerCorrect: 1 },
      fields: [
        {
          id: '10.1',
          subNumber: '10.1',
          label: 'Podmět (jedno slovo)',
          placeholder: 'podmět',
          acceptedAnswers: ['osvětlení'],
          caseSensitive: false,
          evaluationMode: 'text',
        },
        {
          id: '10.2',
          subNumber: '10.2',
          label: 'První člen několikanásobného přísudku (jedno slovo)',
          placeholder: 'přísudek',
          acceptedAnswers: ['mate'],
          caseSensitive: false,
          evaluationMode: 'text',
        },
      ],
      solutionSteps: [
        'Tučně vyznačená věta zní: „Umělé osvětlení mate noční hmyz a výrazně snižuje počet jeho návštěv na rozkvetlých loukách.“',
        '10.1: Podmětem (kdo, co mate a snižuje?) je podstatné jméno „osvětlení“ („umělé“ je rozvíjející přívlastek shodný).',
        '10.2: Přísudek je několikanásobný („mate a snižuje“), jeho prvním členem je sloveso „mate“.',
      ],
    },
    {
      id: 'cj26-q11',
      number: 11,
      displayNumber: '11',
      type: 'single_choice',
      parentContextId: 'cj26-ctx-2',
      prompt: 'Které slovo může nejlépe nahradit tučně vyznačené sloveso „chrání“ v odstavci (4), aniž by se změnil smysl věty?',
      maxPoints: 1,
      topic: 'Slovní zásoba – synonyma',
      options: [
        { key: 'A', text: 'ohrožují' },
        { key: 'B', text: 'podporují' },
        { key: 'C', text: 'opatrují a brání' },
        { key: 'D', text: 'uchovávají' },
      ],
      correctKey: 'D',
      solutionSteps: [
        'V kontextu „chrání rozmanitost městské přírody“ má sloveso význam zachování a udržení biologické rozmanitosti.',
        'Nejpřesnějším kontextovým synonymem zachovávajícím styl i gramatickou vazbu (4. pád) je „uchovávají“.',
      ],
    },

    // --- ÚLOHY 12–15 (JAZYKOVÁ SPRÁVNOST, VELKÁ PÍSMENA, ČÁRKY, ŘAZENÍ TEXTU) ---
    {
      id: 'cj26-q12',
      number: 12,
      displayNumber: '12',
      type: 'single_choice',
      prompt: 'Ve které z následujících vět je pravopisně i tvaroslovně vše zcela správně?',
      maxPoints: 1,
      topic: 'Spisovná čeština a pravopis',
      options: [
        { key: 'A', text: 'Bez dobrých rad bysme ten náročný výstup nezvládli.' },
        { key: 'B', text: 'Děti si s nadšením prohlížely oba dva nové modely vlaků.' },
        { key: 'C', text: 'Na výletě jsme potkali několik přátelských lidích z vedlejší obce.' },
        { key: 'D', text: 'Kdyby jsi přišel včas, stihli bychom začátek představení.' },
      ],
      correctKey: 'B',
      solutionSteps: [
        'A obsahuje nespisovný tvar „bysme“ (správně „bychom“).',
        'C obsahuje chybný tvar „lidích“ (správně „lidí“).',
        'D obsahuje nespisovné „kdyby jsi“ (správně „kdybys“).',
        'B je zcela spisovné („děti“ – rod ženský v množném čísle -> „prohlížely“, „oba dva modely“ je správně).',
      ],
    },
    {
      id: 'cj26-q13',
      number: 13,
      displayNumber: '13',
      type: 'single_choice',
      prompt: 'Ve které z následujících možností jsou všechna velká písmena napsána pravopisně správně?',
      maxPoints: 1,
      topic: 'Pravopis – velká písmena',
      options: [
        { key: 'A', text: 'Karlův Most, Staroměstské náměstí, České středohoří' },
        { key: 'B', text: 'Karlův most, Staroměstské náměstí, České Středohoří' },
        { key: 'C', text: 'Karlův most, Staroměstské náměstí, České středohoří' },
        { key: 'D', text: 'Karlův most, Staroměstské Náměstí, České středohoří' },
      ],
      correctKey: 'C',
      solutionSteps: [
        'V názvech staveb, náměstí a pohoří s obecným jménem na druhém místě se píše velké písmeno jen na začátku prvního slova.',
        'Správně tedy píšeme: „Karlův most“, „Staroměstské náměstí“ i „České středohoří“ (možnost C).',
      ],
    },
    {
      id: 'cj26-q14',
      number: 14,
      displayNumber: '14',
      type: 'single_choice',
      prompt: 'Ve které z následujících vět je čárka napsána na všech místech správně?',
      maxPoints: 1,
      topic: 'Interpunkce – psaní čárek',
      options: [
        { key: 'A', text: 'Kniha, kterou mi doporučila sestra mě opravdu zaujala.' },
        { key: 'B', text: 'Nevěděl jsem zda máme vzít pláštěnky, nebo jen deštníky.' },
        { key: 'C', text: 'Přestože od rána vytrvale pršelo, vyrazili jsme na plánovanou túru.' },
        { key: 'D', text: 'Koupili jsme jablka, hrušky, a čerstvé borůvky z místní farmy.' },
      ],
      correctKey: 'C',
      solutionSteps: [
        'V A chybí druhá čárka oddělující vloženou vedlejší větu („…sestra, mě…“).',
        'V B chybí čárka před spojkou „zda“ uvádějící vedlejší větu.',
        'V D je přebytečná čárka před slučovací spojkou „a“.',
        'V C je čárka mezi vedlejší větou přípustkovou a hlavní větou zcela správně.',
      ],
    },
    {
      id: 'cj26-q15',
      number: 15,
      displayNumber: '15',
      type: 'ordering',
      prompt: 'Seřaďte následující části textu (A–F) tak, aby na sebe logicky a gramaticky navazovaly.',
      maxPoints: 3,
      topic: 'Kompozice a soudržnost textu',
      blocks: [
        {
          key: 'A',
          text: 'Díky tomuto chytrému nápadu se její malé pekárně brzy dařilo tak dobře, že musela přijmout dva pomocníky.',
        },
        {
          key: 'B',
          text: 'Zákazníci si totiž mohli sami sledovat, jak těsto kyne a jak z pece voní čerstvé bochníky.',
        },
        {
          key: 'C',
          text: 'Klára dlouho snila o tom, že si v malé uličce blízko nádraží otevře vlastní řemeslnou pekárnu.',
        },
        {
          key: 'D',
          text: 'Když konečně našla vhodný prostor, rozhodla se nechat mezi prodejnou a pecí jen velkou prosklenou stěnu.',
        },
        {
          key: 'E',
          text: 'Dnes k ní chodí stálí hosté z celého města a její kváskový chléb mizí z polic ještě před polednem.',
        },
        {
          key: 'F',
          text: 'Právě tento otevřený pohled do výroby vzbudil u kolemjdoucích zvědavost a přilákal první nadšené návštěvníky.',
        },
      ],
      correctOrder: ['C', 'D', 'F', 'B', 'A', 'E'],
      scoringRules: {
        fullPoints: 3,
        adjacentPairPoints: { 5: 3, 4: 2, 3: 1, 2: 0, 1: 0, 0: 0 },
      },
      solutionSteps: [
        'C otevírá příběh představením postavy Kláry a jejího snu o pekárně.',
        'D plynule navazuje nalezením prostoru a nápadem s prosklenou stěnou.',
        'F odkazuje zájmenem „tento otevřený pohled“ na prosklenou stěnu z D.',
        'B vysvětluje spojkou „totiž“, proč byli první návštěvníci nadšení.',
        'A shrnuje úspěch („Díky tomuto chytrému nápadu…“) a přijetí pomocníků.',
        'E uzavírá vyprávění pohledem do současnosti („Dnes k ní chodí…“). Správné pořadí: C – D – F – B – A – E.',
      ],
    },

    // --- ÚLOHA 16 (PRAVOPISNÉ CHYBY – VÝCHOZÍ TEXT 3) ---
    {
      id: 'cj26-q16',
      number: 16,
      displayNumber: '16',
      type: 'short_text_input',
      parentContextId: 'cj26-ctx-3',
      prompt:
        'Najděte ve výchozím textu 4 slova, která jsou zapsána s pravopisnou chybou, a napište je pravopisně SPRÁVNĚ (ve stejném tvaru, v jakém jsou v textu). Na pořadí slov nezáleží; za každé nesprávně uvedené slovo navíc se strhává 1 bod.',
      maxPoints: 4,
      topic: 'Pravopisná korektura textu',
      unorderedSet: true,
      scoringRules: {
        pointsPerCorrect: 1,
        penaltyPerExtra: 1,
        penaltyPerMissing: 0,
      },
      fields: [
        {
          id: '16.1',
          subNumber: '16.1',
          label: '1. opravené slovo',
          placeholder: 'napište správný tvar',
          acceptedAnswers: ['zúčastnili'],
          caseSensitive: true,
          evaluationMode: 'text',
        },
        {
          id: '16.2',
          subNumber: '16.2',
          label: '2. opravené slovo',
          placeholder: 'napište správný tvar',
          acceptedAnswers: ['rozuměl'],
          caseSensitive: true,
          evaluationMode: 'text',
        },
        {
          id: '16.3',
          subNumber: '16.3',
          label: '3. opravené slovo',
          placeholder: 'napište správný tvar',
          acceptedAnswers: ['vítězství'],
          caseSensitive: true,
          evaluationMode: 'text',
        },
        {
          id: '16.4',
          subNumber: '16.4',
          label: '4. opravené slovo',
          placeholder: 'napište správný tvar',
          acceptedAnswers: ['výjimku'],
          caseSensitive: true,
          evaluationMode: 'text',
        },
      ],
      solutionSteps: [
        '„zůčastnili“ → správně „zúčastnili“ (po předponě z- stojí kořen začínající na ú-: z-účastnit se).',
        '„rozumněl“ → správně „rozuměl“ (sloveso odvozené od „rozum“, nikoli od přídavného jména „rozumný“).',
        '„vítěztví“ → správně „vítězství“ (vítěz + přípona -ství → skupina -zstv-).',
        '„vyjímku“ → správně „výjimku“ (předpona vý- je dlouhá, kořen -jim- krátký).',
      ],
    },

    // --- ÚLOHA 17 (PŘIŘAZOVÁNÍ – BEZ OPAKOVÁNÍ MOŽNOSTÍ) ---
    {
      id: 'cj26-q17',
      number: 17,
      displayNumber: '17',
      type: 'matching',
      prompt:
        'Přiřaďte k jednotlivým ukázkám (17.1–17.3) odpovídající básnický prostředek (A–F). Každou možnost lze použít nejvýše jednou.',
      maxPoints: 3,
      topic: 'Literární teorie – básnické prostředky',
      allowDuplicateChoices: false,
      pointsPerCorrect: 1,
      choices: [
        { key: 'A', text: 'přirovnání' },
        { key: 'B', text: 'personifikace' },
        { key: 'C', text: 'oxymóron' },
        { key: 'D', text: 'hyperbola (nadsázka)' },
        { key: 'E', text: 'anafora' },
        { key: 'F', text: 'řečnická otázka' },
      ],
      items: [
        {
          id: '17.1',
          subNumber: '17.1',
          prompt: '„Zimní mráz kreslil po oknech stříbrné květy a tiše zpíval v komíně.“',
          correctChoiceKey: 'B',
        },
        {
          id: '17.2',
          subNumber: '17.2',
          prompt: '„Už jsem ti to opakoval snad milionkrát, tak mě konečně poslouchej!“',
          correctChoiceKey: 'D',
        },
        {
          id: '17.3',
          subNumber: '17.3',
          prompt: '„V starém hradě vládlo ohlušující ticho.“',
          correctChoiceKey: 'C',
        },
      ],
      solutionSteps: [
        '17.1 → B (personifikace): mráz dostává lidské činnosti („kreslil“, „zpíval“).',
        '17.2 → D (hyperbola): zjevné zveličení („milionkrát“).',
        '17.3 → C (oxymóron): spojení významově protikladných slov („ohlušující ticho“).',
      ],
    },

    // --- ÚLOHY 18–21 (SLOVOTVORBA, SLOVESA, TVAROSLOVÍ, FRAZEOLOGIE) ---
    {
      id: 'cj26-q18',
      number: 18,
      displayNumber: '18',
      type: 'single_choice',
      prompt: 'Ve které z následujících řad jsou všechna slova vzájemně příbuzná (mají stejný kořen)?',
      maxPoints: 1,
      topic: 'Stavba slova – slova příbuzná',
      options: [
        { key: 'A', text: 'les, lesník, lesklý, zalesnit' },
        { key: 'B', text: 'voda, vodník, vodovod, povodeň' },
        { key: 'C', text: 'hora, horolezec, hořet, pohoří' },
        { key: 'D', text: 'kolo, koloběžka, koláč, kolena' },
      ],
      correctKey: 'B',
      solutionSteps: [
        'V řadě B mají všechna slova společný kořen „vod-“ (voda, vod-ník, vod-o-vod, po-vod-eň).',
        'V A nepatří „lesklý“ (kořen lesk-), v C nepatří „hořet“ (kořen hoř-), v D nepatří „kolena“ (kořen kolen-).',
      ],
    },
    {
      id: 'cj26-q19',
      number: 19,
      displayNumber: '19',
      type: 'single_choice',
      prompt: 'Ve které z následujících možností jsou obě slovesa vidově dokonavá?',
      maxPoints: 1,
      topic: 'Tvarosloví – slovesný vid',
      options: [
        { key: 'A', text: 'napsat, přečíst' },
        { key: 'B', text: 'psát, dočíst' },
        { key: 'C', text: 'běhat, doběhnout' },
        { key: 'D', text: 'nakupovat, zaplatit' },
      ],
      correctKey: 'A',
      solutionSteps: [
        'Dokonavá slovesa označují děj ukončený a nelze u nich tvořit složený budoucí čas s „budu“.',
        '„napsat“ i „přečíst“ jsou obě dokonavá (napíšu, přečtu). V ostatních možnostech je vždy jedno sloveso nedokonavé (psát, běhat, nakupovat).',
      ],
    },
    {
      id: 'cj26-q20',
      number: 20,
      displayNumber: '20',
      type: 'short_text_input',
      prompt: 'Napište přesné spisovné tvary následujících slov:',
      maxPoints: 2,
      topic: 'Tvarosloví – skloňování a časování',
      scoringRules: { pointsPerCorrect: 1 },
      fields: [
        {
          id: '20.1',
          subNumber: '20.1',
          label: '2. osoba množného čísla rozkazovacího způsobu slovesa „péct“',
          placeholder: 'např. nesete → neste',
          acceptedAnswers: ['pecte'],
          caseSensitive: false,
          evaluationMode: 'text',
        },
        {
          id: '20.2',
          subNumber: '20.2',
          label: '7. pád množného čísla podstatného jména „kost“',
          placeholder: 's kým, čím?',
          acceptedAnswers: ['kostmi'],
          caseSensitive: false,
          evaluationMode: 'text',
        },
      ],
      solutionSteps: [
        '20.1: Sloveso „péct“ má spisovný rozkazovací způsob: pec, pecme, pecte.',
        '20.2: Podstatné jméno „kost“ (vzor kost) má v 7. pádě množného čísla tvar „(s) kostmi“.',
      ],
    },
    {
      id: 'cj26-q21',
      number: 21,
      displayNumber: '21',
      type: 'single_choice',
      prompt: 'Co znamená ustálené slovní spojení „vzít nohy na ramena“?',
      maxPoints: 1,
      topic: 'Frazeologie',
      options: [
        { key: 'A', text: 'Důkladně se připravit na dlouhou pěší výpravu.' },
        { key: 'B', text: 'Rychle a spěšně utéct před nebezpečím nebo nepříjemností.' },
        { key: 'C', text: 'Odpočinout si po náročné fyzické práci.' },
        { key: 'D', text: 'Odmítnout pomoc druhým v obtížné situaci.' },
      ],
      correctKey: 'B',
      solutionSteps: [
        'Frazém „vzít nohy na ramena“ znamená vzít se rychle k útěku, zmizet co nejrychleji.',
      ],
    },

    // --- ÚLOHY 22–26 (VÝCHOZÍ TEXTY 4 – POROVNÁNÍ TEXTU 1 A TEXTU 2) ---
    {
      id: 'cj26-q22',
      number: 22,
      displayNumber: '22',
      type: 'true_false_group',
      parentContextId: 'cj26-ctx-4',
      prompt: 'Rozhodněte o každém z následujících tvrzení o TEXTU 1 a TEXTU 2, zda je pravdivé (ANO), či nikoli (NE).',
      maxPoints: 2,
      topic: 'Porovnání uměleckého a věcného textu',
      scoringRules: {
        pointsByCorrectCount: { 4: 2, 3: 1, 2: 0, 1: 0, 0: 0 },
      },
      statements: [
        {
          id: '22.1',
          subNumber: '22.1',
          text: 'Oba výchozí texty spojuje motiv řeky, avšak liší se svým funkčním stylem.',
          correct: true,
        },
        {
          id: '22.2',
          subNumber: '22.2',
          text: 'TEXT 1 zachycuje konkrétní historickou událost spojenou s výstavbou přehrad.',
          correct: false,
        },
        {
          id: '22.3',
          subNumber: '22.3',
          text: 'Podle TEXTU 2 přispěl k zániku vorařství mimo jiné rozvoj železniční dopravy.',
          correct: true,
        },
        {
          id: '22.4',
          subNumber: '22.4',
          text: 'V TEXTU 2 se uvádí, že vorařství je dnes stále běžným způsobem zásobování Prahy dřevem.',
          correct: false,
        },
      ],
      solutionSteps: [
        '22.1 ANO – oba texty pracují s tématem řeky; TEXT 1 je umělecký (báseň), TEXT 2 je věcný/odborný.',
        '22.2 NE – TEXT 1 je přírodní lyrika zachycující podzimní večer u řeky, nikoli historii přehrad.',
        '22.3 ANO – TEXT 2 zmiňuje rozvoj železnice v 19. století a stavbu přehradní kaskády.',
        '22.4 NE – vorařství zaniklo, připomínají ho muzejní expozice a zápis v UNESCO.',
      ],
    },
    {
      id: 'cj26-q23',
      number: 23,
      displayNumber: '23',
      type: 'single_choice',
      parentContextId: 'cj26-ctx-4',
      prompt: 'Jaký druh rýmu je použit v první sloce TEXTU 1?',
      maxPoints: 1,
      topic: 'Literární teorie – verš a rým',
      options: [
        { key: 'A', text: 'sdružený (AABB)' },
        { key: 'B', text: 'střídavý (ABAB)' },
        { key: 'C', text: 'obkročný (ABBA)' },
        { key: 'D', text: 'přerývaný (ABCB)' },
      ],
      correctKey: 'B',
      solutionSteps: [
        'Koncová slova 1. sloky: rákosí (A) – pluje (B) – nosí (A) – utišuje (B).',
        'Schéma ABAB odpovídá střídavému rýmu (možnost B).',
      ],
    },
    {
      id: 'cj26-q24',
      number: 24,
      displayNumber: '24',
      type: 'single_choice',
      parentContextId: 'cj26-ctx-4',
      prompt: 'Ke kterému literárnímu druhu náleží TEXT 1?',
      maxPoints: 1,
      topic: 'Literární teorie – literární druhy',
      options: [
        { key: 'A', text: 'lyrika' },
        { key: 'B', text: 'epika' },
        { key: 'C', text: 'drama' },
        { key: 'D', text: 'publicistika' },
      ],
      correctKey: 'A',
      solutionSteps: [
        'TEXT 1 nemá děj ani postavy; vyjadřuje náladu a smyslový prožitek podzimní podvečerní krajiny u řeky.',
        'Jde tedy o přírodní lyriku (literární druh: lyrika).',
      ],
    },
    {
      id: 'cj26-q25',
      number: 25,
      displayNumber: '25',
      type: 'short_text_input',
      parentContextId: 'cj26-ctx-4',
      prompt: 'Odpovězte jedním slovem na základě TEXTU 1 a TEXTU 2:',
      maxPoints: 2,
      topic: 'Práce s textem a slovní zásoba',
      scoringRules: { pointsPerCorrect: 1 },
      fields: [
        {
          id: '25.1',
          subNumber: '25.1',
          label: 'Vypište z 2. sloky TEXTU 1 sloveso, které tvoří personifikaci ve spojení s podstatným jménem „voda“',
          placeholder: 'jedno slovo z textu',
          acceptedAnswers: ['šeptá'],
          caseSensitive: false,
          evaluationMode: 'text',
        },
        {
          id: '25.2',
          subNumber: '25.2',
          label: 'Napište jednoslovné antonymum k podtrženému přídavnému jménu „tradiční“ z TEXTU 2 (např. ve spojení tradiční / … dovednost)',
          placeholder: 'např. moderní',
          acceptedAnswers: ['moderní', 'novodobou', 'novodobá', 'netradiční', 'současná', 'současnou'],
          caseSensitive: false,
          evaluationMode: 'text',
        },
      ],
      solutionSteps: [
        '25.1: Ve verši „jak voda šeptá staré vzpomínky“ je personifikačním slovesem „šeptá“.',
        '25.2: Antonymem (slovem opačného významu) k „tradiční“ je např. „moderní“, „netradiční“ nebo „novodobá“.',
      ],
    },
    {
      id: 'cj26-q26',
      number: 26,
      displayNumber: '26',
      type: 'single_choice',
      parentContextId: 'cj26-ctx-4',
      prompt: 'Co v TEXTU 2 znamená tučně vyznačené slovo „surové“ ve spojení „surové dřevo“?',
      maxPoints: 1,
      topic: 'Slovní zásoba – mnohoznačnost slov',
      options: [
        { key: 'A', text: 'Nezpracované, neotesané dřevo určené k dalšímu zpracování.' },
        { key: 'B', text: 'Hrubé, bezohledné chování vorařů na řece.' },
        { key: 'C', text: 'Dřevo zničené dlouhým pobytem ve vodě.' },
        { key: 'D', text: 'Tepelně neupravené jídlo pro posádku vorů.' },
      ],
      correctKey: 'A',
      solutionSteps: [
        'Slovo „surový“ je mnohoznačné. Ve spojení s materiálem (surové dřevo, surová ropa) znamená „nezpracovaný, v původním stavu“.',
      ],
    },

    // --- ÚLOHA 27 (PŘIŘAZOVÁNÍ – S OPAKOVÁNÍM MOŽNOSTÍ) ---
    {
      id: 'cj26-q27',
      number: 27,
      displayNumber: '27',
      type: 'matching',
      prompt:
        'Určete druh vedlejší věty podtržené v jednotlivých souvětích (27.1–27.3) a přiřaďte odpovídající možnost (A–E). Každou možnost lze použít i vícekrát.',
      maxPoints: 3,
      topic: 'Skladba – druhy vedlejších vět',
      allowDuplicateChoices: true,
      pointsPerCorrect: 1,
      choices: [
        { key: 'A', text: 'vedlejší věta předmětná' },
        { key: 'B', text: 'vedlejší věta přívlastková' },
        { key: 'C', text: 'vedlejší věta příslovečná časová' },
        { key: 'D', text: 'vedlejší věta příslovečná příčinná (důvodová)' },
        { key: 'E', text: 'vedlejší věta příslovečná podmínková' },
      ],
      items: [
        {
          id: '27.1',
          subNumber: '27.1',
          prompt: 'Učitel nám připomněl, <u>že zítra píšeme čtvrtletní práci</u>.',
          correctChoiceKey: 'A',
        },
        {
          id: '27.2',
          subNumber: '27.2',
          prompt: 'Navštívili jsme hrad, <u>který byl postaven ve čtrnáctém století</u>.',
          correctChoiceKey: 'B',
        },
        {
          id: '27.3',
          subNumber: '27.3',
          prompt: 'Přišel jsem si půjčit knihu, <u>o níž jsi mi včera vyprávěl</u>.',
          correctChoiceKey: 'B',
        },
      ],
      solutionSteps: [
        '27.1 → A (předmětná): Co nám učitel připomněl? Že zítra píšeme čtvrtletní práci (4. pád – předmět).',
        '27.2 → B (přívlastková): Jaký hrad jsme navštívili? Který byl postaven ve 14. století (rozvíjí podstatné jméno hrad).',
        '27.3 → B (přívlastková): Jakou knihu jsem si přišel půjčit? O níž jsi mi včera vyprávěl (rozvíjí podstatné jméno knihu; možnost B se zde opakuje).',
      ],
    },

    // --- ÚLOHA 28 (PŘIŘAZOVÁNÍ – VÝZNAMOVÉ POMĚRY MEZI HLAVNÍMI VĚTAMI) ---
    {
      id: 'cj26-q28',
      number: 28,
      displayNumber: '28',
      type: 'matching',
      prompt:
        'Přiřaďte k jednotlivým souvětím (28.1–28.3) správný významový poměr mezi hlavními větami (A–E). Každou možnost lze použít nejvýše jednou.',
      maxPoints: 3,
      topic: 'Skladba – poměry mezi hlavními větami',
      allowDuplicateChoices: false,
      pointsPerCorrect: 1,
      choices: [
        { key: 'A', text: 'poměr slučovací' },
        { key: 'B', text: 'poměr stupňovací' },
        { key: 'C', text: 'poměr odporovací' },
        { key: 'D', text: 'poměr vylučovací' },
        { key: 'E', text: 'poměr důsledkový' },
      ],
      items: [
        {
          id: '28.1',
          subNumber: '28.1',
          prompt: 'Dlouho se připravoval na soutěž, ale na postup do finále to nestačilo.',
          correctChoiceKey: 'C',
        },
        {
          id: '28.2',
          subNumber: '28.2',
          prompt: 'Buď se okamžitě omluvíš, nebo spolu nebudeme na projektu pracovat.',
          correctChoiceKey: 'D',
        },
        {
          id: '28.3',
          subNumber: '28.3',
          prompt: 'Zaspal na ranní autobus, a proto dorazil do školy až na druhou hodinu.',
          correctChoiceKey: 'E',
        },
      ],
      solutionSteps: [
        '28.1 → C (odporovací): spojka „ale“ vyjadřuje rozpor mezi přípravou a výsledkem.',
        '28.2 → D (vylučovací): dvojice spojek „buď – nebo“ vyjadřuje dvě vzájemně se vylučující možnosti.',
        '28.3 → E (důsledkový): spojka „a proto“ uvádí následek děje první věty.',
      ],
    },

    // --- ÚLOHA 29 (SLOVNÍ ZÁSOBA – ANO / NE) ---
    {
      id: 'cj26-q29',
      number: 29,
      displayNumber: '29',
      type: 'true_false_group',
      prompt: 'Rozhodněte o každém z následujících jazykových tvrzení, zda je pravdivé (ANO), či nikoli (NE).',
      maxPoints: 2,
      topic: 'Slovní zásoba a význam slov',
      scoringRules: {
        pointsByCorrectCount: { 4: 2, 3: 1, 2: 0, 1: 0, 0: 0 },
      },
      statements: [
        {
          id: '29.1',
          subNumber: '29.1',
          text: 'Slova „kolej“ (železniční) a „kolej“ (vysokoškolská ubytovna) jsou homonyma (slova souzvučná).',
          correct: true,
        },
        {
          id: '29.2',
          subNumber: '29.2',
          text: 'Slovo „chlapec“ je slovem nadřazeným ke slovu „člověk“.',
          correct: false,
        },
        {
          id: '29.3',
          subNumber: '29.3',
          text: 'Slovo „barák“ patří mezi spisovná neutrální pojmenování.',
          correct: false,
        },
        {
          id: '29.4',
          subNumber: '29.4',
          text: 'Dvojice „velký – obrovský“ představuje slova souznačná (synonyma) s odlišnou mírou vlastnosti.',
          correct: true,
        },
      ],
      solutionSteps: [
        '29.1 ANO – jde o náhodnou zvukovou shodu dvou etymologicky odlišných slov (homonyma).',
        '29.2 NE – naopak, „člověk“ je slovo nadřazené (hyperonymum), „chlapec“ je podřazené (hyponymum).',
        '29.3 NE – „barák“ je hovorové / nespisovně zabarvené slovo (neutrální spisovný výraz je „dům“).',
        '29.4 ANO – obě slova vyjadřují velikost, „obrovský“ má vyšší intenzitu (gradovaná synonyma).',
      ],
    },

    // --- ÚLOHA 30 (LOGICKÉ POROZUMĚNÍ KRÁTKÉMU OZNÁMENÍ) ---
    {
      id: 'cj26-q30',
      number: 30,
      displayNumber: '30',
      type: 'single_choice',
      prompt:
        'Přečtěte si následující oznámení knihovny: <em>„V sobotu 14. března zůstane hlavní půjčovna uzavřena z důvodu revize fondu. Čtenáři mohou vracet knihy bez poplatku prostřednictvím venkovního biblioboxu, výpůjčky se splatností na tento den se automaticky prodlužují do pondělí 16. března.“</em><br/>Který postup je v souladu s tímto oznámením?',
      maxPoints: 1,
      topic: 'Porozumění praktickému sdělení',
      options: [
        { key: 'A', text: 'Čtenář si může v sobotu 14. března v hlavní půjčovně vyzvednout rezervovanou knihu.' },
        { key: 'B', text: 'Čtenář, který má knihu vrátit v sobotu 14. března, ji může bez pokuty odevzdat v pondělí 16. března.' },
        { key: 'C', text: 'Použití venkovního biblioboxu během sobotní revize je zpoplatněno.' },
        { key: 'D', text: 'Všechny knihy vypůjčené v březnu je nutné vrátit nejpozději v pondělí 16. března.' },
      ],
      correctKey: 'B',
      solutionSteps: [
        'Hlavní půjčovna je v sobotu zavřená (vylučuje A), bibliobox je bez poplatku (vylučuje C) a prodloužení se týká pouze výpůjček se splatností v sobotu 14. března (vylučuje D).',
        'Možnost B přesně odpovídá informaci o automatickém prodloužení do pondělí 16. března.',
      ],
    },
  ],
};
