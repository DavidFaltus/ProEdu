import React, { useMemo, useState } from 'react';
import type {
  CermatOrderingAnswer,
  CermatOrderingQuestion,
  CermatQuestionEvaluation,
} from '../../../types/cermat';
import { CorrectCyanIcon, InfoPinkIcon, WrongPinkIcon } from '../../common/CustomIcon';
import { CermatContentRenderer } from '../CermatContentRenderer';

export interface OrderingQuestionProps {
  question: CermatOrderingQuestion;
  answer?: CermatOrderingAnswer;
  onChange?: (answer: CermatOrderingAnswer) => void;
  evaluation?: CermatQuestionEvaluation;
  showResult?: boolean;
  readOnly?: boolean;
}

export const OrderingQuestion: React.FC<OrderingQuestionProps> = ({
  question,
  answer,
  onChange,
  evaluation,
  showResult = false,
  readOnly = false,
}) => {
  const isDisabled = readOnly || showResult;
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);

  const blockMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const block of question.blocks) {
      map.set(block.key.toUpperCase(), block.text);
    }
    return map;
  }, [question.blocks]);

  const currentOrder = useMemo(() => {
    const defaultKeys = question.blocks.map((b) => b.key.toUpperCase());
    if (!answer?.order || answer.order.length === 0) {
      return defaultKeys;
    }
    const normalized = answer.order
      .map((k) => k.trim().toUpperCase())
      .filter((k) => blockMap.has(k));
    const seen = new Set(normalized);
    const missing = defaultKeys.filter((k) => !seen.has(k));
    return [...normalized, ...missing];
  }, [answer?.order, question.blocks, blockMap]);

  const hasSavedOrder = Array.isArray(answer?.order) && answer.order.length > 0;
  const correctOrder = useMemo(
    () => question.correctOrder.map((k) => k.trim().toUpperCase()),
    [question.correctOrder]
  );

  const commitOrder = (nextOrder: string[]) => {
    if (isDisabled || !onChange) return;
    onChange({
      type: 'ordering',
      order: nextOrder,
    });
  };

  const moveItem = (fromIndex: number, toIndex: number) => {
    if (
      isDisabled ||
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= currentOrder.length ||
      toIndex >= currentOrder.length
    ) {
      return;
    }
    const next = [...currentOrder];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    commitOrder(next);
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, idx: number) => {
    if (isDisabled) return;
    setDragIndex(idx);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>, idx: number) => {
    if (isDisabled) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropTargetIndex !== idx) {
      setDropTargetIndex(idx);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>, targetIdx: number) => {
    if (isDisabled) return;
    e.preventDefault();
    const rawFrom = dragIndex ?? Number(e.dataTransfer.getData('text/plain'));
    if (Number.isInteger(rawFrom) && rawFrom !== targetIdx) {
      moveItem(rawFrom, targetIdx);
    }
    setDragIndex(null);
    setDropTargetIndex(null);
  };

  const handleDragEnd = () => {
    setDragIndex(null);
    setDropTargetIndex(null);
  };

  return (
    <div className="space-y-3.5">
      {/* Helper banner */}
      {!showResult && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8E1D5] bg-[#FAF6EE] px-3.5 py-2 text-xs text-[#5c554e]">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <InfoPinkIcon size={15} />
            Přetáhněte kartičky myší nebo použijte šipky nahoru / dolů pro seřazení částí textu.
          </span>
          {!hasSavedOrder && !readOnly && (
            <button
              type="button"
              onClick={() => commitOrder(currentOrder)}
              className="rounded-lg border border-[#2B44B8]/30 bg-white px-2.5 py-1 text-xs font-bold text-[#2B44B8] hover:bg-[#2B44B8]/5 transition-colors cursor-pointer"
            >
              Potvrdit výchozí pořadí
            </button>
          )}
        </div>
      )}

      {/* Compact live order strip */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#5c554e]">
        <span className="mr-1">{showResult ? 'Vaše pořadí:' : 'Aktuální pořadí:'}</span>
        {currentOrder.map((key, idx) => {
          const expectedKey = correctOrder[idx];
          const isSlotMatch = showResult && key === expectedKey;
          return (
            <React.Fragment key={`${key}-${idx}`}>
              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 ${
                  showResult
                    ? isSlotMatch
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                      : 'border-rose-400 bg-rose-50 text-rose-800'
                    : hasSavedOrder
                      ? 'border-[#2B44B8]/30 bg-[#2B44B8]/5 text-[#2B44B8]'
                      : 'border-[#E5DDD0] bg-[#FAF6EE] text-[#5c554e]'
                }`}
              >
                <span className="opacity-70">{question.number}.{idx + 1}:</span>
                <span>{key}</span>
              </span>
              {idx < currentOrder.length - 1 && (
                <span aria-hidden="true" className="text-[#A39A90] font-bold">
                  →
                </span>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Reorderable cards */}
      <div className="space-y-2.5">
        {currentOrder.map((key, idx) => {
          const blockText = blockMap.get(key) ?? '';
          const slotNumber = `${question.number}.${idx + 1}`;
          const expectedKey = correctOrder[idx];
          const subResult = evaluation?.subResults?.[String(idx + 1)];
          const isSlotCorrect = showResult
            ? (subResult?.isCorrect ?? key === expectedKey)
            : false;

          const isDragged = dragIndex === idx;
          const isDropTarget = dropTargetIndex === idx && dragIndex !== null && dragIndex !== idx;

          const cardBorder = showResult
            ? isSlotCorrect
              ? 'border-emerald-400 bg-emerald-50/55'
              : 'border-rose-400 bg-rose-50/55'
            : isDropTarget
              ? 'border-[#2B44B8] bg-[#2B44B8]/[0.04] ring-2 ring-[#2B44B8]/25'
              : 'border-[#E8E1D5] bg-white hover:border-[#2B44B8]/40';

          return (
            <div key={key} className="relative">
              {isDropTarget && dragIndex !== null && dragIndex > idx && (
                <div className="mb-1.5 h-1 rounded-full bg-[#2B44B8]" />
              )}

              <div
                draggable={!isDisabled}
                onDragStart={(e) => handleDragStart(e, idx)}
                onDragOver={(e) => handleDragOver(e, idx)}
                onDragLeave={() => {
                  if (dropTargetIndex === idx) setDropTargetIndex(null);
                }}
                onDrop={(e) => handleDrop(e, idx)}
                onDragEnd={handleDragEnd}
                className={`rounded-2xl border-2 p-3 sm:p-3.5 transition-all flex items-start gap-2.5 sm:gap-3 ${cardBorder} ${
                  isDragged ? 'opacity-45 scale-[0.99]' : 'opacity-100'
                } ${!isDisabled ? 'cursor-grab active:cursor-grabbing' : ''}`}
              >
                {/* Drag handle + slot number */}
                <div className="flex flex-col items-center gap-1 shrink-0 pt-0.5">
                  <span className="inline-flex items-center justify-center rounded-md bg-[#FAF6EE] border border-[#E5DDD0] px-1.5 py-0.5 text-[11px] font-extrabold text-[#5c554e]">
                    {slotNumber}
                  </span>
                  {!isDisabled && (
                    <span
                      aria-hidden="true"
                      className="hidden sm:inline-block text-[#A39A90] text-sm font-bold leading-none tracking-tighter select-none"
                    >
                      ⋮⋮
                    </span>
                  )}
                </div>

                {/* Block letter badge */}
                <span
                  className={`shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-xl text-sm font-extrabold ${
                    showResult
                      ? isSlotCorrect
                        ? 'bg-emerald-600 text-white'
                        : 'bg-rose-600 text-white'
                      : 'bg-[#2B44B8] text-white'
                  }`}
                >
                  {key}
                </span>

                {/* Block content */}
                <div className="flex-1 min-w-0 text-sm sm:text-base text-[#1E1B18] leading-relaxed pt-0.5">
                  <CermatContentRenderer text={blockText} inline />

                  {showResult && !isSlotCorrect && expectedKey && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white/90 border border-rose-200 px-2.5 py-1 text-xs font-bold text-rose-700">
                      <WrongPinkIcon size={15} />
                      Na pozici {slotNumber} patří část {expectedKey}
                    </div>
                  )}

                  {showResult && isSlotCorrect && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white/90 border border-emerald-200 px-2.5 py-1 text-xs font-bold text-emerald-700">
                      <CorrectCyanIcon size={15} />
                      Správná pozice
                    </div>
                  )}
                </div>

                {/* Prominent Up/Down buttons for mobile & keyboard accessibility */}
                {!isDisabled && (
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveItem(idx, idx - 1)}
                      aria-label={`Posunout část ${key} nahoru`}
                      title="Posunout nahoru"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#E2D9CB] bg-[#FAF6EE] text-[#1E1B18] hover:border-[#2B44B8]/50 hover:bg-[#2B44B8]/10 hover:text-[#2B44B8] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                    >
                      <span aria-hidden="true" className="text-base font-extrabold leading-none">
                        ↑
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={idx === currentOrder.length - 1}
                      onClick={() => moveItem(idx, idx + 1)}
                      aria-label={`Posunout část ${key} dolů`}
                      title="Posunout dolů"
                      className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#E2D9CB] bg-[#FAF6EE] text-[#1E1B18] hover:border-[#2B44B8]/50 hover:bg-[#2B44B8]/10 hover:text-[#2B44B8] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                    >
                      <span aria-hidden="true" className="text-base font-extrabold leading-none">
                        ↓
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {isDropTarget && dragIndex !== null && dragIndex < idx && (
                <div className="mt-1.5 h-1 rounded-full bg-[#2B44B8]" />
              )}
            </div>
          );
        })}
      </div>

      {/* Expected order summary box in showResult mode */}
      {showResult && correctOrder.length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/75 px-4 py-3 space-y-1.5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
            Správné pořadí
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {correctOrder.map((key, idx) => (
              <React.Fragment key={`correct-${key}-${idx}`}>
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-extrabold text-emerald-900">
                  <span className="text-emerald-600">{question.number}.{idx + 1}:</span>
                  <span>{key}</span>
                </span>
                {idx < correctOrder.length - 1 && (
                  <span aria-hidden="true" className="text-emerald-600 font-bold">
                    →
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default OrderingQuestion;
