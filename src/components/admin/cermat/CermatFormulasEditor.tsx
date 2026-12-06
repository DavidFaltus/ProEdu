import React, { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import type { CermatFormulaItem, CermatFormulaSection } from '../../../types/cermat';
import { CERMAT_MATH_FORMULAS } from '../../../data/cermatFormulas';
import {
  adminSaveCermatFormulas,
  loadCermatFormulas,
} from '../../../services/cermatTestService';
import { CermatContentRenderer } from '../../cermat/CermatContentRenderer';
import {
  BulbYellowIcon,
  CorrectCyanIcon,
  InfoPinkIcon,
  MaterialYellowIcon,
} from '../../common/CustomIcon';

function cloneSections(sections: CermatFormulaSection[]): CermatFormulaSection[] {
  return sections.map((sec) => ({
    ...sec,
    items: (sec.items || []).map((item) => ({ ...item })),
  }));
}

export const CermatFormulasEditor: React.FC = () => {
  const [sections, setSections] = useState<CermatFormulaSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const fetchFormulas = useCallback(async () => {
    setLoading(true);
    try {
      const loaded = await loadCermatFormulas();
      const normalized =
        Array.isArray(loaded) && loaded.length > 0
          ? cloneSections(loaded)
          : cloneSections(CERMAT_MATH_FORMULAS);
      setSections(normalized);
      setExpandedIds(
        normalized.reduce<Record<string, boolean>>((acc, sec, i) => {
          acc[sec.id] = i === 0;
          return acc;
        }, {})
      );
      setIsDirty(false);
    } catch (err) {
      console.error('Failed to load CERMAT formulas:', err);
      toast.error('Nepodařilo se načíst vzorce. Zobrazují se výchozí vzorce.');
      setSections(cloneSections(CERMAT_MATH_FORMULAS));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFormulas();
  }, [fetchFormulas]);

  const mutateSections = (updater: (prev: CermatFormulaSection[]) => CermatFormulaSection[]) => {
    setSections((prev) => updater(prev));
    setIsDirty(true);
  };

  const handleAddSection = () => {
    const existingIds = new Set(sections.map((s) => s.id));
    let n = sections.length + 1;
    let id = `sekce-${n}`;
    while (existingIds.has(id)) {
      n += 1;
      id = `sekce-${n}`;
    }
    const newSec: CermatFormulaSection = {
      id,
      title: `Nová sekce vzorců ${n}`,
      subtitle: '',
      items: [{ label: 'Nový vzorec', formula: '$a^2 + b^2 = c^2$', note: '' }],
    };
    mutateSections((prev) => [...prev, newSec]);
    setExpandedIds((prev) => ({ ...prev, [id]: true }));
  };

  const handleUpdateSection = (index: number, patch: Partial<CermatFormulaSection>) => {
    mutateSections((prev) =>
      prev.map((sec, idx) => (idx === index ? { ...sec, ...patch } : sec))
    );
  };

  const handleMoveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= sections.length) return;
    mutateSections((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleDeleteSection = (index: number) => {
    mutateSections((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleAddFormula = (sectionIndex: number) => {
    mutateSections((prev) =>
      prev.map((sec, idx) =>
        idx === sectionIndex
          ? {
              ...sec,
              items: [...sec.items, { label: '', formula: '$ $', note: '' }],
            }
          : sec
      )
    );
  };

  const handleUpdateFormula = (
    sectionIndex: number,
    itemIndex: number,
    patch: Partial<CermatFormulaItem>
  ) => {
    mutateSections((prev) =>
      prev.map((sec, idx) =>
        idx === sectionIndex
          ? {
              ...sec,
              items: sec.items.map((item, i) =>
                i === itemIndex ? { ...item, ...patch } : item
              ),
            }
          : sec
      )
    );
  };

  const handleMoveFormula = (sectionIndex: number, itemIndex: number, delta: -1 | 1) => {
    mutateSections((prev) =>
      prev.map((sec, idx) => {
        if (idx !== sectionIndex) return sec;
        const target = itemIndex + delta;
        if (target < 0 || target >= sec.items.length) return sec;
        const items = [...sec.items];
        const [moved] = items.splice(itemIndex, 1);
        items.splice(target, 0, moved);
        return { ...sec, items };
      })
    );
  };

  const handleDeleteFormula = (sectionIndex: number, itemIndex: number) => {
    mutateSections((prev) =>
      prev.map((sec, idx) =>
        idx === sectionIndex
          ? { ...sec, items: sec.items.filter((_, i) => i !== itemIndex) }
          : sec
      )
    );
  };

  const handleResetDefaults = () => {
    const defaults = cloneSections(CERMAT_MATH_FORMULAS);
    setSections(defaults);
    setExpandedIds(
      defaults.reduce<Record<string, boolean>>((acc, sec, i) => {
        acc[sec.id] = i === 0;
        return acc;
      }, {})
    );
    setIsDirty(true);
    setConfirmReset(false);
    toast.info('Výchozí vzorce byly načteny do editoru. Pro uložení klikněte na „Uložit vzorce“.');
  };

  const handleSave = async () => {
    const cleaned: CermatFormulaSection[] = sections.map((sec, sIdx) => ({
      id: sec.id.trim() || `sekce-${sIdx + 1}`,
      title: sec.title.trim() || `Sekce ${sIdx + 1}`,
      ...(sec.subtitle?.trim() ? { subtitle: sec.subtitle.trim() } : {}),
      items: sec.items
        .filter((it) => it.label.trim() || it.formula.trim())
        .map((it) => ({
          label: it.label.trim() || 'Vzorec',
          formula: it.formula.trim(),
          ...(it.note?.trim() ? { note: it.note.trim() } : {}),
        })),
    }));

    if (cleaned.length === 0) {
      toast.error('Přidejte alespoň jednu sekci vzorců.');
      return;
    }

    setSaving(true);
    try {
      const saved = await adminSaveCermatFormulas(cleaned);
      setSections(cloneSections(saved));
      setIsDirty(false);
      toast.success('Přehled vzorců byl úspěšně uložen do databáze.');
    } catch (err: unknown) {
      console.error('Failed to save CERMAT formulas:', err);
      const message = err instanceof Error ? err.message : 'Nepodařilo se uložit vzorce.';
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center text-sm font-bold text-gray-500">
        Načítání přehledu matematických vzorců...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header / Sticky Save Bar */}
      <div className="sticky top-2 z-20 bg-white/95 backdrop-blur-sm rounded-2xl border border-gray-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center">
            <BulbYellowIcon size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-gray-800">
                Přehled vzorců (Matematika)
              </h2>
              {isDirty && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                  Neuložené změny
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500">
              {sections.length} sekcí • {sections.reduce((acc, s) => acc + s.items.length, 0)} vzorců • Podpora KaTeX zápisu ($...$)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAddSection}
            className="px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs sm:text-sm font-bold text-gray-700 cursor-pointer"
          >
            + Přidat sekci
          </button>

          {confirmReset ? (
            <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1">
              <span className="text-xs font-bold text-amber-900">Obnovit výchozí?</span>
              <button
                type="button"
                onClick={handleResetDefaults}
                className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 cursor-pointer"
              >
                Ano
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 rounded-lg bg-white border border-gray-200 text-xs font-bold text-gray-600 cursor-pointer"
              >
                Ne
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs sm:text-sm font-bold text-amber-900 cursor-pointer"
            >
              Obnovit výchozí vzorce
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2B44B8] hover:bg-[#223799] disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer"
          >
            <CorrectCyanIcon size={16} />
            <span>{saving ? 'Ukládám...' : 'Uložit vzorce'}</span>
          </button>
        </div>
      </div>

      {/* Sections */}
      {sections.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 flex items-center justify-center mx-auto">
            <MaterialYellowIcon size={24} />
          </div>
          <p className="text-sm font-bold text-gray-700">Žádné sekce vzorců.</p>
          <button
            type="button"
            onClick={handleAddSection}
            className="px-4 py-2 rounded-xl bg-[#2B44B8] text-white text-xs font-bold cursor-pointer"
          >
            + Přidat sekci
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map((section, sIdx) => {
            const isExpanded = expandedIds[section.id] !== false;
            return (
              <div
                key={`${section.id}-${sIdx}`}
                className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-gray-50/80 border-b border-gray-100">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedIds((prev) => ({
                        ...prev,
                        [section.id]: !(prev[section.id] !== false),
                      }))
                    }
                    className="flex items-center gap-2.5 text-left flex-1 min-w-[200px] cursor-pointer"
                  >
                    <span className="w-6 h-6 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-xs font-black text-gray-600 shrink-0">
                      {isExpanded ? '▾' : '▸'}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-black text-gray-800 flex items-center gap-2 flex-wrap">
                        <CermatContentRenderer text={section.title || `Sekce ${sIdx + 1}`} inline />
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                          {section.items.length} vzorců
                        </span>
                      </div>
                      {section.subtitle && (
                        <div className="text-xs text-gray-500 mt-0.5 truncate">
                          <CermatContentRenderer text={section.subtitle} inline />
                        </div>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMoveSection(sIdx, -1)}
                      disabled={sIdx === 0}
                      title="Posunout sekci nahoru"
                      className="px-2 py-1 rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-600 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveSection(sIdx, 1)}
                      disabled={sIdx === sections.length - 1}
                      title="Posunout sekci dolů"
                      className="px-2 py-1 rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-600 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSection(sIdx)}
                      className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      Smazat
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-4 sm:p-5 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          ID sekce
                        </label>
                        <input
                          type="text"
                          value={section.id}
                          onChange={(e) => handleUpdateSection(sIdx, { id: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          Název sekce (podporuje KaTeX)
                        </label>
                        <input
                          type="text"
                          value={section.title}
                          onChange={(e) => handleUpdateSection(sIdx, { title: e.target.value })}
                          placeholder="např. Kruh a kružnice"
                          className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          Podnadpis / vysvětlivka (volitelné)
                        </label>
                        <input
                          type="text"
                          value={section.subtitle || ''}
                          onChange={(e) =>
                            handleUpdateSection(sIdx, { subtitle: e.target.value || undefined })
                          }
                          placeholder="např. $r$ je poloměr, $d = 2r$ je průměr"
                          className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
                        />
                      </div>
                    </div>

                    {/* Formula items */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-gray-700">
                          Položky vzorců v sekci
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAddFormula(sIdx)}
                          className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-bold text-amber-900 cursor-pointer"
                        >
                          + Přidat vzorec
                        </button>
                      </div>

                      {section.items.map((item, iIdx) => (
                        <div
                          key={iIdx}
                          className="rounded-xl border border-gray-200 bg-gray-50/50 p-3.5 space-y-3"
                        >
                          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                            <div className="lg:col-span-4">
                              <label className="block text-[11px] font-bold text-gray-600 mb-1">
                                Název vzorce
                              </label>
                              <input
                                type="text"
                                value={item.label}
                                onChange={(e) =>
                                  handleUpdateFormula(sIdx, iIdx, { label: e.target.value })
                                }
                                placeholder="např. Obsah kruhu"
                                className="w-full px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-sm"
                              />
                            </div>

                            <div className="lg:col-span-4">
                              <label className="block text-[11px] font-bold text-gray-600 mb-1">
                                Vzorec (KaTeX $...$)
                              </label>
                              <input
                                type="text"
                                value={item.formula}
                                onChange={(e) =>
                                  handleUpdateFormula(sIdx, iIdx, { formula: e.target.value })
                                }
                                placeholder="$S = \\pi r^2$"
                                className="w-full px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-sm font-mono"
                              />
                            </div>

                            <div className="lg:col-span-3">
                              <label className="block text-[11px] font-bold text-gray-600 mb-1">
                                Poznámka (volitelné)
                              </label>
                              <input
                                type="text"
                                value={item.note || ''}
                                onChange={(e) =>
                                  handleUpdateFormula(sIdx, iIdx, {
                                    note: e.target.value || undefined,
                                  })
                                }
                                placeholder="Doplňující tip..."
                                className="w-full px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-sm"
                              />
                            </div>

                            <div className="lg:col-span-1 flex items-center justify-end gap-1 lg:pt-5">
                              <button
                                type="button"
                                onClick={() => handleMoveFormula(sIdx, iIdx, -1)}
                                disabled={iIdx === 0}
                                title="Nahoru"
                                className="w-7 h-7 rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-600 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveFormula(sIdx, iIdx, 1)}
                                disabled={iIdx === section.items.length - 1}
                                title="Dolů"
                                className="w-7 h-7 rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-600 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                              >
                                ↓
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteFormula(sIdx, iIdx)}
                                title="Smazat vzorec"
                                className="w-7 h-7 rounded-lg border border-rose-200 bg-rose-50 text-xs font-black text-rose-700 hover:bg-rose-100 cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                          </div>

                          {/* Live KaTeX preview */}
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#FAF6EE] border border-[#E5DDD0] px-3 py-2">
                            <div className="flex items-center gap-2 text-xs text-gray-600">
                              <InfoPinkIcon size={14} />
                              <span className="font-bold text-[#1E1B18]">
                                {item.label || 'Náhled vzorce'}:
                              </span>
                            </div>
                            <div className="text-sm font-medium text-[#1E1B18]">
                              <CermatContentRenderer text={item.formula} inline />
                            </div>
                            {item.note && (
                              <div className="w-full text-xs text-[#5c554e] border-t border-[#E5DDD0]/80 pt-1.5">
                                <CermatContentRenderer text={item.note} inline />
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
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

export default CermatFormulasEditor;
