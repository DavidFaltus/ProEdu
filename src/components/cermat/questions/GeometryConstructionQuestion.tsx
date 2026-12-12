import React, { useMemo } from 'react';
import type {
  CermatGeometryConstructionAnswer,
  CermatGeometryConstructionQuestion,
  CermatQuestionEvaluation,
  CermatSelfAssessment,
} from '../../../types/cermat';
import { openGeometryPrintableSheet } from '../../../utils/cermatPrintExport';
import { sanitizeSvg } from '../../../utils/svgUtils';
import {
  BulbYellowIcon,
  CorrectCyanIcon,
  MaterialYellowIcon,
  StarYellowIcon,
  WrongPinkIcon,
} from '../../common/CustomIcon';
import { CermatContentRenderer } from '../CermatContentRenderer';
import { CermatZoomableMedia } from '../CermatZoomableMedia';

export interface GeometryConstructionQuestionProps {
  question: CermatGeometryConstructionQuestion;
  answer?: CermatGeometryConstructionAnswer;
  onChange?: (answer: CermatGeometryConstructionAnswer) => void;
  evaluation?: CermatQuestionEvaluation;
  showResult?: boolean;
  readOnly?: boolean;
  selfAssessment?: CermatSelfAssessment;
  onSelfAssessmentChange?: (rubric: CermatSelfAssessment) => void;
}

function formatPointsLabel(points: number): string {
  if (points === 1) return '1 bod';
  if (points >= 2 && points <= 4) return `${points} body`;
  return `${points} bodů`;
}

export const GeometryConstructionQuestion: React.FC<GeometryConstructionQuestionProps> = ({
  question,
  answer,
  onChange,
  evaluation,
  showResult = false,
  readOnly = false,
  selfAssessment,
  onSelfAssessmentChange,
}) => {
  const isAnswerDisabled = readOnly || showResult;
  const completedOnPaper = Boolean(answer?.completedOnPaper);
  const controlAnswer = answer?.controlAnswer ?? '';

  const sanitizedPrintableSvg = useMemo(
    () => (question.printableDiagramSvg ? sanitizeSvg(question.printableDiagramSvg) : ''),
    [question.printableDiagramSvg]
  );

  const sanitizedSolutionSvg = useMemo(
    () => (question.solutionDiagramSvg ? sanitizeSvg(question.solutionDiagramSvg) : ''),
    [question.solutionDiagramSvg]
  );

  const rubricMaxPoints = useMemo(
    () => question.selfAssessmentRubric.reduce((sum, item) => sum + Math.max(0, item.points), 0),
    [question.selfAssessmentRubric]
  );

  const selfAssessedPoints = useMemo(() => {
    if (!selfAssessment) return 0;
    const raw = question.selfAssessmentRubric.reduce(
      (sum, item) => sum + (selfAssessment[item.id] ? Math.max(0, item.points) : 0),
      0
    );
    return Math.min(rubricMaxPoints, raw);
  }, [question.selfAssessmentRubric, rubricMaxPoints, selfAssessment]);

  const emitAnswer = (patch: Partial<CermatGeometryConstructionAnswer>) => {
    if (isAnswerDisabled || !onChange) return;
    onChange({
      type: 'geometry_construction',
      completedOnPaper,
      controlAnswer,
      ...patch,
    });
  };

  const handleOpenPrintableSheet = () => {
    openGeometryPrintableSheet(question);
  };

  const handleDownloadDiagram = () => {
    if (!sanitizedPrintableSvg || typeof window === 'undefined') return;
    const blob = new Blob([sanitizedPrintableSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cermat-uloha-${question.number}-zadani.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5_000);
  };

  const handleToggleRubricItem = (itemId: string) => {
    if (!onSelfAssessmentChange) return;
    const next: CermatSelfAssessment = { ...(selfAssessment ?? {}) };
    // Ensure every criterion has an explicit boolean entry when the user interacts
    for (const item of question.selfAssessmentRubric) {
      if (typeof next[item.id] !== 'boolean') {
        next[item.id] = false;
      }
    }
    next[itemId] = !next[itemId];
    onSelfAssessmentChange(next);
  };

  const control = question.controlSubquestion;
  const controlSubResult = evaluation?.subResults?.['control'];
  const isControlCorrect = showResult ? Boolean(controlSubResult?.isCorrect) : false;

  return (
    <div className="space-y-4">
      {/* Paper construction instructions card */}
      <div className="rounded-2xl border border-[#E8E1D5] bg-[#FAF6EE]/80 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#2B44B8]">
            <BulbYellowIcon size={17} />
            <span>Konstrukce na papír (tužka, pravítko, kružítko)</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleOpenPrintableSheet}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B44B8]/30 bg-white px-3 py-1.5 text-xs font-bold text-[#2B44B8] hover:bg-[#2B44B8]/5 transition-colors cursor-pointer"
            >
              <MaterialYellowIcon size={15} />
              Vytisknout zadání na papír
            </button>
            {sanitizedPrintableSvg && (
              <button
                type="button"
                onClick={handleDownloadDiagram}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD5C7] bg-white px-3 py-1.5 text-xs font-bold text-[#3B352E] hover:bg-[#F2EDE4] transition-colors cursor-pointer"
              >
                <MaterialYellowIcon size={15} />
                Stáhnout nákres
              </button>
            )}
          </div>
        </div>

        {sanitizedPrintableSvg && (
          <CermatZoomableMedia
            sanitizedSvg={sanitizedPrintableSvg}
            alt={`Nákres k úloze ${question.displayNumber}`}
            className="w-full"
          >
            <div className="rounded-xl border border-[#E5DDD0] bg-white p-3 sm:p-4 overflow-x-auto">
              <div
                className="w-full max-w-[520px] mx-auto [&_svg]:block [&_svg]:w-full [&_svg]:h-auto"
                dangerouslySetInnerHTML={{ __html: sanitizedPrintableSvg }}
              />
            </div>
          </CermatZoomableMedia>
        )}
      </div>

      {/* Checkbox: completed on paper */}
      <label
        className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3.5 transition-all select-none ${
          completedOnPaper
            ? 'border-[#2B44B8] bg-[#2B44B8]/[0.05]'
            : 'border-[#E8E1D5] bg-white hover:border-[#2B44B8]/40'
        } ${isAnswerDisabled ? 'cursor-default opacity-90' : 'cursor-pointer'}`}
      >
        <input
          type="checkbox"
          checked={completedOnPaper}
          disabled={isAnswerDisabled}
          onChange={(e) => emitAnswer({ completedOnPaper: e.target.checked })}
          className="h-5 w-5 rounded border-[#C8BFB2] text-[#2B44B8] accent-[#2B44B8] focus:ring-[#2B44B8]/30 cursor-pointer disabled:cursor-default"
        />
        <span className="text-sm sm:text-base font-bold text-[#1E1B18]">
          Narýsoval(a) jsem na papír
        </span>
      </label>

      {/* Optional auto-graded control subquestion */}
      {control && (
        <div
          className={`rounded-2xl border-2 p-4 space-y-3 transition-colors ${
            showResult
              ? isControlCorrect
                ? 'border-emerald-400 bg-emerald-50/55'
                : 'border-rose-400 bg-rose-50/55'
              : 'border-[#E8E1D5] bg-white'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="text-sm sm:text-base font-bold text-[#1E1B18]">
              <CermatContentRenderer text={control.prompt} inline />
            </div>
            <span className="shrink-0 inline-flex items-center rounded-full bg-[#FAF6EE] border border-[#E5DDD0] px-2.5 py-0.5 text-xs font-bold text-[#5c554e]">
              Kontrolní otázka · {formatPointsLabel(control.points)}
            </span>
          </div>

          {control.inputType === 'single_choice' && control.options ? (
            <div
              role="radiogroup"
              aria-label="Kontrolní otázka ke konstrukci"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2"
            >
              {control.options.map((opt) => {
                const isSelected = controlAnswer.toUpperCase() === opt.key.toUpperCase();
                const isCorrectOpt =
                  (control.correctKey ?? '').toUpperCase() === opt.key.toUpperCase();

                let optionStyle =
                  'border-[#E5DDD0] bg-[#FAF6EE]/50 hover:border-[#2B44B8]/45 hover:bg-white';
                if (showResult) {
                  if (isCorrectOpt) {
                    optionStyle = 'border-emerald-500 bg-emerald-50 text-emerald-900';
                  } else if (isSelected && !isCorrectOpt) {
                    optionStyle = 'border-rose-500 bg-rose-50 text-rose-900';
                  } else {
                    optionStyle = 'border-[#EFE9DE] bg-white/60 opacity-70';
                  }
                } else if (isSelected) {
                  optionStyle = 'border-[#2B44B8] bg-[#2B44B8]/[0.07] text-[#2B44B8]';
                }

                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={isAnswerDisabled}
                    onClick={() => emitAnswer({ controlAnswer: opt.key })}
                    className={`rounded-xl border-2 px-3.5 py-2.5 text-left flex items-center gap-2.5 transition-all ${optionStyle} ${
                      isAnswerDisabled ? 'cursor-default' : 'cursor-pointer'
                    }`}
                  >
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-[#E2D9CB] text-xs font-extrabold text-[#1E1B18] shrink-0">
                      {opt.key}
                    </span>
                    <span className="text-sm font-semibold text-[#1E1B18] flex-1">
                      <CermatContentRenderer text={opt.text} inline />
                    </span>
                    {showResult && isCorrectOpt && (
                      <CorrectCyanIcon size={16} />
                    )}
                    {showResult && isSelected && !isCorrectOpt && (
                      <WrongPinkIcon size={16} />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="relative max-w-xs">
                <input
                  type="text"
                  inputMode="decimal"
                  value={controlAnswer}
                  disabled={isAnswerDisabled}
                  placeholder="Zadejte číslo..."
                  onChange={(e) => emitAnswer({ controlAnswer: e.target.value })}
                  className={`w-full h-11 rounded-xl border-2 px-3.5 pr-10 text-sm sm:text-base font-bold text-[#1E1B18] focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/20 ${
                    showResult
                      ? isControlCorrect
                        ? 'border-emerald-500 bg-white text-emerald-900'
                        : 'border-rose-500 bg-white text-rose-900'
                      : 'border-[#DDD5C7] bg-[#FAF6EE]/40 focus:border-[#2B44B8] focus:bg-white'
                  }`}
                />
                {showResult && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2">
                    {isControlCorrect ? (
                      <CorrectCyanIcon size={18} />
                    ) : (
                      <WrongPinkIcon size={18} />
                    )}
                  </span>
                )}
              </div>

              {showResult && control.acceptedAnswers && control.acceptedAnswers.length > 0 && (
                <div className="text-xs font-bold text-emerald-800">
                  Správná odpověď: {control.acceptedAnswers.join(' / ')}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Result mode: solution diagram + interactive self-assessment rubric */}
      {showResult && (
        <div className="space-y-4 pt-1">
          {sanitizedSolutionSvg && (
            <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/50 p-4 space-y-2.5">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                <CorrectCyanIcon size={17} />
                <span>Vzorová konstrukce</span>
              </div>
              <CermatZoomableMedia
                sanitizedSvg={sanitizedSolutionSvg}
                alt={`Vzorová konstrukce k úloze ${question.displayNumber}`}
                className="w-full"
              >
                <div className="rounded-xl border border-emerald-200 bg-white p-3 sm:p-4 overflow-x-auto">
                  <div
                    className="w-full max-w-[520px] mx-auto [&_svg]:block [&_svg]:w-full [&_svg]:h-auto"
                    dangerouslySetInnerHTML={{ __html: sanitizedSolutionSvg }}
                  />
                </div>
              </CermatZoomableMedia>
            </div>
          )}

          {question.selfAssessmentRubric.length > 0 && (
            <div className="rounded-2xl border-2 border-[#2B44B8]/30 bg-[#FAF6EE] p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <StarYellowIcon size={20} />
                  <h4 className="text-sm sm:text-base font-extrabold text-[#1E1B18]">
                    Sebehodnocení konstrukce (0–{formatPointsLabel(rubricMaxPoints)})
                  </h4>
                </div>
                <span className="inline-flex items-center rounded-full bg-[#2B44B8] text-white px-3 py-1 text-xs font-extrabold">
                  Započteno: {selfAssessedPoints} / {rubricMaxPoints} b.
                </span>
              </div>

              <p className="text-xs sm:text-sm text-[#5c554e]">
                Porovnejte svou konstrukci na papíře se vzorovým řešením a zaškrtněte všechna splněná kritéria:
              </p>

              <div className="space-y-2">
                {question.selfAssessmentRubric.map((item) => {
                  const checked = Boolean(selfAssessment?.[item.id]);
                  const interactive = Boolean(onSelfAssessmentChange);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      disabled={!interactive}
                      onClick={() => handleToggleRubricItem(item.id)}
                      className={`w-full text-left rounded-xl border-2 p-3 sm:p-3.5 transition-all flex items-start gap-3 ${
                        checked
                          ? 'border-emerald-500 bg-emerald-50/90'
                          : 'border-[#E5DDD0] bg-white hover:border-[#2B44B8]/45'
                      } ${interactive ? 'cursor-pointer active:scale-[0.995]' : 'cursor-default'}`}
                    >
                      <span
                        className={`mt-0.5 shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-md border-2 transition-colors ${
                          checked
                            ? 'border-emerald-500 bg-white'
                            : 'border-[#C8BFB2] bg-white'
                        }`}
                      >
                        {checked && <CorrectCyanIcon size={16} />}
                      </span>

                      <span className="flex-1 text-sm text-[#1E1B18] leading-snug">
                        <CermatContentRenderer text={item.criterion} inline />
                      </span>

                      <span
                        className={`shrink-0 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                          checked
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#FAF6EE] border border-[#E5DDD0] text-[#5c554e]'
                        }`}
                      >
                        +{item.points} b.
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default GeometryConstructionQuestion;
