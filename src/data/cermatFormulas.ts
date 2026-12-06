import type { CermatFormulaSection } from '../types/cermat';

/**
 * Official-style CERMAT Mathematics (9th grade JPZ) formula reference sheet.
 * All formulas are formatted for direct KaTeX rendering via MathRenderer.
 */
export const CERMAT_MATH_FORMULAS: CermatFormulaSection[] = [
  {
    id: 'powers-11-20',
    title: 'Druhé mocniny přirozených čísel 11–20',
    subtitle: 'Užitečné při počítání s Pythagorovou větou, odmocninami a kvadratickými výrazy',
    items: [
      { label: '11 na druhou', formula: '$11^2 = 121$' },
      { label: '12 na druhou', formula: '$12^2 = 144$' },
      { label: '13 na druhou', formula: '$13^2 = 169$' },
      { label: '14 na druhou', formula: '$14^2 = 196$' },
      { label: '15 na druhou', formula: '$15^2 = 225$' },
      { label: '16 na druhou', formula: '$16^2 = 256$' },
      { label: '17 na druhou', formula: '$17^2 = 289$' },
      { label: '18 na druhou', formula: '$18^2 = 324$' },
      { label: '19 na druhou', formula: '$19^2 = 361$' },
      { label: '20 na druhou', formula: '$20^2 = 400$' },
    ],
  },
  {
    id: 'algebra-factoring',
    title: 'Rozklad na součin a algebraické vzorce',
    subtitle: 'Základní vzorce pro úpravu výrazů a zkracování lomených výrazů',
    items: [
      {
        label: 'Druhá mocnina součtu',
        formula: '$(a + b)^2 = a^2 + 2ab + b^2$',
      },
      {
        label: 'Druhá mocnina rozdílu',
        formula: '$(a - b)^2 = a^2 - 2ab + b^2$',
      },
      {
        label: 'Rozdíl druhých mocnin',
        formula: '$a^2 - b^2 = (a - b)(a + b)$',
        note: 'Klíčový vzorec pro rozklad na součin',
      },
      {
        label: 'Vytýkání před závorku',
        formula: '$ab + ac = a(b + c)$',
        note: 'Při vytýkání záporného čísla se mění znaménka v závorce',
      },
      {
        label: 'Vytýkání záporného výrazu',
        formula: '$-a - b = -(a + b)$',
      },
    ],
  },
  {
    id: 'pi-approximations',
    title: 'Přibližné hodnoty čísla $\\pi$',
    subtitle: 'Použij podle zadání úlohy (pokud není určeno jinak, uveď přesný tvar s $\\pi$ nebo $3{,}14$)',
    items: [
      {
        label: 'Desetinné přiblížení',
        formula: '$\\pi \\approx 3{,}14$',
      },
      {
        label: 'Zlomkové přiblížení',
        formula: '$\\pi \\approx \\frac{22}{7}$',
        note: 'Výhodné, když je poloměr nebo průměr násobkem 7',
      },
    ],
  },
  {
    id: 'circle',
    title: 'Kruh a kružnice',
    subtitle: '$r$ je poloměr, $d = 2r$ je průměr',
    items: [
      {
        label: 'Obvod kružnice',
        formula: '$o = 2\\pi r = \\pi d$',
      },
      {
        label: 'Obsah kruhu',
        formula: '$S = \\pi r^2 = \\frac{\\pi d^2}{4}$',
      },
      {
        label: 'Délka kruhového oblouku',
        formula: '$l = \\frac{\\alpha}{360^\\circ} \\cdot 2\\pi r$',
        note: '$\\alpha$ je velikost středového úhlu ve stupních',
      },
      {
        label: 'Obsah kruhové výseče',
        formula: '$S_v = \\frac{\\alpha}{360^\\circ} \\cdot \\pi r^2$',
      },
    ],
  },
  {
    id: 'plane-geometry',
    title: 'Rovinné útvary a Pythagorova věta',
    subtitle: 'Obsahy mnohoúhelníků a vztahy v pravoúhlém trojúhelníku',
    items: [
      {
        label: 'Obsah trojúhelníku',
        formula: '$S = \\frac{a \\cdot v_a}{2}$',
        note: 'Pro pravoúhlý trojúhelník s odvěsnami $a, b$ platí $S = \\frac{a \\cdot b}{2}$',
      },
      {
        label: 'Obsah rovnoběžníku',
        formula: '$S = a \\cdot v_a$',
      },
      {
        label: 'Obsah lichoběžníku',
        formula: '$S = \\frac{(a + c) \\cdot v}{2}$',
        note: '$a, c$ jsou rovnoběžné základny, $v$ je výška',
      },
      {
        label: 'Obsah kosočtverce / deltoidu (z úhlopříček)',
        formula: '$S = \\frac{e \\cdot f}{2}$',
        note: '$e, f$ jsou navzájem kolmé úhlopříčky',
      },
      {
        label: 'Obsah čtverce a obdélníku',
        formula: '$S_{\\square} = a^2, \\quad S_{\\text{obd.}} = a \\cdot b$',
      },
      {
        label: 'Pythagorova věta',
        formula: '$c^2 = a^2 + b^2$',
        note: '$c$ je přepona, $a, b$ jsou odvěsny pravoúhlého trojúhelníku',
      },
    ],
  },
  {
    id: 'solids',
    title: 'Tělesa – objem a povrch',
    subtitle: '$S_p$ je obsah podstavy, $S_{pl}$ obsah pláště, $v$ výška tělesa',
    items: [
      {
        label: 'Krychle – objem a povrch',
        formula: '$V = a^3, \\quad S = 6a^2$',
      },
      {
        label: 'Kvádr – objem a povrch',
        formula: '$V = abc, \\quad S = 2(ab + bc + ac)$',
      },
      {
        label: 'Kolmý hranol – objem a povrch',
        formula: '$V = S_p \\cdot v, \\quad S = 2S_p + S_{pl}$',
        note: 'Obsah pláště kolmého hranolu: $S_{pl} = o_p \\cdot v$',
      },
      {
        label: 'Rotační válec – objem',
        formula: '$V = \\pi r^2 v$',
      },
      {
        label: 'Rotační válec – povrch',
        formula: '$S = 2\\pi r^2 + 2\\pi r v = 2\\pi r(r + v)$',
      },
    ],
  },
];
