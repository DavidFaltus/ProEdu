import React, { useMemo } from 'react';
import type {
  CermatMatchingAnswer,
  CermatMatchingQuestion,
  CermatQuestionEvaluation,
} from '../../../types/cermat';
import { CorrectCyanIcon, InfoPinkIcon, WrongPinkIcon } from '../../common/CustomIcon';
import { CermatContentRenderer } from '../CermatContentRenderer';

export interface MatchingQuestionProps {
  question: CermatMatchingQuestion;
  answer?: CermatMatchingAnswer;
  onChange?: (answer: CermatMatchingAnswer) => void;
  evaluation?: CermatQuestionEvaluation;
  showResult?: boolean;
  readOnly?: boolean;
}

export const MatchingQuestion: React.FC<MatchingQuestionProps> = ({
  question,
  answer,
  onChange,
  evaluation,
  showResult = false,
  readOnly = false,
}) => {
  const matches = answer?.matches ?? {};
  const isDisabled = readOnly || showResult;

  // Map each used choice key -> list of subNumbers using it (for visual indicators & uniqueness)
  const usageByChoice = useMemo(() => {
    const map = new Map<string, { itemId: string; subNumber: string }[]>();
    for (const item of question.items) {
      const chosen = matches[item.id]?.trim().toUpperCase();
      if (!chosen) continue;
      const list = map.get(chosen) ?? [];
      list.push({ itemId: item.id, subNumber: item.subNumber });
      map.set(chosen, list);
    }
    return map;
  }, [matches, question.items]);

  const handleAssign = (itemId: string, nextKey: string | null) => {
    if (isDisabled || !onChange) return;
    const normalizedKey = nextKey ? nextKey.trim().toUpperCase() : null;

    // Enforce unique choice assignment when duplicates are disallowed
    if (!question.allowDuplicateChoices && normalizedKey) {
      const usedElsewhere = question.items.some(
        (other) =>
          other.id !== itemId &&
          (matches[other.id]?.trim().toUpperCase() ?? '') === normalizedKey
      );
      if (usedElsewhere) {
        return;
      }
    }

    onChange({
      type: 'matching',
      matches: {
        ...matches,
        [itemId]: normalizedKey,
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Uniqueness rule badge */}
      <div className="inline-flex items-center gap-2 rounded-xl border border-[#E8E1D5] bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#5c554e]">
        <InfoPinkIcon size={15} />
        <span>
          {question.allowDuplicateChoices
            ? 'Možnosti se mohou opakovat'
            : 'Každou možnost lze použít nejvýše jednou'}
        </span>
      </div>

      {/* Choices bank */}
      <div className="rounded-2xl border border-[#E8E1D5] bg-[#FAF6EE]/75 p-3.5 sm:p-4 space-y-2.5">
        <div className="text-xs font-bold uppercase tracking-wider text-[#5c554e]">
          Nabídka možností
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {question.choices.map((choice) => {
            const choiceKey = choice.key.toUpperCase();
            const usedBy = usageByChoice.get(choiceKey) ?? [];
            const isUsedLocked = !question.allowDuplicateChoices && usedBy.length > 0;

            return (
              <div
                key={choice.key}
                className={`rounded-xl border px-3 py-2.5 flex items-start gap-2.5 transition-all ${
                  isUsedLocked && !showResult
                    ? 'border-[#E5DDD0] bg-[#F2EDE4]/70 opacity-65'
                    : 'border-[#E8E1D5] bg-white'
                }`}
              >
                <span
                  className={`shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-extrabold ${
                    isUsedLocked && !showResult
                      ? 'bg-[#DDD5C7] text-[#5c554e]'
                      : 'bg-[#2B44B8]/10 text-[#2B44B8]'
                  }`}
                >
                  {choice.key}
                </span>
                <div className="flex-1 min-w-0 text-sm text-[#1E1B18] pt-0.5">
                  <CermatContentRenderer text={choice.text} inline />
                  {isUsedLocked && !showResult && (
                    <span className="ml-2 inline-flex items-center rounded-full bg-[#E8E1D5] px-2 py-0.5 text-[11px] font-bold text-[#5c554e]">
                      Použito u {usedBy.map((u) => u.subNumber).join(', ')}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Subquestions list */}
      <div className="space-y-3">
        {question.items.map((item) => {
          const selectedKey = matches[item.id]?.trim().toUpperCase() ?? '';
          const expectedKey = item.correctChoiceKey.trim().toUpperCase();
          const subResult = evaluation?.subResults?.[item.id];
          const isCorrect = showResult
            ? (subResult?.isCorrect ?? (selectedKey !== '' && selectedKey === expectedKey))
            : false;

          const cardStyle = showResult
            ? isCorrect
              ? 'border-emerald-400 bg-emerald-50/60'
              : 'border-rose-400 bg-rose-50/60'
            : selectedKey
              ? 'border-[#2B44B8]/40 bg-white'
              : 'border-[#E8E1D5] bg-white';

          return (
            <div
              key={item.id}
              className={`rounded-2xl border-2 p-3.5 sm:p-4 transition-colors space-y-3 ${cardStyle}`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <span className="shrink-0 inline-flex items-center justify-center rounded-md bg-[#FAF6EE] border border-[#E5DDD0] px-2 py-0.5 text-xs font-extrabold text-[#2B44B8] mt-0.5">
                    {item.subNumber}
                  </span>
                  <div className="text-sm sm:text-base text-[#1E1B18] leading-relaxed">
                    <CermatContentRenderer text={item.prompt} inline />
                  </div>
                </div>

                {/* Dropdown selector */}
                <div className="flex items-center gap-2 pl-9 sm:pl-0 shrink-0">
                  <label htmlFor={`matching-${question.id}-${item.id}`} className="sr-only">
                    Výběr možnosti pro podúlohu {item.subNumber}
                  </label>
                  <select
                    id={`matching-${question.id}-${item.id}`}
                    value={selectedKey}
                    disabled={isDisabled}
                    onChange={(e) => handleAssign(item.id, e.target.value || null)}
                    className={`h-10 min-w-[136px] rounded-xl border-2 px-3 text-sm font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/25 ${
                      showResult
                        ? isCorrect
                          ? 'border-emerald-500 bg-white text-emerald-800'
                          : 'border-rose-500 bg-white text-rose-800'
                        : selectedKey
                          ? 'border-[#2B44B8] bg-[#2B44B8]/5 text-[#2B44B8]'
                          : 'border-[#E2D9CB] bg-[#FAF6EE]/60 text-[#3B352E]'
                    } disabled:opacity-90`}
                  >
                    <option value="">— Vyberte —</option>
                    {question.choices.map((choice) => {
                      const cKey = choice.key.toUpperCase();
                      const usedByOther =
                        !question.allowDuplicateChoices &&
                        (usageByChoice.get(cKey) ?? []).some((u) => u.itemId !== item.id);
                      return (
                        <option key={choice.key} value={cKey} disabled={usedByOther}>
                          {choice.key}
                          {usedByOther ? ' (použito)' : ''}
                        </option>
                      );
                    })}
                  </select>

                  {showResult && (
                    <div className="shrink-0">
                      {isCorrect ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-1 text-xs font-bold">
                          <CorrectCyanIcon size={15} />
                          Správně
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2.5 py-1 text-xs font-bold">
                          <WrongPinkIcon size={15} />
                          Správně: {expectedKey}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Quick-pick option chips (hidden in readOnly/showResult mode to keep result view clean) */}
              {!isDisabled && (
                <div className="flex flex-wrap items-center gap-1.5 pl-9">
                  <span className="text-[11px] font-semibold text-[#6E665E] mr-1">
                    Rychlá volba:
                  </span>
                  {question.choices.map((choice) => {
                    const cKey = choice.key.toUpperCase();
                    const isSelected = selectedKey === cKey;
                    const usedByOther =
                      !question.allowDuplicateChoices &&
                      (usageByChoice.get(cKey) ?? []).some((u) => u.itemId !== item.id);

                    return (
                      <button
                        key={choice.key}
                        type="button"
                        disabled={usedByOther}
                        aria-pressed={isSelected}
                        onClick={() => handleAssign(item.id, isSelected ? null : cKey)}
                        className={`min-w-[34px] h-8 px-2.5 rounded-lg border text-xs font-extrabold transition-all ${
                          isSelected
                            ? 'border-[#2B44B8] bg-[#2B44B8] text-white shadow-2xs'
                            : usedByOther
                              ? 'border-[#ECE5D9] bg-[#F2EDE4] text-[#9E958C] line-through cursor-not-allowed'
                              : 'border-[#E2D9CB] bg-[#FAF6EE]/60 text-[#3B352E] hover:border-[#2B44B8]/50 hover:bg-white cursor-pointer'
                        }`}
                      >
                        {choice.key}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default MatchingQuestion;
