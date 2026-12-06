/**
 * Shared formula insertion and math line-break utilities for inquiry composers and renderers.
 */

/**
 * Checks whether a given cursor index lies inside an unclosed `$...$` or `$$...$$` math block.
 */
function isCursorInsideMathBlock(textBeforeCursor: string): boolean {
  const cleanEscaped = textBeforeCursor.replace(/\\\$/g, '');
  let inInlineMath = false;
  let inDisplayMath = false;

  for (let i = 0; i < cleanEscaped.length; i++) {
    if (cleanEscaped[i] !== '$') continue;

    if (cleanEscaped[i + 1] === '$') {
      if (!inInlineMath) {
        inDisplayMath = !inDisplayMath;
      }
      i += 1; // Consume second '$'
    } else if (!inDisplayMath) {
      inInlineMath = !inInlineMath;
    }
  }

  return inInlineMath || inDisplayMath;
}

/**
 * Inserts a LaTeX formula snippet at the current textarea selection/cursor position.
 * If the cursor is already inside an unclosed `$...$` or `$$...$$` block, outer `$`/`$$`
 * delimiters are stripped from the snippet so nested delimiters are avoided.
 */
export function insertFormulaSnippet(
  textarea: HTMLTextAreaElement | null,
  currentValue: string,
  snippet: string
): { nextValue: string; nextCursorPos: number } {
  const safeValue = currentValue ?? '';
  const rawStart = textarea?.selectionStart ?? safeValue.length;
  const rawEnd = textarea?.selectionEnd ?? safeValue.length;
  const start = Math.max(0, Math.min(rawStart, safeValue.length));
  const end = Math.max(start, Math.min(rawEnd, safeValue.length));

  const textBefore = safeValue.slice(0, start);
  const insideMath = isCursorInsideMathBlock(textBefore);

  let snippetToInsert = snippet;
  if (insideMath) {
    if (
      snippetToInsert.startsWith('$$') &&
      snippetToInsert.endsWith('$$') &&
      snippetToInsert.length >= 4
    ) {
      snippetToInsert = snippetToInsert.slice(2, -2).trim();
    } else if (
      snippetToInsert.startsWith('$') &&
      snippetToInsert.endsWith('$') &&
      snippetToInsert.length >= 2
    ) {
      snippetToInsert = snippetToInsert.slice(1, -1);
    }
  }

  const nextValue = safeValue.slice(0, start) + snippetToInsert + safeValue.slice(end);

  let nextCursorPos = start + snippetToInsert.length;
  if (!insideMath) {
    if (snippetToInsert === '$  $') {
      nextCursorPos = start + 2;
    } else if (snippetToInsert === '$$\n  \n$$') {
      nextCursorPos = start + 4;
    }
  }

  return { nextValue, nextCursorPos };
}

/**
 * Preserves user-typed single `\n` line breaks outside `$$...$$` display math blocks
 * as Markdown hard breaks (`  \n`) so multi-line chat messages render properly in `<MathRenderer>`.
 */
export function preserveMathLineBreaks(text: string): string {
  if (!text) return '';

  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Split by $$...$$ display math blocks so we never alter lines inside them
  const segments = normalized.split(/(\$\$[\s\S]*?\$\$)/g);

  return segments
    .map((segment, segIdx) => {
      if (!segment) return '';
      if (segment.startsWith('$$') && segment.endsWith('$$') && segment.length >= 4) {
        return segment;
      }

      const prevIsDisplayMath = segIdx > 0;
      const nextIsDisplayMath = segIdx < segments.length - 1;

      // Preserve paragraph breaks (\n\n+) untouched and convert single \n inside paragraphs to hard breaks
      const parts = segment.split(/(\n{2,})/g);
      return parts
        .map((part, partIdx) => {
          if (!part || /^\n{2,}$/.test(part)) return part;

          const lines = part.split('\n');
          if (lines.length <= 1) return part;

          return lines
            .map((line, lineIdx) => {
              const isLastLine = lineIdx === lines.length - 1;
              if (isLastLine) return line;

              // Do not add hard break right after a preceding $$...$$ block (empty leading line before \n)
              if (prevIsDisplayMath && partIdx === 0 && lineIdx === 0 && line === '') {
                return line;
              }
              // Do not add hard break right before a following $$...$$ block (trailing \n before $$)
              if (
                nextIsDisplayMath &&
                partIdx === parts.length - 1 &&
                lineIdx === lines.length - 2 &&
                lines[lines.length - 1] === ''
              ) {
                return line;
              }

              return line.endsWith('  ') ? line : `${line}  `;
            })
            .join('\n');
        })
        .join('');
    })
    .join('');
}
