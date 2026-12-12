import React, { useRef, useState } from 'react';
import type {
  CermatQuestionEvaluation,
  CermatShortTextField,
  CermatShortTextInputAnswer,
  CermatShortTextInputQuestion,
} from '../../../types/cermat';
import { CorrectCyanIcon, InfoPinkIcon, WrongPinkIcon } from '../../common/CustomIcon';
import { CermatContentRenderer } from '../CermatContentRenderer';
import { CermatMathToolbar, insertMathSnippetAtCursor } from '../CermatMathToolbar';

export interface ShortTextInputQuestionProps {
  question: CermatShortTextInputQuestion;
  answer?: CermatShortTextInputAnswer;
  onChange?: (answer: CermatShortTextInputAnswer) => void;
  evaluation?: CermatQuestionEvaluation;
  showResult?: boolean;
  readOnly?: boolean;
}

function formatAcceptedAnswer(raw: string, mode: 'text' | 'math'): string {
  if (mode !== 'math') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return raw;
  if (trimmed.includes('$')) return trimmed;
  if (/[\\^_{}]/.test(trimmed)) return `$${trimmed}$`;
  return trimmed;
}

export const ShortTextInputQuestion: React.FC<ShortTextInputQuestionProps> = ({
  question,
  answer,
  onChange,
  evaluation,
  showResult = false,
  readOnly = false,
}) => {
  const values = answer?.values ?? {};
  const isDisabled = readOnly || showResult;
  const [activeFieldId, setActiveFieldId] = useState<string>(question.fields[0]?.id ?? '');
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const hasCaseSensitiveField = question.fields.some((f) => Boolean(f.caseSensitive));

  const updateFieldValue = (fieldId: string, nextVal: string) => {
    if (isDisabled || !onChange) return;
    onChange({
      type: 'short_text_input',
      values: {
        ...values,
        [fieldId]: nextVal,
      },
    });
  };

  const handleToolbarInsert = (snippet: string, cursorOffset = 0) => {
    if (isDisabled || !onChange) return;
    const targetId =
      activeFieldId && question.fields.some((f) => f.id === activeFieldId)
        ? activeFieldId
        : question.fields[0]?.id;
    if (!targetId) return;

    const el = inputRefs.current[targetId] ?? null;
    const currentValue = values[targetId] ?? '';
    const { nextValue, nextCursorPos } = insertMathSnippetAtCursor(
      el,
      currentValue,
      snippet,
      cursorOffset
    );

    updateFieldValue(targetId, nextValue);

    requestAnimationFrame(() => {
      const targetEl = inputRefs.current[targetId];
      if (targetEl) {
        targetEl.focus();
        targetEl.setSelectionRange(nextCursorPos, nextCursorPos);
      }
    });
  };

  const renderAcceptedAnswers = (
    field: CermatShortTextField,
    fallbackExpected?: string,
    isFieldCorrect = false
  ) => {
    let list: string[];
    let displayMode: 'text' | 'math' = field.evaluationMode;

    if (question.unorderedSet && fallbackExpected) {
      const matchedField = question.fields.find(
        (f) => f.acceptedAnswers?.[0] === fallbackExpected
      );
      if (matchedField && matchedField.acceptedAnswers.length > 0) {
        list = matchedField.acceptedAnswers;
        displayMode = matchedField.evaluationMode;
      } else {
        list = [fallbackExpected];
      }
    } else {
      list =
        field.acceptedAnswers.length > 0
          ? field.acceptedAnswers
          : fallbackExpected
            ? [fallbackExpected]
            : [];
    }

    if (list.length === 0) return null;

    const labelText = question.unorderedSet
      ? isFieldCorrect
        ? 'Uznaná odpověď:'
        : 'Chybějící správná odpověď:'
      : 'Správná odpověď:';

    return (
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-bold text-[#5c554e]">{labelText}</span>
        {list.map((ans, idx) => (
          <React.Fragment key={`${ans}-${idx}`}>
            <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-bold text-emerald-900">
              {displayMode === 'math' ? (
                <CermatContentRenderer text={formatAcceptedAnswer(ans, 'math')} inline />
              ) : (
                ans
              )}
            </span>
            {idx < list.length - 1 && (
              <span className="text-[#8B8278] font-semibold">nebo</span>
            )}
          </React.Fragment>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Contextual badges */}
      {(hasCaseSensitiveField || question.unorderedSet) && (
        <div className="flex flex-wrap items-center gap-2">
          {hasCaseSensitiveField && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#C29B00]/40 bg-[#F5C400]/15 px-3 py-1.5 text-xs font-bold text-[#625500]">
              <InfoPinkIcon size={15} />
              Záleží na velkých a malých písmenech
            </span>
          )}
          {question.unorderedSet && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E1D5] bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#5c554e]">
              <InfoPinkIcon size={15} />
              Na pořadí odpovědí nezáleží
            </span>
          )}
        </div>
      )}

      {/* Optional math symbol toolbar */}
      {question.showMathToolbar && !isDisabled && (
        <CermatMathToolbar onInsert={handleToolbarInsert} disabled={isDisabled} />
      )}

      {/* Input fields */}
      <div className="space-y-3">
        {question.fields.map((field) => {
          const val = values[field.id] ?? '';
          const subResult = evaluation?.subResults?.[field.id];
          const isCorrect = showResult ? Boolean(subResult?.isCorrect) : false;

          const containerClasses = showResult
            ? isCorrect
              ? 'border-emerald-400 bg-emerald-50/55'
              : 'border-rose-400 bg-rose-50/55'
            : activeFieldId === field.id && !isDisabled
              ? 'border-[#2B44B8]/45 bg-white shadow-2xs'
              : 'border-[#E8E1D5] bg-white';

          return (
            <div
              key={field.id}
              className={`rounded-2xl border-2 p-3.5 sm:p-4 transition-colors space-y-2.5 ${containerClasses}`}
            >
              {(field.subNumber || field.label) && (
                <div className="flex items-start gap-2">
                  {field.subNumber && (
                    <span className="shrink-0 inline-flex items-center justify-center rounded-md bg-[#FAF6EE] border border-[#E5DDD0] px-2 py-0.5 text-xs font-extrabold text-[#2B44B8] mt-0.5">
                      {field.subNumber}
                    </span>
                  )}
                  {field.label && (
                    <label
                      htmlFor={`short-input-${question.id}-${field.id}`}
                      className="text-sm sm:text-base font-semibold text-[#1E1B18] leading-snug"
                    >
                      <CermatContentRenderer text={field.label} inline />
                    </label>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {field.prefix && (
                  <span className="text-sm sm:text-base font-semibold text-[#3B352E] shrink-0">
                    <CermatContentRenderer text={field.prefix} inline />
                  </span>
                )}

                <div className="relative flex-1 min-w-[180px]">
                  <input
                    ref={(node) => {
                      inputRefs.current[field.id] = node;
                    }}
                    id={`short-input-${question.id}-${field.id}`}
                    type="text"
                    value={val}
                    disabled={isDisabled}
                    autoComplete="off"
                    spellCheck={field.evaluationMode === 'text'}
                    placeholder={field.placeholder ?? 'Napište odpověď...'}
                    onFocus={() => setActiveFieldId(field.id)}
                    onChange={(e) => updateFieldValue(field.id, e.target.value)}
                    className={`w-full h-11 rounded-xl border-2 px-3.5 pr-10 text-sm sm:text-base font-semibold text-[#1E1B18] placeholder:text-[#9E958C] placeholder:font-normal transition-all focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/20 ${
                      showResult
                        ? isCorrect
                          ? 'border-emerald-500 bg-white text-emerald-900'
                          : 'border-rose-500 bg-white text-rose-900'
                        : 'border-[#DDD5C7] bg-[#FAF6EE]/40 focus:border-[#2B44B8] focus:bg-white'
                    } disabled:opacity-95`}
                  />

                  {showResult && (
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                      {isCorrect ? (
                        <CorrectCyanIcon size={18} />
                      ) : (
                        <WrongPinkIcon size={18} />
                      )}
                    </span>
                  )}
                </div>

                {field.suffix && (
                  <span className="inline-flex items-center rounded-lg border border-[#E5DDD0] bg-[#FAF6EE] px-2.5 py-2 text-sm font-bold text-[#3B352E] shrink-0">
                    <CermatContentRenderer text={field.suffix} inline />
                  </span>
                )}
              </div>

              {showResult && (
                <div className="pt-1">
                  {renderAcceptedAnswers(field, subResult?.expectedValue, isCorrect)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Unordered set complete answer key summary */}
      {showResult && question.unorderedSet && question.fields.length > 1 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/55 px-3.5 py-2.5 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-extrabold text-emerald-900">
            Všechny správné odpovědi (v libovolném pořadí):
          </span>
          {question.fields
            .map((f) => ({
              label: f.acceptedAnswers?.[0] || '',
              mode: f.evaluationMode,
              id: f.id,
            }))
            .filter((item) => item.label.length > 0)
            .map((item, idx) => (
              <span
                key={`${item.id}-${idx}`}
                className="inline-flex items-center rounded-md border border-emerald-300 bg-white px-2 py-0.5 font-bold text-emerald-900"
              >
                {item.mode === 'math' ? (
                  <CermatContentRenderer text={formatAcceptedAnswer(item.label, 'math')} inline />
                ) : (
                  item.label
                )}
              </span>
            ))}
        </div>
      )}
    </div>
  );
};

export default ShortTextInputQuestion;
