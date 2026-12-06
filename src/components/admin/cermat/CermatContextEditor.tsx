import React, { useState, useRef } from 'react';
import type { CermatFootnote, CermatParentContext } from '../../../types/cermat';
import { CermatContentRenderer } from '../../cermat/CermatContentRenderer';
import {
  BookCyanIcon,
  InfoPinkIcon,
  MaterialYellowIcon,
  StarYellowIcon,
} from '../../common/CustomIcon';

export interface CermatContextEditorProps {
  contexts: CermatParentContext[];
  onChange: (next: CermatParentContext[]) => void;
  testIdPrefix?: string;
}

function parseQuestionNumbers(raw: string): number[] {
  const result: number[] = [];
  const parts = raw
    .split(/[,;\s]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)\s*[-–—]\s*(\d+)$/);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (Number.isInteger(start) && Number.isInteger(end) && start > 0 && end >= start && end - start <= 50) {
        for (let n = start; n <= end; n++) {
          if (!result.includes(n)) result.push(n);
        }
      }
      continue;
    }
    const num = Number(part);
    if (Number.isInteger(num) && num > 0 && !result.includes(num)) {
      result.push(num);
    }
  }
  return result.sort((a, b) => a - b);
}

function formatQuestionNumbers(nums: number[]): string {
  return Array.isArray(nums) ? nums.join(', ') : '';
}

function getNextParagraphNumber(html: string): number {
  const matches = html.match(/\((\d+)\)/g);
  if (!matches || matches.length === 0) return 1;
  let max = 0;
  for (const m of matches) {
    const n = Number(m.replace(/[()]/g, ''));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max + 1;
}

export const CermatContextEditor: React.FC<CermatContextEditorProps> = ({
  contexts,
  onChange,
  testIdPrefix = 'test',
}) => {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    if (contexts.length > 0) {
      initial[contexts[0].id] = true;
    }
    return initial;
  });
  const [previewIds, setPreviewIds] = useState<Record<string, boolean>>({});
  const [questionNumDrafts, setQuestionNumDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState<number | null>(null);
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const togglePreview = (id: string) => {
    setPreviewIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const updateContext = (index: number, patch: Partial<CermatParentContext>) => {
    const next = contexts.map((ctx, idx) => (idx === index ? { ...ctx, ...patch } : ctx));
    onChange(next);
  };

  const handleAddContext = () => {
    const prefix = testIdPrefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'test';
    let counter = contexts.length + 1;
    let candidateId = `${prefix}-ctx-${counter}`;
    const existingIds = new Set(contexts.map((c) => c.id));
    while (existingIds.has(candidateId)) {
      counter += 1;
      candidateId = `${prefix}-ctx-${counter}`;
    }

    const newCtx: CermatParentContext = {
      id: candidateId,
      label: `VÝCHOZÍ TEXT K ÚLOHÁM ${counter}`,
      title: '',
      questionNumbers: [],
      htmlContent: '<p><strong>(1)</strong> </p>',
      footnotes: [],
    };
    onChange([...contexts, newCtx]);
    setExpandedIds((prev) => ({ ...prev, [candidateId]: true }));
    setPreviewIds((prev) => ({ ...prev, [candidateId]: true }));
  };

  const handleDuplicateContext = (index: number) => {
    const src = contexts[index];
    const existingIds = new Set(contexts.map((c) => c.id));
    let suffix = 2;
    let nextId = `${src.id}-kopie`;
    while (existingIds.has(nextId)) {
      nextId = `${src.id}-kopie-${suffix}`;
      suffix += 1;
    }
    const clone: CermatParentContext = {
      ...src,
      id: nextId,
      label: `${src.label} (kopie)`,
      questionNumbers: [...(src.questionNumbers || [])],
      footnotes: (src.footnotes || []).map((f) => ({ ...f })),
    };
    const next = [...contexts];
    next.splice(index + 1, 0, clone);
    onChange(next);
    setExpandedIds((prev) => ({ ...prev, [nextId]: true }));
  };

  const handleMoveContext = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= contexts.length) return;
    const next = [...contexts];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange(next);
  };

  const handleDeleteContext = (index: number) => {
    const next = contexts.filter((_, idx) => idx !== index);
    onChange(next);
    setConfirmDeleteIdx(null);
  };

  const insertHtmlSnippet = (index: number, ctx: CermatParentContext, kind: 'paragraph' | 'strong' | 'underline' | 'blockquote' | 'footnote') => {
    const el = textareaRefs.current[ctx.id];
    const current = ctx.htmlContent || '';

    if (kind === 'paragraph') {
      const nextNum = getNextParagraphNumber(current);
      const snippet = `${current.trim() ? '\n' : ''}<p><strong>(${nextNum})</strong> </p>`;
      updateContext(index, { htmlContent: current + snippet });
      return;
    }

    const start = el ? el.selectionStart : current.length;
    const end = el ? el.selectionEnd : current.length;
    const selected = current.slice(start, end);

    let replacement = '';
    if (kind === 'strong') {
      replacement = `<strong>${selected || 'tučný text'}</strong>`;
    } else if (kind === 'underline') {
      replacement = `<u>${selected || 'podtržený text'}</u>`;
    } else if (kind === 'blockquote') {
      replacement = `<blockquote>\n<p>${selected || 'Citovaný nebo básnický text'}</p>\n</blockquote>`;
    } else if (kind === 'footnote') {
      const nextFnIdx = (ctx.footnotes?.length || 0) + 1;
      replacement = `${selected}*<sup>${nextFnIdx}</sup>`;
    }

    const updated = current.slice(0, start) + replacement + current.slice(end);
    updateContext(index, { htmlContent: updated });
  };

  const handleAddFootnote = (index: number, ctx: CermatParentContext) => {
    const existing = ctx.footnotes || [];
    const nextMarker = `*${existing.length + 1}`;
    const nextFootnotes: CermatFootnote[] = [...existing, { marker: nextMarker, text: '' }];
    updateContext(index, { footnotes: nextFootnotes });
  };

  const handleUpdateFootnote = (
    ctxIndex: number,
    ctx: CermatParentContext,
    fnIndex: number,
    patch: Partial<CermatFootnote>
  ) => {
    const nextFootnotes = (ctx.footnotes || []).map((fn, idx) =>
      idx === fnIndex ? { ...fn, ...patch } : fn
    );
    updateContext(ctxIndex, { footnotes: nextFootnotes });
  };

  const handleRemoveFootnote = (ctxIndex: number, ctx: CermatParentContext, fnIndex: number) => {
    const nextFootnotes = (ctx.footnotes || []).filter((_, idx) => idx !== fnIndex);
    updateContext(ctxIndex, { footnotes: nextFootnotes });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-50 border border-cyan-100 flex items-center justify-center">
            <BookCyanIcon size={22} />
          </div>
          <div>
            <h3 className="text-base font-black text-gray-800">
              Výchozí podklady ({contexts.length})
            </h3>
            <p className="text-xs text-gray-500">
              Sdílené texty, grafy, tabulky nebo obrázky přiřazené k jedné či více úlohám.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleAddContext}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2B44B8] hover:bg-[#223799] text-white text-sm font-bold shadow-xs transition-colors cursor-pointer"
        >
          <span>+</span>
          <span>Přidat podklad</span>
        </button>
      </div>

      {contexts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-gray-50 border border-gray-200 flex items-center justify-center mx-auto">
            <MaterialYellowIcon size={24} />
          </div>
          <p className="text-sm font-bold text-gray-700">Zatím nejsou přidané žádné výchozí podklady.</p>
          <p className="text-xs text-gray-500 max-w-md mx-auto">
            Pokud úlohy sdílejí výchozí text, tabulku nebo graf, přidejte podklad a poté jej vyberte u příslušných úloh.
          </p>
          <button
            type="button"
            onClick={handleAddContext}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2B44B8] hover:bg-[#223799] text-white text-xs font-bold cursor-pointer"
          >
            <span>+ Přidat první podklad</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {contexts.map((ctx, index) => {
            const isExpanded = Boolean(expandedIds[ctx.id]);
            const showPreview = Boolean(previewIds[ctx.id]);
            const qNumValue =
              questionNumDrafts[ctx.id] !== undefined
                ? questionNumDrafts[ctx.id]
                : formatQuestionNumbers(ctx.questionNumbers);

            return (
              <div
                key={`${ctx.id}-${index}`}
                className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden"
              >
                {/* Accordion Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-gray-50/80 border-b border-gray-100">
                  <button
                    type="button"
                    onClick={() => toggleExpand(ctx.id)}
                    className="flex items-center gap-2.5 text-left flex-1 min-w-[200px] cursor-pointer"
                  >
                    <span className="w-6 h-6 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-xs font-black text-gray-600 shrink-0">
                      {isExpanded ? '▾' : '▸'}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black uppercase tracking-wide text-[#2B44B8]">
                          {ctx.label || `Podklad #${index + 1}`}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-gray-100 text-[11px] font-mono text-gray-600">
                          {ctx.id}
                        </span>
                        {ctx.questionNumbers.length > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-cyan-50 border border-cyan-200 text-[11px] font-bold text-cyan-800">
                            Úlohy: {ctx.questionNumbers.join(', ')}
                          </span>
                        )}
                      </div>
                      {ctx.title && (
                        <p className="text-xs font-semibold text-gray-600 truncate mt-0.5">
                          {ctx.title}
                        </p>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMoveContext(index, -1)}
                      disabled={index === 0}
                      title="Posunout nahoru"
                      className="px-2 py-1 rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-600 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveContext(index, 1)}
                      disabled={index === contexts.length - 1}
                      title="Posunout dolů"
                      className="px-2 py-1 rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-600 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateContext(index)}
                      className="px-2.5 py-1 rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100 cursor-pointer"
                    >
                      Duplikovat
                    </button>
                    {confirmDeleteIdx === index ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteContext(index)}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
                        >
                          Potvrdit smazání
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteIdx(null)}
                          className="px-2 py-1 rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-600 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteIdx(index)}
                        className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        Smazat
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded Form */}
                {isExpanded && (
                  <div className="p-4 sm:p-5 space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          ID podkladu
                        </label>
                        <input
                          type="text"
                          value={ctx.id}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            updateContext(index, { id: nextId });
                            setExpandedIds((prev) => ({ ...prev, [nextId]: true }));
                          }}
                          placeholder="např. cj26-ctx-1"
                          className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/25 focus:border-[#2B44B8]"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          Štítek podkladu (CERMAT hlavička)
                        </label>
                        <input
                          type="text"
                          value={ctx.label}
                          onChange={(e) => updateContext(index, { label: e.target.value })}
                          placeholder="VÝCHOZÍ TEXT K ÚLOHÁM 1–5"
                          className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/25 focus:border-[#2B44B8]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          Čísla úloh (oddělená čárkou)
                        </label>
                        <input
                          type="text"
                          value={qNumValue}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setQuestionNumDrafts((prev) => ({ ...prev, [ctx.id]: raw }));
                            updateContext(index, { questionNumbers: parseQuestionNumbers(raw) });
                          }}
                          onBlur={() => {
                            setQuestionNumDrafts((prev) => {
                              const copy = { ...prev };
                              delete copy[ctx.id];
                              return copy;
                            });
                          }}
                          placeholder="např. 1, 2, 3, 4, 5"
                          className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/25 focus:border-[#2B44B8]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        Nadpis podkladu (volitelný)
                      </label>
                      <input
                        type="text"
                        value={ctx.title || ''}
                        onChange={(e) => updateContext(index, { title: e.target.value || undefined })}
                        placeholder="např. Zápisky z hodinářské dílny"
                        className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/25 focus:border-[#2B44B8]"
                      />
                    </div>

                    {/* HTML Content + Quick Formatting Toolbar */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-xs font-bold text-gray-700">
                          Obsah podkladu (HTML + KaTeX $...$)
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => insertHtmlSnippet(index, ctx, 'paragraph')}
                            className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-[11px] font-bold text-gray-700 cursor-pointer"
                          >
                            + (n) Odstavec
                          </button>
                          <button
                            type="button"
                            onClick={() => insertHtmlSnippet(index, ctx, 'strong')}
                            className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-[11px] font-bold text-gray-700 cursor-pointer"
                          >
                            <strong>Tučně</strong>
                          </button>
                          <button
                            type="button"
                            onClick={() => insertHtmlSnippet(index, ctx, 'underline')}
                            className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-[11px] font-bold text-gray-700 underline cursor-pointer"
                          >
                            Podtrženo
                          </button>
                          <button
                            type="button"
                            onClick={() => insertHtmlSnippet(index, ctx, 'blockquote')}
                            className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-[11px] font-bold text-gray-700 cursor-pointer"
                          >
                            Citace / báseň
                          </button>
                          <button
                            type="button"
                            onClick={() => insertHtmlSnippet(index, ctx, 'footnote')}
                            className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-[11px] font-bold text-gray-700 cursor-pointer"
                          >
                            *¹ Odkaz
                          </button>
                        </div>
                      </div>
                      <textarea
                        ref={(el) => {
                          textareaRefs.current[ctx.id] = el;
                        }}
                        rows={7}
                        value={ctx.htmlContent || ''}
                        onChange={(e) =>
                          updateContext(index, { htmlContent: e.target.value || undefined })
                        }
                        placeholder="<p><strong>(1)</strong> Text prvního odstavce...</p>"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/25 focus:border-[#2B44B8]"
                      />
                    </div>

                    {/* Footnotes */}
                    <div className="space-y-2 rounded-xl border border-gray-200 bg-gray-50/50 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-gray-700">
                          Poznámky pod čarou ({(ctx.footnotes || []).length})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAddFootnote(index, ctx)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 text-xs font-bold text-[#2B44B8] cursor-pointer"
                        >
                          + Přidat poznámku
                        </button>
                      </div>
                      {(ctx.footnotes || []).length > 0 && (
                        <div className="space-y-2">
                          {(ctx.footnotes || []).map((fn, fnIdx) => (
                            <div key={fnIdx} className="flex items-center gap-2">
                              <input
                                type="text"
                                value={fn.marker}
                                onChange={(e) =>
                                  handleUpdateFootnote(index, ctx, fnIdx, { marker: e.target.value })
                                }
                                placeholder="*1"
                                className="w-16 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold text-center"
                              />
                              <input
                                type="text"
                                value={fn.text}
                                onChange={(e) =>
                                  handleUpdateFootnote(index, ctx, fnIdx, { text: e.target.value })
                                }
                                placeholder="Vysvětlivka k pojmu..."
                                className="flex-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveFootnote(index, ctx, fnIdx)}
                                title="Odstranit poznámku"
                                className="w-7 h-7 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-black hover:bg-rose-100 cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Visual / Diagram Section */}
                    <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50/50 p-3.5">
                      <div className="flex items-center gap-2">
                        <StarYellowIcon size={16} />
                        <span className="text-xs font-bold text-gray-800">
                          Obrázek, graf nebo náčrtek k podkladu (volitelné)
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            URL obrázku (volitelné)
                          </label>
                          <input
                            type="url"
                            value={ctx.imageUrl || ''}
                            onChange={(e) =>
                              updateContext(index, { imageUrl: e.target.value || undefined })
                            }
                            placeholder="https://..."
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            Popisek obrázku
                          </label>
                          <input
                            type="text"
                            value={ctx.imageCaption || ''}
                            onChange={(e) =>
                              updateContext(index, { imageCaption: e.target.value || undefined })
                            }
                            placeholder="např. Graf návštěvnosti kina"
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          Kód náčrtku (SVG) – bez tagu &lt;style&gt; a skriptů
                        </label>
                        <textarea
                          rows={4}
                          value={ctx.svgMarkup || ''}
                          onChange={(e) =>
                            updateContext(index, { svgMarkup: e.target.value || undefined })
                          }
                          placeholder='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 240">...</svg>'
                          className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-mono"
                        />
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(ctx.isIllustrativeImage)}
                          onChange={(e) =>
                            updateContext(index, { isIllustrativeImage: e.target.checked })
                          }
                          className="rounded border-gray-300 text-[#2B44B8] focus:ring-[#2B44B8]"
                        />
                        <span>Obrázek je pouze ilustrativní (zobrazí poznámku pod obrázkem)</span>
                      </label>
                    </div>

                    {/* Toggleable Live Preview */}
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => togglePreview(ctx.id)}
                        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
                      >
                        <InfoPinkIcon size={14} />
                        <span>{showPreview ? 'Skrýt živý náhled podkladu' : 'Zobrazit živý náhled podkladu'}</span>
                        <span>{showPreview ? '▴' : '▾'}</span>
                      </button>

                      {showPreview && (
                        <div className="rounded-2xl border border-[#E5DDD0] bg-[#FAF6EE]/70 p-4 sm:p-5 space-y-2">
                          <div className="text-[11px] font-black uppercase tracking-wider text-[#2B44B8]">
                            {ctx.label || 'VÝCHOZÍ PODKLAD'}
                          </div>
                          {ctx.title && (
                            <h4 className="text-base font-bold text-[#1E1B18]">{ctx.title}</h4>
                          )}
                          <CermatContentRenderer
                            html={ctx.htmlContent}
                            svgMarkup={ctx.svgMarkup}
                            imageUrl={ctx.imageUrl}
                            imageCaption={ctx.imageCaption}
                            isIllustrativeImage={ctx.isIllustrativeImage}
                            footnotes={ctx.footnotes}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default CermatContextEditor;
