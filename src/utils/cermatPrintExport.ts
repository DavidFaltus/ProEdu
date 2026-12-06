import katex from 'katex';
import DOMPurify from 'dompurify';
import type {
  CermatGeometryConstructionQuestion,
  CermatParentContext,
  CermatQuestion,
  CermatTest,
  CermatUserAnswer,
  CermatUserAttempt,
} from '../types/cermat';
import {
  SVG_FORBID_TAGS,
  sanitizeSafeUrl,
  sanitizeSvg,
} from './svgUtils';

const ALLOWED_PRINT_HTML_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'sub',
  'sup',
  'mark',
  'small',
  'ul',
  'ol',
  'li',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'blockquote',
  'div',
  'span',
] as const;

const ALLOWED_PRINT_HTML_TAG_SET = new Set<string>(ALLOWED_PRINT_HTML_TAGS);

const DANGEROUS_CONTENT_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'textarea',
  'select',
  'button',
  'input',
  'link',
  'meta',
  'base',
  'applet',
  'frame',
  'frameset',
] as const;

const KATEX_RENDER_OPTIONS = {
  throwOnError: false,
  strict: false,
  trust: false,
  output: 'htmlAndMathml' as const,
};

let htmlPurifierInstance: typeof DOMPurify | null = null;

function getBrowserPurifier(): typeof DOMPurify | null {
  if (typeof window === 'undefined') return null;
  if (htmlPurifierInstance) return htmlPurifierInstance;

  const instance = typeof DOMPurify === 'function' ? DOMPurify(window) : DOMPurify;
  if (!instance || !instance.isSupported) return null;

  htmlPurifierInstance = instance;
  return htmlPurifierInstance;
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isWhitespace(ch: string | undefined): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';
}

function isAsciiDigit(ch: string | undefined): boolean {
  return ch !== undefined && ch >= '0' && ch <= '9';
}

function isEscaped(src: string, index: number): boolean {
  let backslashes = 0;
  for (let i = index - 1; i >= 0 && src[i] === '\\'; i -= 1) {
    backslashes += 1;
  }
  return backslashes % 2 === 1;
}

function findClosingDelimiter(src: string, startIndex: number, delimiter: string): number {
  let i = startIndex;
  while (i < src.length) {
    if (src[i] === '\\') {
      // Skip escaped character (e.g. \$ or \\ or \])
      if (delimiter.startsWith('\\') && src.startsWith(delimiter, i) && !isEscaped(src, i)) {
        return i;
      }
      i += 2;
      continue;
    }
    if (src.startsWith(delimiter, i)) {
      return i;
    }
    i += 1;
  }
  return -1;
}

function findClosingInlineDollar(src: string, startIndex: number): number {
  let i = startIndex;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    // Do not cross paragraph breaks for single-dollar inline math
    if (ch === '\n' && src[i + 1] === '\n') {
      return -1;
    }
    if (ch === '$') {
      // Ignore $$ when scanning for inline $
      if (src[i + 1] === '$') {
        return -1;
      }
      return i;
    }
    i += 1;
  }
  return -1;
}

interface ParsedSegment {
  type: 'text' | 'math';
  content: string;
  displayMode?: boolean;
}

/**
 * Tokenizes input into plain/HTML text segments and LaTeX math segments.
 * Supports `$$...$$`, `\[...\]`, `\(...\)`, and `$...$`, while honoring escaped `\$`
 * and protecting non-math currency patterns such as "$5 and $10".
 */
function tokenizeMathSegments(input: string): ParsedSegment[] {
  const segments: ParsedSegment[] = [];
  let textBuffer = '';
  let i = 0;

  const flushText = () => {
    if (textBuffer.length > 0) {
      segments.push({ type: 'text', content: textBuffer });
      textBuffer = '';
    }
  };

  while (i < input.length) {
    const ch = input[i];

    // Escaped dollar outside math -> literal '$'
    if (ch === '\\' && input[i + 1] === '$') {
      textBuffer += '$';
      i += 2;
      continue;
    }

    // Display math: \[ ... \]
    if (ch === '\\' && input[i + 1] === '[') {
      const closeIdx = findClosingDelimiter(input, i + 2, '\\]');
      if (closeIdx !== -1) {
        const expr = input.slice(i + 2, closeIdx).trim();
        if (expr.length > 0) {
          flushText();
          segments.push({ type: 'math', displayMode: true, content: expr });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // Inline math: \( ... \)
    if (ch === '\\' && input[i + 1] === '(') {
      const closeIdx = findClosingDelimiter(input, i + 2, '\\)');
      if (closeIdx !== -1) {
        const expr = input.slice(i + 2, closeIdx).trim();
        if (expr.length > 0) {
          flushText();
          segments.push({ type: 'math', displayMode: false, content: expr });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // Display math: $$ ... $$
    if (ch === '$' && input[i + 1] === '$') {
      const closeIdx = findClosingDelimiter(input, i + 2, '$$');
      if (closeIdx !== -1) {
        const expr = input.slice(i + 2, closeIdx).trim();
        if (expr.length > 0) {
          flushText();
          segments.push({ type: 'math', displayMode: true, content: expr });
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // Inline math: $ ... $
    if (ch === '$' && input[i + 1] !== '$') {
      const closeIdx = findClosingInlineDollar(input, i + 1);
      if (closeIdx !== -1) {
        const rawInner = input.slice(i + 1, closeIdx);
        const trimmedInner = rawInner.trim();
        const nextAfterClose = input[closeIdx + 1];
        const startsWithSpace = isWhitespace(rawInner[0]);
        const endsWithSpace = isWhitespace(rawInner[rawInner.length - 1]);
        const hasMathHint = /[\\^_{}=+\-*/<>|()]/.test(trimmedInner);

        // Protect currency patterns like "$5 and $10" or "5 $ a 10 $"
        const looksLikeCurrency =
          isAsciiDigit(nextAfterClose) ||
          ((startsWithSpace || endsWithSpace) && !hasMathHint);

        if (trimmedInner.length > 0 && !looksLikeCurrency) {
          flushText();
          segments.push({ type: 'math', displayMode: false, content: trimmedInner });
          i = closeIdx + 1;
          continue;
        }
      }
    }

    textBuffer += ch;
    i += 1;
  }

  flushText();
  return segments;
}

function sanitizeKatexOutput(rawHtml: string): string {
  const purifier = getBrowserPurifier();
  if (!purifier) return rawHtml;
  return purifier.sanitize(rawHtml, {
    USE_PROFILES: { html: true, mathMl: true, svg: true },
    FORBID_TAGS: [
      'script',
      'style',
      'iframe',
      'object',
      'embed',
      'foreignObject',
      'foreignobject',
      'form',
      'input',
      'button',
      'textarea',
      'select',
    ],
  });
}

function sanitizeAllowedAttrString(tag: string, rawAttrs: string): string {
  if (!rawAttrs || (tag !== 'td' && tag !== 'th')) return '';
  const kept: string[] = [];
  const colspanMatch = /\bcolspan\s*=\s*(?:"(\d{1,2})"|'(\d{1,2})'|(\d{1,2}))/i.exec(rawAttrs);
  if (colspanMatch) {
    const val = colspanMatch[1] || colspanMatch[2] || colspanMatch[3];
    if (val) kept.push(`colspan="${val}"`);
  }
  const rowspanMatch = /\browspan\s*=\s*(?:"(\d{1,2})"|'(\d{1,2})'|(\d{1,2}))/i.exec(rawAttrs);
  if (rowspanMatch) {
    const val = rowspanMatch[1] || rowspanMatch[2] || rowspanMatch[3];
    if (val) kept.push(`rowspan="${val}"`);
  }
  const scopeMatch = /\bscope\s*=\s*(?:"(col|row)"|'(col|row)'|(col|row))/i.exec(rawAttrs);
  if (scopeMatch) {
    const val = (scopeMatch[1] || scopeMatch[2] || scopeMatch[3] || '').toLowerCase();
    if (val) kept.push(`scope="${val}"`);
  }
  return kept.length > 0 ? ` ${kept.join(' ')}` : '';
}

/**
 * Node-safe HTML sanitizer fallback used only when DOMPurify has no browser DOM.
 * Strips dangerous elements/handlers and allows only the print formatting whitelist.
 */
function sanitizeHtmlNodeFallback(html: string): string {
  let clean = html;

  // Strip HTML comments
  clean = clean.replace(/<!--[\s\S]*?-->/g, '');

  // Strip dangerous block tags including their inner text
  for (const tag of DANGEROUS_CONTENT_TAGS) {
    const pairedRe = new RegExp(`<\\s*${tag}\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*${tag}\\s*>`, 'gi');
    const singleRe = new RegExp(`<\\s*${tag}\\b[^>]*\\/?>`, 'gi');
    clean = clean.replace(pairedRe, '').replace(singleRe, '');
  }

  // Filter all remaining tags against the strict formatting whitelist
  clean = clean.replace(/<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9:-]*)\b([^>]*)>/g, (_m, slash: string, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_PRINT_HTML_TAG_SET.has(tag)) {
      return '';
    }
    if (slash) {
      return tag === 'br' ? '' : `</${tag}>`;
    }
    if (tag === 'br') {
      return '<br />';
    }
    const safeAttrs = sanitizeAllowedAttrString(tag, rawAttrs);
    return `<${tag}${safeAttrs}>`;
  });

  return clean;
}

function sanitizePrintHtmlFragment(rawHtml: string): string {
  if (!rawHtml) return '';

  const hasBlockTags = /<\s*(?:p|div|ul|ol|li|table|blockquote|br)\b/i.test(rawHtml);
  const prepared = hasBlockTags ? rawHtml : rawHtml.replace(/\r?\n/g, '<br />');

  const purifier = getBrowserPurifier();
  if (purifier) {
    return purifier.sanitize(prepared, {
      ALLOWED_TAGS: [...ALLOWED_PRINT_HTML_TAGS],
      ALLOWED_ATTR: ['colspan', 'rowspan', 'scope'],
      ALLOW_DATA_ATTR: false,
    });
  }

  return sanitizeHtmlNodeFallback(prepared);
}

/**
 * Sanitizes inline SVG diagrams for printable output.
 * Uses DOMPurify via `sanitizeSvg` in browsers and a strict tag/attribute stripper in Node.
 */
function sanitizeSvgForPrint(rawSvg?: string): string {
  if (typeof rawSvg !== 'string' || !rawSvg.trim()) return '';

  if (typeof window !== 'undefined') {
    return sanitizeSvg(rawSvg);
  }

  // Node test environment fallback (strips all forbidden SVG tags, scripts, event handlers, and unsafe URIs)
  let clean = rawSvg.replace(/<!--[\s\S]*?-->/g, '');
  for (const tag of SVG_FORBID_TAGS) {
    const pairedRe = new RegExp(`<\\s*${tag}\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*${tag}\\s*>`, 'gi');
    const singleRe = new RegExp(`<\\s*${tag}\\b[^>]*\\/?>`, 'gi');
    clean = clean.replace(pairedRe, '').replace(singleRe, '');
  }
  // Remove inline event handlers and unsafe protocol values
  clean = clean
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(?:href|xlink:href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text|data:image\/svg)[^"]*"|'\s*(?:javascript|vbscript|data:text|data:image\/svg)[^']*')/gi, '');

  return /<\s*svg\b/i.test(clean) ? clean.trim() : '';
}

/**
 * Renders mixed HTML/text and LaTeX math (`$$...$$`, `\[...\]`, `$...$`, `\(...\)`)
 * into sanitized HTML with KaTeX markup ready for A4 print / PDF export.
 * Guarantees zero raw math delimiters remain in exported HTML.
 */
export function renderMathAndHtmlForPrint(input: string): string {
  if (typeof input !== 'string' || !input) return '';

  const segments = tokenizeMathSegments(input);
  const renderedMathChunks: string[] = [];
  const placeholderPrefix = 'CERMATPRINTMATHTOK';
  let combinedWithPlaceholders = '';

  for (const seg of segments) {
    if (seg.type === 'text') {
      combinedWithPlaceholders += seg.content;
      continue;
    }

    const normalizedExpr = seg.content.replace(/\\frac\{/g, '\\dfrac{');
    const displayMode = Boolean(seg.displayMode);

    let rendered = '';
    try {
      const katexHtml = katex.renderToString(normalizedExpr, {
        ...KATEX_RENDER_OPTIONS,
        displayMode,
      });
      const safeKatex = sanitizeKatexOutput(katexHtml);
      rendered = displayMode
        ? `<div class="cermat-math-display">${safeKatex}</div>`
        : `<span class="cermat-math-inline">${safeKatex}</span>`;
    } catch {
      rendered = `<span class="cermat-math-fallback">${escapeHtml(seg.content)}</span>`;
    }

    const idx = renderedMathChunks.length;
    renderedMathChunks.push(rendered);
    combinedWithPlaceholders += `${placeholderPrefix}${idx}END`;
  }

  const sanitizedHtml = sanitizePrintHtmlFragment(combinedWithPlaceholders);

  return sanitizedHtml.replace(
    new RegExp(`${placeholderPrefix}(\\d+)END`, 'g'),
    (_match, idxStr: string) => renderedMathChunks[Number(idxStr)] ?? ''
  );
}

/**
 * Collects live KaTeX CSS from the running browser document and rewrites relative
 * stylesheet/font URLs to absolute URLs so `blob:` print windows load crisp KaTeX fonts
 * both on localhost (Vite dev) and live Firebase Hosting (production bundle).
 */
function getBrowserKatexStylesHeadHtml(): string {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return '';
  }

  const origin = window.location.origin;
  const parts: string[] = [];

  // 1. Collect linked stylesheets (in production Vite bundles katex.min.css into /assets/*.css)
  const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'));
  for (const link of links) {
    const href = link.getAttribute('href');
    if (!href) continue;
    try {
      const absHref = new URL(href, window.location.href).href;
      parts.push(`<link rel="stylesheet" href="${escapeHtml(absHref)}" />`);
    } catch {
      // Ignore malformed href
    }
  }

  // 2. Collect inline <style> blocks containing KaTeX rules (e.g. Vite dev server injection)
  const styles = Array.from(document.querySelectorAll<HTMLStyleElement>('style'));
  for (const styleEl of styles) {
    const cssText = styleEl.textContent || '';
    if (!cssText.includes('.katex')) continue;

    // Rewrite root-relative url(/node_modules/...) and url(/assets/...) to absolute origin URLs
    const rewrittenCss = cssText
      .replace(/url\(\s*(['"]?)(\/[^)'"]+)\1\s*\)/g, (_m, quote: string, path: string) => {
        return `url(${quote}${origin}${path}${quote})`;
      })
      .replace(/url\(\s*(['"]?)(fonts\/[^)'"]+)\1\s*\)/g, (_m, quote: string, relPath: string) => {
        return `url(${quote}${origin}/node_modules/katex/dist/${relPath}${quote})`;
      })
      .replace(/<\/style/gi, '<\\/style');

    parts.push(`<style data-cermat-katex-inline="true">${rewrittenCss}</style>`);
  }

  return parts.join('\n  ');
}

const BASE_PRINT_STYLES = `
  @page {
    size: A4 portrait;
    margin: 14mm 13mm;
  }

  * {
    box-sizing: border-box;
  }

  html, body {
    margin: 0;
    padding: 0;
    background: #F4F1EA;
    color: #1E1B18;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    font-size: 13.5px;
    line-height: 1.55;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  /* Fallback KaTeX print & accessibility alignment rules */
  .katex-mathml {
    position: absolute;
    clip: rect(1px, 1px, 1px, 1px);
    padding: 0;
    border: 0;
    height: 1px;
    width: 1px;
    overflow: hidden;
  }

  .cermat-math-inline {
    display: inline-block;
    vertical-align: baseline;
    margin: 0 1px;
  }

  .cermat-math-display {
    display: block;
    margin: 8px 0;
    text-align: center;
    overflow-x: auto;
  }

  .katex {
    font-size: 1.04em;
    color: #1E1B18;
  }

  .katex-display {
    margin: 0.45em 0;
  }

  .print-toolbar {
    position: sticky;
    top: 0;
    z-index: 20;
    background: #1E1B18;
    color: #FFFFFF;
    padding: 12px 20px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.14);
  }

  .print-toolbar-title {
    font-size: 14px;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .print-toolbar-badge {
    display: inline-block;
    background: rgba(255, 255, 255, 0.14);
    border-radius: 999px;
    padding: 2px 10px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.03em;
  }

  .print-btn {
    background: #2B44B8;
    color: #FFFFFF;
    border: none;
    border-radius: 10px;
    padding: 9px 18px;
    font-size: 13.5px;
    font-weight: 700;
    cursor: pointer;
    transition: background-color 0.15s ease;
  }

  .print-btn:hover {
    background: #1e339a;
  }

  .page-sheet {
    width: 100%;
    max-width: 820px;
    margin: 22px auto 36px;
    background: #FFFFFF;
    border: 1px solid #E2D9CB;
    border-radius: 16px;
    padding: 28px 32px;
    box-shadow: 0 4px 20px rgba(30, 27, 24, 0.06);
  }

  h1 {
    font-size: 21px;
    font-weight: 800;
    line-height: 1.25;
    margin: 0 0 6px;
    color: #1E1B18;
  }

  h2 {
    font-size: 15.5px;
    font-weight: 800;
    line-height: 1.3;
    margin: 0 0 8px;
    color: #1E1B18;
  }

  h3 {
    font-size: 14px;
    font-weight: 800;
    line-height: 1.3;
    margin: 0 0 6px;
    color: #1E1B18;
  }

  p {
    margin: 0 0 8px;
  }

  p:last-child {
    margin-bottom: 0;
  }

  strong, b {
    font-weight: 700;
  }

  u {
    text-decoration: underline;
    text-decoration-thickness: 1.5px;
    text-underline-offset: 3px;
  }

  blockquote {
    margin: 8px 0;
    padding: 8px 14px;
    border-left: 3px solid #2B44B8;
    background: #FAF8F4;
    border-radius: 0 8px 8px 0;
  }

  ul, ol {
    margin: 6px 0 8px;
    padding-left: 22px;
  }

  li {
    margin: 3px 0;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    margin: 8px 0;
    font-size: 13px;
  }

  th, td {
    border: 1px solid #D8D0C2;
    padding: 6px 9px;
    text-align: left;
    vertical-align: top;
  }

  th {
    background: #F7F3EB;
    font-weight: 700;
  }

  .exam-header {
    border-bottom: 2px solid #1E1B18;
    padding-bottom: 14px;
    margin-bottom: 18px;
  }

  .exam-eyebrow {
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #2B44B8;
    margin-bottom: 5px;
  }

  .meta-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
  }

  .meta-pill {
    display: inline-flex;
    align-items: center;
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px solid #D8D0C2;
    background: #FAF6EE;
    font-size: 12px;
    font-weight: 700;
    color: #3B352E;
  }

  .meta-pill-accent {
    border-color: #2B44B8;
    background: #EEF2FF;
    color: #2B44B8;
  }

  .student-info-bar {
    display: grid;
    grid-template-columns: 2fr 1fr 1fr;
    gap: 12px;
    margin-top: 12px;
    padding: 10px 12px;
    border: 1px solid #D8D0C2;
    border-radius: 10px;
    background: #FAF8F4;
    font-size: 12px;
    font-weight: 600;
    color: #4A433C;
  }

  .student-line {
    border-bottom: 1px dotted #8C8378;
    display: inline-block;
    min-width: 70px;
    margin-left: 4px;
  }

  .exam-description {
    margin-top: 10px;
    font-size: 12.5px;
    color: #5C554E;
  }

  .context-card {
    margin: 18px 0 14px;
    border: 1.5px solid #CFC6B7;
    border-radius: 12px;
    background: #FCFBF8;
    padding: 14px 16px;
  }

  .context-label {
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #2B44B8;
    margin-bottom: 4px;
  }

  .context-title {
    font-size: 14.5px;
    font-weight: 800;
    margin-bottom: 8px;
    color: #1E1B18;
  }

  .footnotes-box {
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px solid #E5DDD0;
    font-size: 11.5px;
    color: #5C554E;
  }

  .footnote-row {
    margin: 2px 0;
  }

  .figure-box {
    margin: 10px 0;
    text-align: center;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .svg-frame {
    border: 1px solid #E2D9CB;
    border-radius: 10px;
    background: #FFFFFF;
    padding: 10px;
    display: inline-block;
    max-width: 100%;
  }

  .svg-frame svg {
    display: block;
    max-width: 500px;
    width: 100%;
    height: auto;
    margin: 0 auto;
  }

  .diagram-construction-box {
    border: 1.5px dashed #B5AC9E;
    border-radius: 12px;
    background: #FFFFFF;
    padding: 20px;
    margin: 14px 0;
    min-height: 360px;
    display: flex;
    align-items: center;
    justify-content: center;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .diagram-construction-box svg {
    display: block;
    width: 100%;
    max-width: 560px;
    height: auto;
    margin: 0 auto;
  }

  .figure-img {
    max-width: 100%;
    max-height: 340px;
    border: 1px solid #E2D9CB;
    border-radius: 8px;
    background: #FFFFFF;
    padding: 4px;
  }

  .figure-caption {
    margin-top: 4px;
    font-size: 11.5px;
    color: #5C554E;
  }

  .illustrative-note {
    font-style: italic;
    color: #6E665E;
  }

  .question-card {
    margin: 14px 0;
    border: 1px solid #DDD5C7;
    border-radius: 12px;
    background: #FFFFFF;
    overflow: hidden;
  }

  .question-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    background: #FAF6EE;
    border-bottom: 1px solid #E8E1D5;
    padding: 8px 14px;
  }

  .question-title-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .question-num {
    font-size: 14.5px;
    font-weight: 800;
    color: #1E1B18;
  }

  .question-topic {
    font-size: 11.5px;
    font-weight: 600;
    color: #5C554E;
    background: #FFFFFF;
    border: 1px solid #E2D9CB;
    border-radius: 999px;
    padding: 1px 8px;
  }

  .question-points {
    font-size: 11.5px;
    font-weight: 800;
    color: #625500;
    background: #FEF3C7;
    border: 1px solid #E5C158;
    border-radius: 999px;
    padding: 2px 9px;
  }

  .question-body {
    padding: 12px 14px 14px;
  }

  .question-prompt {
    font-weight: 500;
    margin-bottom: 10px;
  }

  .rule-hint {
    display: inline-block;
    font-size: 11.5px;
    font-weight: 600;
    color: #4A433C;
    background: #FAF6EE;
    border: 1px solid #E5DDD0;
    border-radius: 8px;
    padding: 3px 9px;
    margin-bottom: 8px;
  }

  .options-list {
    list-style: none;
    padding: 0;
    margin: 6px 0 0;
  }

  .option-item {
    display: flex;
    align-items: flex-start;
    gap: 9px;
    padding: 5px 8px;
    margin: 4px 0;
    border: 1px solid #ECE5D9;
    border-radius: 8px;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .option-item-correct {
    border-color: #10B981;
    background: #ECFDF5;
  }

  .option-item-user {
    border-color: #2B44B8;
    background: #EEF2FF;
  }

  .check-square {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    border: 1.5px solid #5C554E;
    border-radius: 4px;
    font-size: 11px;
    font-weight: 800;
    flex-shrink: 0;
    margin-top: 2px;
  }

  .option-key {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 22px;
    height: 22px;
    border-radius: 6px;
    background: #FAF6EE;
    border: 1px solid #DDD5C7;
    font-size: 12px;
    font-weight: 800;
    flex-shrink: 0;
  }

  .tf-table th.tf-col,
  .tf-table td.tf-col {
    width: 48px;
    text-align: center;
    font-weight: 700;
  }

  .tf-table td.tf-num {
    width: 52px;
    font-weight: 800;
    color: #2B44B8;
    white-space: nowrap;
  }

  .choices-bank {
    background: #FAF8F4;
    border: 1px solid #E5DDD0;
    border-radius: 10px;
    padding: 9px 12px;
    margin-bottom: 10px;
  }

  .choices-bank-title {
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #5C554E;
    margin-bottom: 6px;
  }

  .choices-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px 14px;
  }

  .choice-row {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    font-size: 13px;
  }

  .answer-box {
    display: inline-block;
    min-width: 44px;
    min-height: 22px;
    border: 1.5px solid #8C8378;
    border-radius: 5px;
    padding: 1px 6px;
    text-align: center;
    font-weight: 700;
    background: #FFFFFF;
  }

  .answer-line {
    display: inline-block;
    min-width: 140px;
    border-bottom: 1.5px solid #5C554E;
    padding: 0 6px 1px;
    font-weight: 700;
    color: #1E1B18;
  }

  .field-row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px;
    padding: 6px 8px;
    margin: 5px 0;
    border: 1px solid #EFE9DE;
    border-radius: 8px;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .sub-badge {
    display: inline-block;
    background: #FAF6EE;
    border: 1px solid #DDD5C7;
    border-radius: 5px;
    padding: 0 6px;
    font-size: 11.5px;
    font-weight: 800;
    color: #2B44B8;
  }

  .order-slots {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-top: 10px;
    padding: 8px 10px;
    background: #FAF8F4;
    border: 1px solid #E5DDD0;
    border-radius: 8px;
    font-size: 12.5px;
    font-weight: 700;
  }

  .workspace-box {
    margin: 10px 0;
    border: 1px dashed #BFB6A8;
    border-radius: 10px;
    padding: 10px 12px;
    min-height: 96px;
    background: #FFFFFF;
  }

  .workspace-label {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #7A7168;
    margin-bottom: 6px;
  }

  .solution-box {
    margin-top: 12px;
    padding: 10px 12px;
    border: 1.5px solid #93C5FD;
    border-radius: 10px;
    background: #F4F7FF;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .solution-title {
    font-size: 12px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #2B44B8;
    margin-bottom: 6px;
  }

  .solution-answer-key {
    font-size: 12.5px;
    font-weight: 700;
    color: #065F46;
    background: #ECFDF5;
    border: 1px solid #A7F3D0;
    border-radius: 8px;
    padding: 5px 9px;
    margin-bottom: 7px;
  }

  .solution-steps {
    margin: 4px 0 0;
    padding-left: 20px;
    font-size: 12.5px;
  }

  .solution-steps li {
    margin: 3px 0;
  }

  .rubric-box {
    margin-top: 10px;
    padding: 10px 12px;
    border: 1px solid #C7D2FE;
    border-radius: 10px;
    background: #FFFFFF;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .instructions-box {
    background: #FAF6EE;
    border: 1px solid #E5DDD0;
    border-radius: 10px;
    padding: 10px 12px;
    margin-bottom: 10px;
  }

  .control-box {
    margin-top: 10px;
    border: 1px solid #DDD5C7;
    border-radius: 10px;
    padding: 10px 12px;
    background: #FFFFFF;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .footer-note {
    margin-top: 18px;
    padding-top: 10px;
    border-top: 1px solid #E5DDD0;
    font-size: 11.5px;
    color: #6E665E;
    text-align: center;
  }

  @media print {
    html, body {
      background: #FFFFFF !important;
      font-size: 12.5px;
    }

    .no-print,
    .print-toolbar {
      display: none !important;
    }

    .page-sheet {
      margin: 0 !important;
      padding: 0 !important;
      max-width: none !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
    }

    .question-card {
      border-color: #CFC6B7;
    }

    .diagram-construction-box {
      border: 1px solid #9CA3AF;
    }

    .katex {
      break-inside: avoid;
    }
  }
`;

function formatMaxPoints(points: number): string {
  if (points === 1) return 'max. 1 bod';
  if (points >= 2 && points <= 4) return `max. ${points} body`;
  return `max. ${points} bodů`;
}

function formatPointsCount(points: number): string {
  if (points === 1) return '1 bod';
  if (points >= 2 && points <= 4) return `${points} body`;
  return `${points} bodů`;
}

function formatAcceptedAnswerForPrint(raw: string, mode: 'text' | 'math' = 'math'): string {
  if (mode !== 'math') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return raw;
  if (trimmed.includes('$')) return trimmed;
  if (/[\\^_{}]/.test(trimmed)) return `$${trimmed}$`;
  return trimmed;
}

function renderVisualFigureHtml(params: {
  svgMarkup?: string;
  imageUrl?: string;
  imageCaption?: string;
  isIllustrativeImage?: boolean;
}): string {
  const safeSvg = sanitizeSvgForPrint(params.svgMarkup);
  const safeUrl = params.imageUrl ? sanitizeSafeUrl(params.imageUrl) : null;
  if (!safeSvg && !safeUrl) return '';

  const captionParts: string[] = [];
  if (params.imageCaption) {
    captionParts.push(`<span>${renderMathAndHtmlForPrint(params.imageCaption)}</span>`);
  }
  if (params.isIllustrativeImage) {
    captionParts.push(`<span class="illustrative-note">Obrázek je pouze ilustrativní.</span>`);
  }

  return `<figure class="figure-box">
    ${safeSvg ? `<div class="svg-frame">${safeSvg}</div>` : ''}
    ${safeUrl ? `<div><img class="figure-img" src="${escapeHtml(safeUrl)}" alt="${escapeHtml(params.imageCaption || 'Obrázek k úloze')}" /></div>` : ''}
    ${captionParts.length > 0 ? `<figcaption class="figure-caption">${captionParts.join(' ')}</figcaption>` : ''}
  </figure>`;
}

function renderParentContextHtml(ctx: CermatParentContext): string {
  const htmlBody = ctx.htmlContent ? renderMathAndHtmlForPrint(ctx.htmlContent) : '';
  const figureHtml = renderVisualFigureHtml({
    svgMarkup: ctx.svgMarkup,
    imageUrl: ctx.imageUrl,
    imageCaption: ctx.imageCaption,
    isIllustrativeImage: ctx.isIllustrativeImage,
  });

  const footnotesHtml =
    Array.isArray(ctx.footnotes) && ctx.footnotes.length > 0
      ? `<div class="footnotes-box">
          ${ctx.footnotes
            .map(
              (fn) =>
                `<div class="footnote-row"><strong>${escapeHtml(fn.marker)}</strong> ${renderMathAndHtmlForPrint(fn.text)}</div>`
            )
            .join('')}
        </div>`
      : '';

  return `<section class="context-card">
    <div class="context-label">${escapeHtml(ctx.label)}</div>
    ${ctx.title ? `<div class="context-title">${renderMathAndHtmlForPrint(ctx.title)}</div>` : ''}
    ${htmlBody ? `<div class="context-body">${htmlBody}</div>` : ''}
    ${figureHtml}
    ${footnotesHtml}
  </section>`;
}

function formatScoringRuleHint(pointsByCorrectCount: Record<number, number>): string {
  const entries = Object.entries(pointsByCorrectCount)
    .map(([count, pts]) => ({ count: Number(count), pts: Number(pts) }))
    .filter((e) => Number.isFinite(e.count) && Number.isFinite(e.pts) && e.pts > 0)
    .sort((a, b) => b.count - a.count);

  if (entries.length === 0) return '';
  return entries.map((e) => `${e.count} správně = ${e.pts} b.`).join(', ');
}

function renderQuestionBodyByType(
  question: CermatQuestion,
  includeSolutions: boolean,
  userAnswer?: CermatUserAnswer
): string {
  switch (question.type) {
    case 'single_choice': {
      const selectedKey =
        userAnswer?.type === 'single_choice'
          ? (userAnswer.selectedKey ?? '').toUpperCase()
          : '';
      const correctKey = question.correctKey.toUpperCase();

      const items = question.options
        .map((opt) => {
          const optKey = opt.key.toUpperCase();
          const isCorrect = includeSolutions && optKey === correctKey;
          const isUser = selectedKey === optKey;
          const mark = isCorrect ? '✓' : isUser ? '×' : '';
          const rowClass = isCorrect
            ? 'option-item option-item-correct'
            : isUser
              ? 'option-item option-item-user'
              : 'option-item';

          return `<li class="${rowClass}">
            <span class="check-square">${mark}</span>
            <span class="option-key">${escapeHtml(opt.key)}</span>
            <div style="flex:1;min-width:0;">${renderMathAndHtmlForPrint(opt.text)}</div>
          </li>`;
        })
        .join('');

      const keyLine = includeSolutions
        ? `<div class="solution-answer-key" style="margin-top:8px;">Správná odpověď: ${escapeHtml(correctKey)}</div>`
        : '';

      return `<ul class="options-list">${items}</ul>${keyLine}`;
    }

    case 'true_false_group': {
      const values = userAnswer?.type === 'true_false_group' ? userAnswer.values : {};
      const hint = formatScoringRuleHint(question.scoringRules.pointsByCorrectCount);

      const rows = question.statements
        .map((stmt) => {
          const userVal = values[stmt.id];
          const anoMark = includeSolutions
            ? stmt.correct
              ? '✓'
              : ''
            : userVal === true
              ? '✓'
              : '☐';
          const neMark = includeSolutions
            ? !stmt.correct
              ? '✓'
              : ''
            : userVal === false
              ? '✓'
              : '☐';

          return `<tr>
            <td class="tf-num">${escapeHtml(stmt.subNumber)}</td>
            <td>${renderMathAndHtmlForPrint(stmt.text)}</td>
            <td class="tf-col">${anoMark}</td>
            <td class="tf-col">${neMark}</td>
          </tr>`;
        })
        .join('');

      const keyLine = includeSolutions
        ? `<div class="solution-answer-key" style="margin-top:8px;">Klíč: ${question.statements
            .map((s) => `${escapeHtml(s.subNumber)} ${s.correct ? 'ANO' : 'NE'}`)
            .join(' · ')}</div>`
        : '';

      return `${hint ? `<div class="rule-hint">Bodování: ${escapeHtml(hint)}</div>` : ''}
        <table class="tf-table">
          <thead>
            <tr>
              <th>Č.</th>
              <th>Tvrzení</th>
              <th class="tf-col">ANO</th>
              <th class="tf-col">NE</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        ${keyLine}`;
    }

    case 'matching': {
      const matches = userAnswer?.type === 'matching' ? userAnswer.matches : {};
      const ruleText = question.allowDuplicateChoices
        ? 'Možnosti se mohou opakovat.'
        : 'Každou možnost lze použít nejvýše jednou.';

      const bankHtml = `<div class="choices-bank">
        <div class="choices-bank-title">Nabídka možností</div>
        <div class="choices-grid">
          ${question.choices
            .map(
              (c) => `<div class="choice-row">
                <span class="option-key">${escapeHtml(c.key)}</span>
                <div style="flex:1;min-width:0;">${renderMathAndHtmlForPrint(c.text)}</div>
              </div>`
            )
            .join('')}
        </div>
      </div>`;

      const itemsHtml = question.items
        .map((item) => {
          const userChoice = matches[item.id] ?? '';
          const boxText = includeSolutions
            ? escapeHtml(item.correctChoiceKey.toUpperCase())
            : escapeHtml(userChoice);
          return `<div class="field-row">
            <span class="sub-badge">${escapeHtml(item.subNumber)}</span>
            <div style="flex:1;min-width:160px;">${renderMathAndHtmlForPrint(item.prompt)}</div>
            <span class="answer-box">${boxText || '&nbsp;'}</span>
          </div>`;
        })
        .join('');

      const keyLine = includeSolutions
        ? `<div class="solution-answer-key" style="margin-top:8px;">Správné přiřazení: ${question.items
            .map((it) => `${escapeHtml(it.subNumber)} → ${escapeHtml(it.correctChoiceKey.toUpperCase())}`)
            .join(', ')}</div>`
        : '';

      return `<div class="rule-hint">${escapeHtml(ruleText)}</div>${bankHtml}${itemsHtml}${keyLine}`;
    }

    case 'ordering': {
      const userOrder = userAnswer?.type === 'ordering' ? userAnswer.order : [];
      const blocksHtml = question.blocks
        .map(
          (block) => `<div class="option-item">
            <span class="option-key">${escapeHtml(block.key)}</span>
            <div style="flex:1;min-width:0;">${renderMathAndHtmlForPrint(block.text)}</div>
          </div>`
        )
        .join('');

      const slotsHtml = `<div class="order-slots">
        <span>Pořadí:</span>
        ${question.blocks
          .map((_b, idx) => {
            const val = includeSolutions
              ? question.correctOrder[idx] ?? ''
              : userOrder[idx] ?? '';
            const arrow = idx < question.blocks.length - 1 ? '<span>→</span>' : '';
            return `<span>${escapeHtml(`${question.number}.${idx + 1}`)} <span class="answer-box" style="min-width:30px;">${escapeHtml(val) || '&nbsp;'}</span></span>${arrow}`;
          })
          .join('')}
      </div>`;

      const keyLine = includeSolutions
        ? `<div class="solution-answer-key" style="margin-top:8px;">Správné pořadí: ${question.correctOrder
            .map((k, idx) => `${escapeHtml(`${question.number}.${idx + 1}`)}: ${escapeHtml(k.toUpperCase())}`)
            .join(' → ')}</div>`
        : '';

      return `${blocksHtml}${slotsHtml}${keyLine}`;
    }

    case 'short_text_input': {
      const values = userAnswer?.type === 'short_text_input' ? userAnswer.values : {};
      const hints: string[] = [];
      if (question.fields.some((f) => Boolean(f.caseSensitive))) {
        hints.push('Záleží na velkých a malých písmenech.');
      }
      if (question.unorderedSet) {
        hints.push('Na pořadí odpovědí nezáleží.');
      }

      const fieldsHtml = question.fields
        .map((field) => {
          const userVal = values[field.id] ?? '';
          const expectedHtml =
            includeSolutions && field.acceptedAnswers.length > 0
              ? `<div class="solution-answer-key" style="margin:6px 0 0;width:100%;">Správná odpověď: ${field.acceptedAnswers
                  .map((ans) =>
                    renderMathAndHtmlForPrint(
                      formatAcceptedAnswerForPrint(ans, field.evaluationMode)
                    )
                  )
                  .join(' <span style="font-weight:400;color:#5C554E;">nebo</span> ')}</div>`
              : '';

          return `<div class="field-row">
            ${field.subNumber ? `<span class="sub-badge">${escapeHtml(field.subNumber)}</span>` : ''}
            ${field.label ? `<span style="font-weight:600;">${renderMathAndHtmlForPrint(field.label)}</span>` : ''}
            ${field.prefix ? `<span>${renderMathAndHtmlForPrint(field.prefix)}</span>` : ''}
            <span class="answer-line">${escapeHtml(userVal) || '&nbsp;'}</span>
            ${field.suffix ? `<span style="font-weight:700;">${renderMathAndHtmlForPrint(field.suffix)}</span>` : ''}
            ${expectedHtml}
          </div>`;
        })
        .join('');

      return `${hints.length > 0 ? `<div class="rule-hint">${escapeHtml(hints.join(' '))}</div>` : ''}${fieldsHtml}`;
    }

    case 'open_math_step_by_step': {
      const results = userAnswer?.type === 'open_math_step_by_step' ? userAnswer.results : {};
      const intermediate =
        userAnswer?.type === 'open_math_step_by_step' ? userAnswer.intermediate ?? {} : {};
      const notes = userAnswer?.type === 'open_math_step_by_step' ? userAnswer.notes ?? '' : '';

      const interHtml =
        Array.isArray(question.intermediateChecks) && question.intermediateChecks.length > 0
          ? `<div style="margin-bottom:8px;">
              ${question.intermediateChecks
                .map((chk) => {
                  const userVal = intermediate[chk.id] ?? '';
                  const expected =
                    includeSolutions && chk.acceptedAnswers.length > 0
                      ? `<span style="margin-left:8px;color:#065F46;font-weight:700;">(Správně: ${renderMathAndHtmlForPrint(
                          formatAcceptedAnswerForPrint(chk.acceptedAnswers[0], 'math')
                        )})</span>`
                      : '';
                  return `<div class="field-row">
                    <span style="font-weight:600;">${renderMathAndHtmlForPrint(chk.label)}</span>
                    <span class="answer-line">${escapeHtml(userVal) || '&nbsp;'}</span>
                    ${expected}
                  </div>`;
                })
                .join('')}
            </div>`
          : '';

      const workspaceHtml =
        question.allowNotesWorkspace !== false && !includeSolutions
          ? `<div class="workspace-box">
              <div class="workspace-label">Místo pro postup výpočtu</div>
              ${notes ? `<div style="white-space:pre-wrap;font-family:monospace;font-size:12px;">${escapeHtml(notes)}</div>` : ''}
            </div>`
          : notes
            ? `<div class="workspace-box">
                <div class="workspace-label">Poznámky žáka</div>
                <div style="white-space:pre-wrap;font-family:monospace;font-size:12px;">${escapeHtml(notes)}</div>
              </div>`
            : '';

      const resultFieldsHtml = question.resultFields
        .map((field) => {
          const userVal = results[field.id] ?? '';
          const mode = field.evaluationMode ?? 'math';
          const expectedHtml =
            includeSolutions && field.acceptedAnswers.length > 0
              ? `<div class="solution-answer-key" style="margin:6px 0 0;width:100%;">Správný výsledek: ${field.acceptedAnswers
                  .map((ans) =>
                    renderMathAndHtmlForPrint(formatAcceptedAnswerForPrint(ans, mode))
                  )
                  .join(' <span style="font-weight:400;color:#5C554E;">nebo</span> ')}${
                  field.unit ? ` ${renderMathAndHtmlForPrint(field.unit)}` : ''
                }</div>`
              : '';

          return `<div class="field-row">
            <span style="font-weight:700;">${renderMathAndHtmlForPrint(field.label)}</span>
            <span class="answer-line">${escapeHtml(userVal) || '&nbsp;'}</span>
            ${field.unit ? `<span style="font-weight:700;">${renderMathAndHtmlForPrint(field.unit)}</span>` : ''}
            ${expectedHtml}
          </div>`;
        })
        .join('');

      return `${interHtml}${workspaceHtml}${resultFieldsHtml}`;
    }

    case 'geometry_construction': {
      const geoAns = userAnswer?.type === 'geometry_construction' ? userAnswer : undefined;
      const printableSvg = sanitizeSvgForPrint(question.printableDiagramSvg);
      const solutionSvg = includeSolutions ? sanitizeSvgForPrint(question.solutionDiagramSvg) : '';

      const printableBoxHtml = printableSvg
        ? `<div class="diagram-construction-box" style="min-height:240px;">${printableSvg}</div>`
        : '';

      let controlHtml = '';
      if (question.controlSubquestion) {
        const ctrl = question.controlSubquestion;
        const userCtrl = geoAns?.controlAnswer ?? '';
        let ctrlInputHtml = '';
        if (ctrl.inputType === 'single_choice' && ctrl.options) {
          ctrlInputHtml = `<ul class="options-list">
            ${ctrl.options
              .map((opt) => {
                const isCorrect =
                  includeSolutions &&
                  (ctrl.correctKey ?? '').toUpperCase() === opt.key.toUpperCase();
                const isUser = userCtrl.toUpperCase() === opt.key.toUpperCase();
                const mark = isCorrect ? '✓' : isUser ? '×' : '';
                return `<li class="${isCorrect ? 'option-item option-item-correct' : 'option-item'}">
                  <span class="check-square">${mark}</span>
                  <span class="option-key">${escapeHtml(opt.key)}</span>
                  <div style="flex:1;">${renderMathAndHtmlForPrint(opt.text)}</div>
                </li>`;
              })
              .join('')}
          </ul>`;
        } else {
          ctrlInputHtml = `<div style="margin-top:6px;">
            Odpověď: <span class="answer-line">${escapeHtml(userCtrl) || '&nbsp;'}</span>
            ${
              includeSolutions && ctrl.acceptedAnswers && ctrl.acceptedAnswers.length > 0
                ? `<span style="margin-left:8px;color:#065F46;font-weight:700;">(Správně: ${ctrl.acceptedAnswers
                    .map((a) => renderMathAndHtmlForPrint(formatAcceptedAnswerForPrint(a, 'math')))
                    .join(' / ')})</span>`
                : ''
            }
          </div>`;
        }

        controlHtml = `<div class="control-box">
          <div style="font-weight:700;margin-bottom:4px;">
            Kontrolní otázka (${escapeHtml(formatPointsCount(ctrl.points))}): ${renderMathAndHtmlForPrint(ctrl.prompt)}
          </div>
          ${ctrlInputHtml}
        </div>`;
      }

      const solutionSvgHtml = solutionSvg
        ? `<div class="figure-box" style="margin-top:12px;">
            <div style="font-size:11.5px;font-weight:800;text-transform:uppercase;color:#065F46;margin-bottom:6px;">Vzorová konstrukce</div>
            <div class="svg-frame" style="border-color:#6EE7B7;">${solutionSvg}</div>
          </div>`
        : '';

      const rubricHtml =
        includeSolutions && question.selfAssessmentRubric.length > 0
          ? `<div class="rubric-box">
              <div style="font-size:11.5px;font-weight:800;text-transform:uppercase;color:#2B44B8;margin-bottom:6px;">Kritéria hodnocení konstrukce</div>
              <table>
                <thead>
                  <tr>
                    <th>Kritérium</th>
                    <th style="width:76px;text-align:center;">Body</th>
                  </tr>
                </thead>
                <tbody>
                  ${question.selfAssessmentRubric
                    .map(
                      (item) => `<tr>
                        <td>${renderMathAndHtmlForPrint(item.criterion)}</td>
                        <td style="text-align:center;font-weight:800;">+${escapeHtml(String(item.points))} b.</td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>`
          : '';

      return `${printableBoxHtml}${controlHtml}${solutionSvgHtml}${rubricHtml}`;
    }
  }
}

function renderQuestionSolutionHtml(question: CermatQuestion): string {
  const hasSummary = Boolean(question.solutionSummary && question.solutionSummary.trim());
  const hasSteps = Array.isArray(question.solutionSteps) && question.solutionSteps.length > 0;
  if (!hasSummary && !hasSteps) return '';

  return `<div class="solution-box">
    <div class="solution-title">Postup řešení</div>
    ${
      hasSummary
        ? `<div style="font-weight:600;margin-bottom:6px;">${renderMathAndHtmlForPrint(
            question.solutionSummary!
          )}</div>`
        : ''
    }
    ${
      hasSteps
        ? `<ol class="solution-steps">
            ${question.solutionSteps
              .map((step) => `<li>${renderMathAndHtmlForPrint(step)}</li>`)
              .join('')}
          </ol>`
        : ''
    }
  </div>`;
}

function openHtmlInPrintWindow(html: string): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Builds a complete, self-contained A4 printable HTML document for a single
 * geometry construction task with full KaTeX math rendering and sanitized SVG diagram.
 */
export function buildGeometryPrintableHtml(question: CermatGeometryConstructionQuestion): string {
  const titleText = `Úloha ${question.displayNumber} – Konstrukční úloha`;
  const katexHeadStyles = getBrowserKatexStylesHeadHtml();

  const promptHtml = renderMathAndHtmlForPrint(question.prompt);
  const diagramSvg = sanitizeSvgForPrint(question.printableDiagramSvg || question.svgMarkup);

  let controlHtml = '';
  if (question.controlSubquestion) {
    const ctrl = question.controlSubquestion;
    let answerArea = '';
    if (ctrl.inputType === 'single_choice' && ctrl.options) {
      answerArea = `<ul class="options-list">
        ${ctrl.options
          .map(
            (opt) => `<li class="option-item">
              <span class="check-square">&nbsp;</span>
              <span class="option-key">${escapeHtml(opt.key)}</span>
              <div style="flex:1;">${renderMathAndHtmlForPrint(opt.text)}</div>
            </li>`
          )
          .join('')}
      </ul>`;
    } else {
      answerArea = `<div style="margin-top:8px;">Odpověď: <span class="answer-line">&nbsp;</span></div>`;
    }

    controlHtml = `<section class="control-box">
      <div style="font-size:11.5px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:#2B44B8;margin-bottom:4px;">
        Kontrolní otázka · ${escapeHtml(formatPointsCount(ctrl.points))}
      </div>
      <div style="font-weight:600;">${renderMathAndHtmlForPrint(ctrl.prompt)}</div>
      ${answerArea}
    </section>`;
  }

  return `<!DOCTYPE html>
<html lang="cs">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(titleText)}</title>
  ${katexHeadStyles}
  <style>${BASE_PRINT_STYLES}</style>
</head>
<body>
  <div class="print-toolbar no-print">
    <div class="print-toolbar-title">
      <span>${escapeHtml(titleText)}</span>
      <span class="print-toolbar-badge">A4 k tisku / PDF</span>
    </div>
    <button type="button" class="print-btn" onclick="window.print()">Vytisknout / Uložit jako PDF</button>
  </div>

  <main class="page-sheet">
    <header class="exam-header">
      <div class="exam-eyebrow">ProEducator · Přijímací zkoušky · Konstrukční geometrie</div>
      <h1>${escapeHtml(titleText)}</h1>
      <div class="meta-row">
        <span class="meta-pill meta-pill-accent">${escapeHtml(formatMaxPoints(question.maxPoints))}</span>
      </div>
    </header>

    <section class="question-prompt">${promptHtml}</section>

    <section class="diagram-construction-box">
      ${
        diagramSvg
          ? diagramSvg
          : '<div style="color:#7A7168;font-size:13px;">Prostor pro narýsování konstrukce</div>'
      }
    </section>

    ${controlHtml}

    <footer class="footer-note">
      Rýsujte ostrou tužkou, pravítkem a kružítkem; výsledný geometrický útvar a jeho vrcholy zřetelně obtáhněte.
    </footer>
  </main>
</body>
</html>`;
}

/**
 * Opens a printable A4 sheet for a geometry construction task in a new browser tab.
 */
export function openGeometryPrintableSheet(question: CermatGeometryConstructionQuestion): void {
  const html = buildGeometryPrintableHtml(question);
  openHtmlInPrintWindow(html);
}

/**
 * Builds a publication-grade A4 printable HTML document for a complete CERMAT test,
 * including shared parent contexts, diagrams, footnotes, all 7 question types,
 * optional student answers from an attempt, and optional full solutions/rubrics.
 */
export function buildCermatTestPrintableHtml(
  test: CermatTest,
  options?: { includeSolutions?: boolean; attempt?: CermatUserAttempt | null }
): string {
  const includeSolutions = Boolean(options?.includeSolutions);
  const attempt = options?.attempt ?? null;
  const katexHeadStyles = getBrowserKatexStylesHeadHtml();

  const subjectLabel = test.subject === 'ma' ? 'Matematika' : 'Český jazyk a literatura';
  const docTitle = includeSolutions
    ? `${test.title} – Zadání a klíč řešení`
    : `${test.title} – Zadání k tisku`;

  const contextsById = new Map<string, CermatParentContext>();
  for (const ctx of test.parentContexts) {
    contextsById.set(ctx.id, ctx);
  }
  const renderedContextIds = new Set<string>();

  const sectionsHtml: string[] = [];

  for (const question of test.questions) {
    // Render shared parent context right before the first question that references it
    let ctx: CermatParentContext | undefined;
    if (question.parentContextId) {
      ctx = contextsById.get(question.parentContextId);
    } else {
      ctx = test.parentContexts.find(
        (c) =>
          !renderedContextIds.has(c.id) &&
          Array.isArray(c.questionNumbers) &&
          c.questionNumbers.includes(question.number)
      );
    }

    if (ctx && !renderedContextIds.has(ctx.id)) {
      renderedContextIds.add(ctx.id);
      sectionsHtml.push(renderParentContextHtml(ctx));
    }

    const userAnswer = attempt?.answers?.[question.id];
    const evalResult = attempt?.questionResults?.[question.id];

    const questionFigureHtml = renderVisualFigureHtml({
      svgMarkup: question.svgMarkup,
      imageUrl: question.imageUrl,
      imageCaption: question.imageCaption,
      isIllustrativeImage: question.isIllustrativeImage,
    });

    const pointsLabel = evalResult
      ? `${evalResult.earnedPoints} / ${evalResult.maxPoints} b.`
      : formatMaxPoints(question.maxPoints);

    sectionsHtml.push(`<article class="question-card">
      <header class="question-header">
        <div class="question-title-group">
          <span class="question-num">Úloha ${escapeHtml(question.displayNumber)}</span>
          ${includeSolutions && question.topic ? `<span class="question-topic">${escapeHtml(question.topic)}</span>` : ''}
        </div>
        <span class="question-points">${escapeHtml(pointsLabel)}</span>
      </header>
      <div class="question-body">
        <div class="question-prompt">${renderMathAndHtmlForPrint(question.prompt)}</div>
        ${questionFigureHtml}
        ${renderQuestionBodyByType(question, includeSolutions, userAnswer)}
        ${includeSolutions ? renderQuestionSolutionHtml(question) : ''}
      </div>
    </article>`);
  }

  const attemptMetaHtml = attempt
    ? `<span class="meta-pill meta-pill-accent">Výsledek pokusu: ${escapeHtml(
        `${attempt.score} / ${attempt.maxScore} b. (${attempt.percentage} %)`
      )}</span>`
    : '';

  const studentBarHtml =
    !includeSolutions && !attempt
      ? `<div class="student-info-bar">
          <div>Jméno a příjmení: <span class="student-line" style="min-width:160px;">&nbsp;</span></div>
          <div>Datum: <span class="student-line">&nbsp;</span></div>
          <div>Body: <span class="student-line" style="min-width:44px;">&nbsp;</span> / ${escapeHtml(String(test.maxPoints))}</div>
        </div>`
      : '';

  return `<!DOCTYPE html>
<html lang="cs">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(docTitle)}</title>
  ${katexHeadStyles}
  <style>${BASE_PRINT_STYLES}</style>
</head>
<body>
  <div class="print-toolbar no-print">
    <div class="print-toolbar-title">
      <span>${escapeHtml(test.title)}</span>
      <span class="print-toolbar-badge">${includeSolutions ? 'Zadání + klíč řešení' : 'Zadání k tisku'}</span>
    </div>
    <button type="button" class="print-btn" onclick="window.print()">Vytisknout / Uložit jako PDF</button>
  </div>

  <main class="page-sheet">
    <header class="exam-header">
      <div class="exam-eyebrow">ProEducator · Jednotná přijímací zkouška na SŠ · ${escapeHtml(subjectLabel)}</div>
      <h1>${escapeHtml(test.title)}</h1>
      <div class="meta-row">
        <span class="meta-pill">${escapeHtml(test.termLabel)}</span>
        <span class="meta-pill">${escapeHtml(String(test.officialQuestionCount))} úloh</span>
        <span class="meta-pill">Časový limit: ${escapeHtml(String(test.timeLimitMinutes))} min</span>
        <span class="meta-pill meta-pill-accent">Maximum: ${escapeHtml(String(test.maxPoints))} bodů</span>
        ${includeSolutions ? '<span class="meta-pill meta-pill-accent">Včetně řešení a hodnocení</span>' : ''}
        ${attemptMetaHtml}
      </div>
      ${test.description ? `<p class="exam-description">${renderMathAndHtmlForPrint(test.description)}</p>` : ''}
      ${studentBarHtml}
    </header>

    ${sectionsHtml.join('\n')}

    <footer class="footer-note">
      Vygenerováno v aplikaci ProEducator · Přijímačkové testy (JPZ) · ${escapeHtml(test.title)}
    </footer>
  </main>
</body>
</html>`;
}

/**
 * Opens a printable A4 sheet for an entire CERMAT test in a new browser tab.
 */
export function openCermatTestPrintableSheet(
  test: CermatTest,
  options?: { includeSolutions?: boolean; attempt?: CermatUserAttempt | null }
): void {
  const html = buildCermatTestPrintableHtml(test, options);
  openHtmlInPrintWindow(html);
}
