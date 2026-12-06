import React from 'react';

export interface CermatMathToolbarProps {
  onInsert: (snippet: string, cursorOffset?: number) => void;
  disabled?: boolean;
}

interface ToolbarItem {
  id: string;
  label: string;
  snippet: string;
  cursorOffset?: number;
  title: string;
}

const MATH_TOOLBAR_ITEMS: ToolbarItem[] = [
  { id: 'fraction', label: 'a/b', snippet: '/', title: 'Zlomek (/)' },
  { id: 'square', label: 'x²', snippet: '^2', title: 'Druhá mocnina (^2)' },
  { id: 'power', label: 'xⁿ', snippet: '^', title: 'Mocnina (^)' },
  { id: 'sqrt', label: '√()', snippet: '√()', cursorOffset: -1, title: 'Odmocnina (√())' },
  { id: 'pi', label: 'π', snippet: 'π', title: 'Číslo pí (π)' },
  { id: 'minus', label: '−', snippet: '−', title: 'Mínus (−)' },
  { id: 'parens', label: '()', snippet: '()', cursorOffset: -1, title: 'Závorky (())' },
  { id: 'lte', label: '≤', snippet: '≤', title: 'Menší nebo rovno (≤)' },
  { id: 'gte', label: '≥', snippet: '≥', title: 'Větší nebo rovno (≥)' },
  { id: 'deg', label: '°', snippet: '°', title: 'Stupeň (°)' },
];

/**
 * Inserts a math snippet into an input or textarea element at its current caret/selection
 * and returns the updated string plus target cursor position.
 */
export function insertMathSnippetAtCursor(
  element: HTMLInputElement | HTMLTextAreaElement | null,
  currentValue: string,
  snippet: string,
  cursorOffset = 0
): { nextValue: string; nextCursorPos: number } {
  const safeValue = currentValue ?? '';
  const rawStart = element?.selectionStart ?? safeValue.length;
  const rawEnd = element?.selectionEnd ?? safeValue.length;
  const start = Math.max(0, Math.min(rawStart, safeValue.length));
  const end = Math.max(start, Math.min(rawEnd, safeValue.length));

  const nextValue = safeValue.slice(0, start) + snippet + safeValue.slice(end);
  const rawPos = start + snippet.length + cursorOffset;
  const nextCursorPos = Math.max(0, Math.min(rawPos, nextValue.length));

  return { nextValue, nextCursorPos };
}

export const CermatMathToolbar: React.FC<CermatMathToolbarProps> = ({
  onInsert,
  disabled = false,
}) => {
  return (
    <div
      role="toolbar"
      aria-label="Matematická klávesnice"
      className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E8E1D5] bg-[#FAF6EE] px-2.5 py-2"
    >
      <span className="text-[11px] font-bold uppercase tracking-wider text-[#6E665E] mr-1 select-none">
        Symboly:
      </span>
      {MATH_TOOLBAR_ITEMS.map((item) => (
        <button
          key={item.id}
          type="button"
          title={item.title}
          aria-label={item.title}
          disabled={disabled}
          onMouseDown={(e) => {
            // Keep focus on the active input/textarea when clicking a symbol button
            e.preventDefault();
          }}
          onClick={() => onInsert(item.snippet, item.cursorOffset)}
          className="inline-flex items-center justify-center min-h-[34px] min-w-[36px] px-2.5 py-1 rounded-lg border border-[#E2D9CB] bg-white text-sm font-semibold text-[#1E1B18] shadow-2xs transition-all hover:border-[#2B44B8]/50 hover:bg-[#2B44B8]/5 hover:text-[#2B44B8] active:scale-95 disabled:opacity-45 disabled:pointer-events-none cursor-pointer select-none"
        >
          {item.label}
        </button>
      ))}
    </div>
  );
};

export default CermatMathToolbar;
