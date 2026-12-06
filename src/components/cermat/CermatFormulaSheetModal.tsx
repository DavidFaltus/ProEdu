import React from 'react';
import type { CermatFormulaSection } from '../../types/cermat';
import { CERMAT_MATH_FORMULAS } from '../../data/cermatFormulas';
import { BulbYellowIcon, MaterialYellowIcon } from '../common/CustomIcon';
import { MathRenderer } from '../common/MathRenderer';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';

export interface CermatFormulaSheetModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sections?: CermatFormulaSection[];
}

export const CermatFormulaSheetModal: React.FC<CermatFormulaSheetModalProps> = ({
  open,
  onOpenChange,
  sections,
}) => {
  const activeSections =
    Array.isArray(sections) && sections.length > 0 ? sections : CERMAT_MATH_FORMULAS;

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(`cermat-formula-section-${sectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="sm:max-w-3xl max-h-[90dvh] p-0 overflow-hidden bg-[#FAF6EE] border-[#E5DDD0] rounded-2xl flex flex-col"
      >
        {/* Sticky modal header */}
        <div className="bg-white border-b border-[#E8E1D5] px-5 py-4 sm:px-6 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <DialogHeader className="text-left space-y-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2B44B8]/10 text-[#2B44B8] px-2.5 py-0.5 text-xs font-bold">
                  <BulbYellowIcon size={15} />
                  Matematika · JPZ
                </span>
              </div>
              <DialogTitle className="text-xl sm:text-2xl font-extrabold text-[#1E1B18] tracking-tight">
                Přehled vzorců – Matematika
              </DialogTitle>
              <DialogDescription className="text-xs sm:text-sm text-[#5c554e]">
                Oficiální přehled základních vzorců a druhých mocnin pro přijímací zkoušky z matematiky.
              </DialogDescription>
            </DialogHeader>

            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Zavřít přehled vzorců"
              className="shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#E5DDD0] bg-[#FAF6EE] text-[#5c554e] hover:bg-[#F2EDE4] hover:text-[#1E1B18] transition-colors cursor-pointer"
            >
              <span aria-hidden="true" className="text-lg font-bold leading-none">
                ×
              </span>
            </button>
          </div>

          {/* Quick section navigation chips */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {activeSections.map((section) => (
              <button
                key={section.id}
                type="button"
                onClick={() => scrollToSection(section.id)}
                className="inline-flex items-center rounded-lg border border-[#E5DDD0] bg-[#FAF6EE] px-2.5 py-1 text-xs font-semibold text-[#3B352E] hover:border-[#2B44B8]/40 hover:bg-[#2B44B8]/5 hover:text-[#2B44B8] transition-colors cursor-pointer"
              >
                <MathRenderer content={section.title} inline />
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable formula sections */}
        <div className="overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 space-y-5 custom-scrollbar">
          {activeSections.map((section) => {
            const isPowersGrid = section.id === 'powers-11-20';
            return (
              <section
                key={section.id}
                id={`cermat-formula-section-${section.id}`}
                className="rounded-2xl border border-[#E8E1D5] bg-white p-4 sm:p-5 shadow-2xs scroll-mt-4"
              >
                <div className="mb-3 pb-2.5 border-b border-[#F2EDE4]">
                  <h3 className="text-base sm:text-lg font-extrabold text-[#1E1B18] flex items-center gap-2">
                    <MaterialYellowIcon size={18} />
                    <MathRenderer content={section.title} inline />
                  </h3>
                  {section.subtitle && (
                    <p className="mt-1 text-xs sm:text-sm text-[#5c554e]">
                      <MathRenderer content={section.subtitle} inline />
                    </p>
                  )}
                </div>

                {isPowersGrid ? (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {section.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-[#EFE9DE] bg-[#FAF6EE]/70 px-3 py-2.5 text-center font-semibold text-[#1E1B18]"
                      >
                        <MathRenderer content={item.formula} inline />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {section.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-[#EFE9DE] bg-[#FAF6EE]/55 px-3.5 py-3 flex flex-col justify-between gap-1.5"
                      >
                        <span className="text-xs font-bold uppercase tracking-wide text-[#5c554e]">
                          {item.label}
                        </span>
                        <div className="text-base font-semibold text-[#1E1B18] py-0.5 overflow-x-auto">
                          <MathRenderer content={item.formula} inline />
                        </div>
                        {item.note && (
                          <p className="text-xs text-[#6E665E] leading-snug">
                            <MathRenderer content={item.note} inline />
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        {/* Footer */}
        <div className="bg-white border-t border-[#E8E1D5] px-5 py-3 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          <span className="inline-flex items-center gap-1.5 text-xs text-[#6E665E]">
            <BulbYellowIcon size={15} />
            <span>
              Tip: Přehled můžete kdykoli zavřít klávesou{' '}
              <kbd className="px-1.5 py-0.5 rounded border border-[#DDD5C7] bg-[#FAF6EE] font-mono text-[11px] text-[#1E1B18]">
                Esc
              </kbd>
              .
            </span>
          </span>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="inline-flex items-center justify-center rounded-xl bg-[#2B44B8] hover:bg-[#1e339a] text-white text-sm font-bold px-4 py-2 transition-colors cursor-pointer"
          >
            Zavřít přehled
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default CermatFormulaSheetModal;
