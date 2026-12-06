import React, { useRef, useState } from 'react';
import type {
  CermatOpenMathStepByStepAnswer,
  CermatOpenMathStepByStepQuestion,
  CermatQuestionEvaluation,
} from '../../../types/cermat';
import {
  BrainPinkIcon,
  BubbleYellowIcon,
  CorrectCyanIcon,
  WrongPinkIcon,
} from '../../common/CustomIcon';
import { CermatContentRenderer } from '../CermatContentRenderer';
import { CermatMathToolbar, insertMathSnippetAtCursor } from '../CermatMathToolbar';

export interface OpenMathStepByStepQuestionProps {
  question: CermatOpenMathStepByStepQuestion;
  answer?: CermatOpenMathStepByStepAnswer;
  onChange?: (answer: CermatOpenMathStepByStepAnswer) => void;
  evaluation?: CermatQuestionEvaluation;
  showResult?: boolean;
  readOnly?: boolean;
}

type FocusTarget =
  | { kind: 'result'; id: string }
  | { kind: 'intermediate'; id: string }
  | { kind: 'notes' };

function formatMathExpected(raw: string, mode: 'math' | 'text' = 'math'): string {
  if (mode === 'text') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return raw;
  if (trimmed.includes('$')) return trimmed;
  if (/[\\^_{}]/.test(trimmed)) return `$${trimmed}$`;
  return trimmed;
}

export const OpenMathStepByStepQuestion: React.FC<OpenMathStepByStepQuestionProps> = ({
  question,
  answer,
  onChange,
  evaluation,
  showResult = false,
  readOnly = false,
}) => {
  const results = answer?.results ?? {};
  const intermediate = answer?.intermediate ?? {};
  const notes = answer?.notes ?? '';
  const isDisabled = readOnly || showResult;

  const [focusTarget, setFocusTarget] = useState<FocusTarget>(() =>
    question.resultFields[0]
      ? { kind: 'result', id: question.resultFields[0].id }
      : { kind: 'notes' }
  );

  const resultInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const intermediateInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const notesRef = useRef<HTMLTextAreaElement | null>(null);

  const emitAnswer = (patch: Partial<CermatOpenMathStepByStepAnswer>) => {
    if (isDisabled || !onChange) return;
    onChange({
      type: 'open_math_step_by_step',
      results,
      intermediate,
      notes,
      ...patch,
    });
  };

  const handleToolbarInsert = (snippet: string, cursorOffset = 0) => {
    if (isDisabled || !onChange) return;

    if (focusTarget.kind === 'notes') {
      const el = notesRef.current;
      const { nextValue, nextCursorPos } = insertMathSnippetAtCursor(
        el,
        notes,
        snippet,
        cursorOffset
      );
      emitAnswer({ notes: nextValue });
      requestAnimationFrame(() => {
        if (notesRef.current) {
          notesRef.current.focus();
          notesRef.current.setSelectionRange(nextCursorPos, nextCursorPos);
        }
      });
      return;
    }

    if (focusTarget.kind === 'intermediate') {
      const id = focusTarget.id;
      const el = intermediateInputRefs.current[id] ?? null;
      const currentVal = intermediate[id] ?? '';
      const { nextValue, nextCursorPos } = insertMathSnippetAtCursor(
        el,
        currentVal,
        snippet,
        cursorOffset
      );
      emitAnswer({ intermediate: { ...intermediate, [id]: nextValue } });
      requestAnimationFrame(() => {
        const node = intermediateInputRefs.current[id];
        if (node) {
          node.focus();
          node.setSelectionRange(nextCursorPos, nextCursorPos);
        }
      });
      return;
    }

    const targetId =
      question.resultFields.some((f) => f.id === focusTarget.id)
        ? focusTarget.id
        : question.resultFields[0]?.id;
    if (!targetId) return;

    const el = resultInputRefs.current[targetId] ?? null;
    const currentVal = results[targetId] ?? '';
    const { nextValue, nextCursorPos } = insertMathSnippetAtCursor(
      el,
      currentVal,
      snippet,
      cursorOffset
    );
    emitAnswer({ results: { ...results, [targetId]: nextValue } });
    requestAnimationFrame(() => {
      const node = resultInputRefs.current[targetId];
      if (node) {
        node.focus();
        node.setSelectionRange(nextCursorPos, nextCursorPos);
      }
    });
  };

  const hasIntermediate =
    Array.isArray(question.intermediateChecks) && question.intermediateChecks.length > 0;
  const showNotesWorkspace = question.allowNotesWorkspace !== false;

  return (
    <div className="space-y-4">
      {/* Integrated math toolbar */}
      {!isDisabled && (
        <CermatMathToolbar onInsert={handleToolbarInsert} disabled={isDisabled} />
      )}

      {/* Optional intermediate check fields */}
      {hasIntermediate && (
        <div className="rounded-2xl border border-[#E8E1D5] bg-[#FAF6EE]/70 p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#5c554e]">
            <BrainPinkIcon size={16} />
            <span>Mezivýpočty (kontrola dílčích kroků)</span>
          </div>

          <div className="space-y-2.5">
            {question.intermediateChecks!.map((check) => {
              const val = intermediate[check.id] ?? '';
              const subResult = evaluation?.subResults?.[check.id];
              const isCorrect = showResult ? Boolean(subResult?.isCorrect) : false;

              return (
                <div
                  key={check.id}
                  className={`rounded-xl border-2 p-3 transition-colors space-y-2 ${
                    showResult
                      ? isCorrect
                        ? 'border-emerald-400 bg-emerald-50/70'
                        : 'border-rose-300 bg-rose-50/60'
                      : 'border-[#E5DDD0] bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`open-inter-${question.id}-${check.id}`}
                      className="text-sm font-semibold text-[#1E1B18]"
                    >
                      <CermatContentRenderer text={check.label} inline />
                    </label>
                    <span className="inline-flex items-center rounded-full bg-[#2B44B8]/10 text-[#2B44B8] px-2 py-0.5 text-[11px] font-bold">
                      +{check.points} b.
                    </span>
                  </div>

                  <div className="relative">
                    <input
                      ref={(node) => {
                        intermediateInputRefs.current[check.id] = node;
                      }}
                      id={`open-inter-${question.id}-${check.id}`}
                      type="text"
                      value={val}
                      disabled={isDisabled}
                      autoComplete="off"
                      placeholder="Zapište mezivýsledek..."
                      onFocus={() => setFocusTarget({ kind: 'intermediate', id: check.id })}
                      onChange={(e) =>
                        emitAnswer({
                          intermediate: { ...intermediate, [check.id]: e.target.value },
                        })
                      }
                      className={`w-full h-10 rounded-xl border-2 px-3 pr-9 text-sm font-semibold text-[#1E1B18] placeholder:text-[#9E958C] placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/20 ${
                        showResult
                          ? isCorrect
                            ? 'border-emerald-500 bg-white text-emerald-900'
                            : 'border-rose-400 bg-white text-rose-900'
                          : 'border-[#DDD5C7] bg-[#FAF6EE]/40 focus:border-[#2B44B8] focus:bg-white'
                      }`}
                    />
                    {showResult && (
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2">
                        {isCorrect ? (
                          <CorrectCyanIcon size={16} />
                        ) : (
                          <WrongPinkIcon size={16} />
                        )}
                      </span>
                    )}
                  </div>

                  {showResult && check.acceptedAnswers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-bold text-[#5c554e]">Očekávaný mezivýsledek:</span>
                      <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-bold text-emerald-900">
                        <CermatContentRenderer
                          text={formatMathExpected(check.acceptedAnswers[0], 'math')}
                          inline
                        />
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Final result input fields */}
      <div className="rounded-2xl border-2 border-[#E8E1D5] bg-white p-4 space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wider text-[#2B44B8]">
          Výsledné hodnoty
        </div>

        <div className="space-y-3">
          {question.resultFields.map((field) => {
            const val = results[field.id] ?? '';
            const subResult = evaluation?.subResults?.[field.id];
            const isCorrect = showResult ? Boolean(subResult?.isCorrect) : false;
            const evalMode = field.evaluationMode ?? 'math';

            return (
              <div
                key={field.id}
                className={`rounded-xl border-2 p-3 sm:p-3.5 transition-colors space-y-2 ${
                  showResult
                    ? isCorrect
                      ? 'border-emerald-400 bg-emerald-50/60'
                      : 'border-rose-400 bg-rose-50/60'
                    : 'border-[#EFE9DE] bg-[#FAF6EE]/45'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                  <label
                    htmlFor={`open-result-${question.id}-${field.id}`}
                    className="text-sm sm:text-base font-bold text-[#1E1B18] sm:min-w-[110px]"
                  >
                    <CermatContentRenderer text={field.label} inline />
                  </label>

                  <div className="flex items-center gap-2 flex-1">
                    <div className="relative flex-1">
                      <input
                        ref={(node) => {
                          resultInputRefs.current[field.id] = node;
                        }}
                        id={`open-result-${question.id}-${field.id}`}
                        type="text"
                        value={val}
                        disabled={isDisabled}
                        autoComplete="off"
                        placeholder="Zadejte výsledek..."
                        onFocus={() => setFocusTarget({ kind: 'result', id: field.id })}
                        onChange={(e) =>
                          emitAnswer({
                            results: { ...results, [field.id]: e.target.value },
                          })
                        }
                        className={`w-full h-11 rounded-xl border-2 px-3.5 pr-10 text-sm sm:text-base font-bold text-[#1E1B18] placeholder:text-[#9E958C] placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/20 ${
                          showResult
                            ? isCorrect
                              ? 'border-emerald-500 bg-white text-emerald-900'
                              : 'border-rose-500 bg-white text-rose-900'
                            : 'border-[#DDD5C7] bg-white focus:border-[#2B44B8]'
                        }`}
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

                    {field.unit && (
                      <span className="inline-flex items-center rounded-xl border border-[#E5DDD0] bg-white px-3 py-2.5 text-sm font-bold text-[#3B352E] shrink-0">
                        <CermatContentRenderer text={field.unit} inline />
                      </span>
                    )}
                  </div>
                </div>

                {showResult && field.acceptedAnswers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs pt-0.5">
                    <span className="font-bold text-[#5c554e]">Správný výsledek:</span>
                    {field.acceptedAnswers.map((ans, idx) => (
                      <React.Fragment key={`${ans}-${idx}`}>
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-bold text-emerald-900">
                          <CermatContentRenderer
                            text={formatMathExpected(ans, evalMode)}
                            inline
                          />
                          {field.unit && (
                            <span className="text-emerald-700 font-semibold">
                              <CermatContentRenderer text={field.unit} inline />
                            </span>
                          )}
                        </span>
                        {idx < field.acceptedAnswers.length - 1 && (
                          <span className="text-[#8B8278] font-semibold">nebo</span>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Dedicated notes / step-by-step workspace */}
      {showNotesWorkspace && (
        <div className="rounded-2xl border border-[#E8E1D5] bg-[#FAF6EE]/65 p-3.5 sm:p-4 space-y-2">
          <label
            htmlFor={`open-notes-${question.id}`}
            className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#3B352E]"
          >
            <BubbleYellowIcon size={16} />
            <span>Pracovní plocha pro postup a poznámky (nepovinné)</span>
          </label>
          <textarea
            ref={notesRef}
            id={`open-notes-${question.id}`}
            rows={4}
            value={notes}
            disabled={isDisabled}
            placeholder="Sem si můžete psát mezivýpočty, úpravy rovnic nebo poznámky k postupu..."
            onFocus={() => setFocusTarget({ kind: 'notes' })}
            onChange={(e) => emitAnswer({ notes: e.target.value })}
            className="w-full rounded-xl border border-[#DDD5C7] bg-white px-3.5 py-2.5 text-sm text-[#1E1B18] font-mono leading-relaxed placeholder:font-sans placeholder:text-[#9E958C] focus:outline-none focus:border-[#2B44B8] focus:ring-2 focus:ring-[#2B44B8]/15 disabled:opacity-85 resize-y"
          />
        </div>
      )}
    </div>
  );
};

export default OpenMathStepByStepQuestion;
