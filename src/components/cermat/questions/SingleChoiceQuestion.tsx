import React from 'react';
import type {
  CermatQuestionEvaluation,
  CermatSingleChoiceAnswer,
  CermatSingleChoiceQuestion,
} from '../../../types/cermat';
import { CorrectCyanIcon, WrongPinkIcon } from '../../common/CustomIcon';
import { CermatContentRenderer } from '../CermatContentRenderer';

export interface SingleChoiceQuestionProps {
  question: CermatSingleChoiceQuestion;
  answer?: CermatSingleChoiceAnswer;
  onChange?: (answer: CermatSingleChoiceAnswer) => void;
  evaluation?: CermatQuestionEvaluation;
  showResult?: boolean;
  readOnly?: boolean;
}

export const SingleChoiceQuestion: React.FC<SingleChoiceQuestionProps> = ({
  question,
  answer,
  onChange,
  showResult = false,
  readOnly = false,
}) => {
  const selectedKey = answer?.selectedKey?.toUpperCase() ?? null;
  const correctKey = question.correctKey.toUpperCase();
  const isDisabled = readOnly || showResult;

  const handleSelect = (key: string) => {
    if (isDisabled || !onChange) return;
    onChange({
      type: 'single_choice',
      selectedKey: key,
    });
  };

  return (
    <div
      role="radiogroup"
      aria-label={`Možnosti k úloze ${question.displayNumber}`}
      className="space-y-2.5"
    >
      {question.options.map((opt) => {
        const optKey = opt.key.toUpperCase();
        const isSelected = selectedKey === optKey;
        const isCorrectOption = optKey === correctKey;

        let cardClasses =
          'border-[#E8E1D5] bg-white hover:border-[#2B44B8]/45 hover:bg-[#FAF6EE]/70';
        let badgeClasses = 'bg-[#FAF6EE] border-[#E2D9CB] text-[#3B352E]';

        if (showResult) {
          if (isCorrectOption) {
            cardClasses = 'border-emerald-500 bg-emerald-50/85 shadow-xs';
            badgeClasses = 'bg-emerald-600 border-emerald-600 text-white';
          } else if (isSelected && !isCorrectOption) {
            cardClasses = 'border-rose-500 bg-rose-50/85 shadow-xs';
            badgeClasses = 'bg-rose-600 border-rose-600 text-white';
          } else {
            cardClasses = 'border-[#EFE9DE] bg-[#FAF6EE]/40 opacity-75';
            badgeClasses = 'bg-[#F2EDE4] border-[#E5DDD0] text-[#7A7168]';
          }
        } else if (isSelected) {
          cardClasses =
            'border-[#2B44B8] bg-[#2B44B8]/[0.06] ring-2 ring-[#2B44B8]/15 shadow-xs';
          badgeClasses = 'bg-[#2B44B8] border-[#2B44B8] text-white';
        }

        return (
          <button
            key={opt.key}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={isDisabled}
            onClick={() => handleSelect(opt.key)}
            className={`w-full text-left rounded-xl border-2 p-3.5 sm:p-4 transition-all flex items-start gap-3.5 ${cardClasses} ${
              isDisabled ? 'cursor-default' : 'cursor-pointer active:scale-[0.995]'
            }`}
          >
            <span
              className={`shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-lg border text-sm font-extrabold transition-colors ${badgeClasses}`}
            >
              {opt.key}
            </span>

            <div className="flex-1 min-w-0 pt-0.5 text-sm sm:text-base text-[#1E1B18]">
              <CermatContentRenderer text={opt.text} inline />
            </div>

            {showResult && isCorrectOption && (
              <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-1 text-xs font-bold">
                <CorrectCyanIcon size={15} />
                <span className="hidden sm:inline">Správně</span>
              </span>
            )}

            {showResult && isSelected && !isCorrectOption && (
              <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2.5 py-1 text-xs font-bold">
                <WrongPinkIcon size={15} />
                <span className="hidden sm:inline">Vaše volba</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

export default SingleChoiceQuestion;
