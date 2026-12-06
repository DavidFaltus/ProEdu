import React, { useMemo } from 'react';
import type {
  CermatQuestionEvaluation,
  CermatTrueFalseGroupAnswer,
  CermatTrueFalseGroupQuestion,
} from '../../../types/cermat';
import { CorrectCyanIcon, InfoPinkIcon, WrongPinkIcon } from '../../common/CustomIcon';
import { CermatContentRenderer } from '../CermatContentRenderer';

export interface TrueFalseGroupQuestionProps {
  question: CermatTrueFalseGroupQuestion;
  answer?: CermatTrueFalseGroupAnswer;
  onChange?: (answer: CermatTrueFalseGroupAnswer) => void;
  evaluation?: CermatQuestionEvaluation;
  showResult?: boolean;
  readOnly?: boolean;
}

function formatScoringRuleHint(pointsByCorrectCount: Record<number, number>): string {
  const entries = Object.entries(pointsByCorrectCount)
    .map(([count, pts]) => ({ count: Number(count), pts: Number(pts) }))
    .filter((e) => Number.isFinite(e.count) && Number.isFinite(e.pts) && e.pts > 0)
    .sort((a, b) => b.count - a.count);

  if (entries.length === 0) return '';
  return entries.map((e) => `${e.count} správně = ${e.pts} b.`).join(', ');
}

export const TrueFalseGroupQuestion: React.FC<TrueFalseGroupQuestionProps> = ({
  question,
  answer,
  onChange,
  evaluation,
  showResult = false,
  readOnly = false,
}) => {
  const values = answer?.values ?? {};
  const isDisabled = readOnly || showResult;

  const scoringHint = useMemo(
    () => formatScoringRuleHint(question.scoringRules.pointsByCorrectCount),
    [question.scoringRules.pointsByCorrectCount]
  );

  const handleToggle = (statementId: string, nextValue: boolean) => {
    if (isDisabled || !onChange) return;
    onChange({
      type: 'true_false_group',
      values: {
        ...values,
        [statementId]: nextValue,
      },
    });
  };

  return (
    <div className="space-y-3">
      {scoringHint && (
        <div className="inline-flex items-center gap-2 rounded-xl border border-[#E8E1D5] bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#5c554e]">
          <InfoPinkIcon size={15} />
          <span>Bodování: {scoringHint}</span>
        </div>
      )}

      <div className="rounded-2xl border border-[#E8E1D5] bg-white overflow-hidden">
        {/* Desktop table header */}
        <div className="hidden sm:grid sm:grid-cols-[1fr_auto] items-center gap-4 bg-[#FAF6EE] border-b border-[#E8E1D5] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#5c554e]">
          <span>Tvrzení</span>
          <div className="flex items-center gap-2 pr-1">
            <span className="w-14 text-center">ANO</span>
            <span className="w-14 text-center">NE</span>
            {showResult && <span className="w-24 text-right">Výsledek</span>}
          </div>
        </div>

        <div className="divide-y divide-[#F0E9DD]">
          {question.statements.map((stmt) => {
            const currentVal = values[stmt.id];
            const isAnswered = typeof currentVal === 'boolean';
            const subResult = evaluation?.subResults?.[stmt.id];
            const isCorrect = showResult
              ? (subResult?.isCorrect ?? (isAnswered && currentVal === stmt.correct))
              : false;
            const expectedLabel = stmt.correct ? 'A' : 'N';

            const rowTint = showResult
              ? isCorrect
                ? 'bg-emerald-50/45'
                : 'bg-rose-50/45'
              : 'bg-white';

            return (
              <div
                key={stmt.id}
                className={`p-3.5 sm:px-4 sm:py-3.5 flex flex-col sm:grid sm:grid-cols-[1fr_auto] sm:items-center gap-3 sm:gap-4 transition-colors ${rowTint}`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="shrink-0 inline-flex items-center justify-center rounded-md bg-[#FAF6EE] border border-[#E5DDD0] px-2 py-0.5 text-xs font-extrabold text-[#2B44B8] mt-0.5">
                    {stmt.subNumber}
                  </span>
                  <div className="text-sm sm:text-base text-[#1E1B18] leading-relaxed">
                    <CermatContentRenderer text={stmt.text} inline />
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 pl-9 sm:pl-0">
                  <div
                    role="radiogroup"
                    aria-label={`Tvrzení ${stmt.subNumber}`}
                    className="flex items-center gap-2"
                  >
                    {/* A (Ano) button */}
                    <button
                      type="button"
                      role="radio"
                      aria-checked={currentVal === true}
                      aria-label={`${stmt.subNumber} – Ano`}
                      disabled={isDisabled}
                      onClick={() => handleToggle(stmt.id, true)}
                      className={`w-14 h-10 rounded-xl border-2 font-extrabold text-sm transition-all flex items-center justify-center ${
                        currentVal === true
                          ? showResult
                            ? stmt.correct
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-rose-600 bg-rose-600 text-white'
                            : 'border-[#2B44B8] bg-[#2B44B8] text-white shadow-xs'
                          : showResult && stmt.correct
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                            : 'border-[#E2D9CB] bg-[#FAF6EE]/60 text-[#3B352E] hover:border-[#2B44B8]/50 hover:bg-white'
                      } ${isDisabled ? 'cursor-default' : 'cursor-pointer active:scale-95'}`}
                    >
                      A
                    </button>

                    {/* N (Ne) button */}
                    <button
                      type="button"
                      role="radio"
                      aria-checked={currentVal === false}
                      aria-label={`${stmt.subNumber} – Ne`}
                      disabled={isDisabled}
                      onClick={() => handleToggle(stmt.id, false)}
                      className={`w-14 h-10 rounded-xl border-2 font-extrabold text-sm transition-all flex items-center justify-center ${
                        currentVal === false
                          ? showResult
                            ? !stmt.correct
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-rose-600 bg-rose-600 text-white'
                            : 'border-[#B80053] bg-[#B80053] text-white shadow-xs'
                          : showResult && !stmt.correct
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                            : 'border-[#E2D9CB] bg-[#FAF6EE]/60 text-[#3B352E] hover:border-[#B80053]/50 hover:bg-white'
                      } ${isDisabled ? 'cursor-default' : 'cursor-pointer active:scale-95'}`}
                    >
                      N
                    </button>
                  </div>

                  {showResult && (
                    <div className="w-24 flex items-center justify-end gap-1.5 shrink-0">
                      {isCorrect ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                          <CorrectCyanIcon size={16} />
                          Správně
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
                          <WrongPinkIcon size={16} />
                          Správně: {expectedLabel}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default TrueFalseGroupQuestion;
