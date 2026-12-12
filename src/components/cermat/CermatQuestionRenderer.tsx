import React, { useEffect, useState } from 'react';
import type {
  CermatGeometryConstructionAnswer,
  CermatMatchingAnswer,
  CermatOpenMathStepByStepAnswer,
  CermatOrderingAnswer,
  CermatQuestion,
  CermatQuestionEvaluation,
  CermatSelfAssessment,
  CermatShortTextInputAnswer,
  CermatSingleChoiceAnswer,
  CermatTestMode,
  CermatTrueFalseGroupAnswer,
  CermatUserAnswer,
} from '../../types/cermat';
import {
  BulbYellowIcon,
  CorrectCyanIcon,
  InfoPinkIcon,
  SurveyBlueIcon,
  WrongPinkIcon,
} from '../common/CustomIcon';
import { CermatContentRenderer } from './CermatContentRenderer';
import { SingleChoiceQuestion } from './questions/SingleChoiceQuestion';
import { TrueFalseGroupQuestion } from './questions/TrueFalseGroupQuestion';
import { MatchingQuestion } from './questions/MatchingQuestion';
import { OrderingQuestion } from './questions/OrderingQuestion';
import { ShortTextInputQuestion } from './questions/ShortTextInputQuestion';
import { OpenMathStepByStepQuestion } from './questions/OpenMathStepByStepQuestion';
import { GeometryConstructionQuestion } from './questions/GeometryConstructionQuestion';

export interface CermatQuestionRendererProps {
  question: CermatQuestion;
  mode?: CermatTestMode;
  answer?: CermatUserAnswer;
  onAnswerChange?: (answer: CermatUserAnswer) => void;
  evaluation?: CermatQuestionEvaluation;
  showResult?: boolean;
  readOnly?: boolean;
  selfAssessment?: CermatSelfAssessment;
  onSelfAssessmentChange?: (rubric: CermatSelfAssessment) => void;
}

function formatMaxPoints(points: number): string {
  if (points === 1) return 'max. 1 bod';
  if (points >= 2 && points <= 4) return `max. ${points} body`;
  return `max. ${points} bodů`;
}

export const CermatQuestionRenderer: React.FC<CermatQuestionRendererProps> = ({
  question,
  mode = 'exam',
  answer,
  onAnswerChange,
  evaluation,
  showResult = false,
  readOnly = false,
  selfAssessment,
  onSelfAssessmentChange,
}) => {
  const [isHintOpen, setIsHintOpen] = useState(false);

  useEffect(() => {
    setIsHintOpen(false);
  }, [question.id]);

  const trimmedHint = question.hint?.trim() || '';
  const canShowHintButton = mode === 'training' && !showResult && trimmedHint.length > 0;
  const renderResultBadge = () => {
    if (!showResult || !evaluation) return null;

    if (evaluation.status === 'correct') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 border border-emerald-300 px-3 py-1 text-xs font-extrabold text-emerald-800">
          <CorrectCyanIcon size={15} />
          {evaluation.earnedPoints} / {evaluation.maxPoints} b.
        </span>
      );
    }

    if (evaluation.status === 'partial') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 border border-amber-300 px-3 py-1 text-xs font-extrabold text-amber-900">
          <InfoPinkIcon size={15} />
          {evaluation.earnedPoints} / {evaluation.maxPoints} b.
        </span>
      );
    }

    if (evaluation.status === 'pending_self_assessment') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2B44B8]/10 border border-[#2B44B8]/30 px-3 py-1 text-xs font-extrabold text-[#2B44B8]">
          <SurveyBlueIcon size={15} />
          {evaluation.earnedPoints} / {evaluation.maxPoints} b. · Sebehodnocení
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 border border-rose-300 px-3 py-1 text-xs font-extrabold text-rose-800">
        <WrongPinkIcon size={15} />
        {evaluation.earnedPoints} / {evaluation.maxPoints} b.
      </span>
    );
  };

  const renderInteractiveQuestion = () => {
    switch (question.type) {
      case 'single_choice':
        return (
          <SingleChoiceQuestion
            question={question}
            answer={
              answer?.type === 'single_choice'
                ? (answer as CermatSingleChoiceAnswer)
                : undefined
            }
            onChange={onAnswerChange}
            evaluation={evaluation}
            showResult={showResult}
            readOnly={readOnly}
          />
        );

      case 'true_false_group':
        return (
          <TrueFalseGroupQuestion
            question={question}
            answer={
              answer?.type === 'true_false_group'
                ? (answer as CermatTrueFalseGroupAnswer)
                : undefined
            }
            onChange={onAnswerChange}
            evaluation={evaluation}
            showResult={showResult}
            readOnly={readOnly}
          />
        );

      case 'matching':
        return (
          <MatchingQuestion
            question={question}
            answer={
              answer?.type === 'matching' ? (answer as CermatMatchingAnswer) : undefined
            }
            onChange={onAnswerChange}
            evaluation={evaluation}
            showResult={showResult}
            readOnly={readOnly}
          />
        );

      case 'ordering':
        return (
          <OrderingQuestion
            question={question}
            answer={
              answer?.type === 'ordering' ? (answer as CermatOrderingAnswer) : undefined
            }
            onChange={onAnswerChange}
            evaluation={evaluation}
            showResult={showResult}
            readOnly={readOnly}
          />
        );

      case 'short_text_input':
        return (
          <ShortTextInputQuestion
            question={question}
            answer={
              answer?.type === 'short_text_input'
                ? (answer as CermatShortTextInputAnswer)
                : undefined
            }
            onChange={onAnswerChange}
            evaluation={evaluation}
            showResult={showResult}
            readOnly={readOnly}
          />
        );

      case 'open_math_step_by_step':
        return (
          <OpenMathStepByStepQuestion
            question={question}
            answer={
              answer?.type === 'open_math_step_by_step'
                ? (answer as CermatOpenMathStepByStepAnswer)
                : undefined
            }
            onChange={onAnswerChange}
            evaluation={evaluation}
            showResult={showResult}
            readOnly={readOnly}
          />
        );

      case 'geometry_construction':
        return (
          <GeometryConstructionQuestion
            question={question}
            answer={
              answer?.type === 'geometry_construction'
                ? (answer as CermatGeometryConstructionAnswer)
                : undefined
            }
            onChange={onAnswerChange}
            evaluation={evaluation}
            showResult={showResult}
            readOnly={readOnly}
            selfAssessment={selfAssessment}
            onSelfAssessmentChange={onSelfAssessmentChange}
          />
        );
    }
  };

  const hasSolution =
    showResult &&
    (Boolean(question.solutionSummary) ||
      (Array.isArray(question.solutionSteps) && question.solutionSteps.length > 0));

  return (
    <article className="rounded-2xl border border-[#E8E1D5] bg-white shadow-xs overflow-hidden">
      {/* Question header */}
      <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#F0E9DD] bg-[#FAF6EE]/75 px-4 py-3.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-base sm:text-lg font-extrabold text-[#1E1B18] tracking-tight">
            Úloha {question.displayNumber}
          </h3>
          {showResult && question.topic && (
            <span className="inline-flex items-center rounded-full bg-white border border-[#E5DDD0] px-2.5 py-0.5 text-xs font-semibold text-[#5c554e]">
              {question.topic}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full bg-[#F5C400]/20 border border-[#C29B00]/35 px-2.5 py-1 text-xs font-extrabold text-[#625500]">
            {formatMaxPoints(question.maxPoints)}
          </span>
          {renderResultBadge()}
        </div>
      </header>

      {/* Main question body */}
      <div className="p-4 sm:p-6 space-y-5">
        {/* Prompt & optional question diagram/image */}
        <CermatContentRenderer
          text={question.prompt}
          svgMarkup={question.svgMarkup}
          imageUrl={question.imageUrl}
          imageCaption={question.imageCaption}
          isIllustrativeImage={question.isIllustrativeImage}
          className="text-sm sm:text-base font-medium"
        />

        {/* Type-specific interactive widget */}
        <div>{renderInteractiveQuestion()}</div>

        {/* Optional collapsible hint — ONLY in Training mode when author filled `hint` */}
        {canShowHintButton && (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setIsHintOpen((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-300/80 bg-amber-50/70 hover:bg-amber-100/80 px-3.5 py-2 text-xs sm:text-sm font-extrabold text-amber-900 transition-colors cursor-pointer"
            >
              <BulbYellowIcon size={16} />
              <span>{isHintOpen ? 'Skrýt nápovědu' : 'Zobrazit nápovědu'}</span>
            </button>

            {isHintOpen && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-sm text-[#1E1B18]">
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-800 mb-1">
                  Nápověda
                </div>
                <CermatContentRenderer text={trimmedHint} />
              </div>
            )}
          </div>
        )}

        {/* Evaluator feedback banner (if any) */}
        {showResult && evaluation?.feedback && (
          <div className="rounded-xl border border-[#2B44B8]/25 bg-[#2B44B8]/[0.05] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#2B44B8]">
            {evaluation.feedback}
          </div>
        )}

        {/* Teacher manual adjustment / note (if teacher reviewed this question) */}
        {showResult && (evaluation?.teacherNote || evaluation?.teacherAdjustedPoints !== undefined) && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 space-y-1 text-xs sm:text-sm">
            <div className="font-extrabold text-indigo-900 flex flex-wrap items-center gap-2">
              <span>Poznámka / úprava učitele</span>
              {evaluation.teacherAdjustedPoints !== undefined && (
                <span className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-[11px] font-black text-indigo-800">
                  Upraveno na {evaluation.teacherAdjustedPoints} / {evaluation.maxPoints} b.
                  {evaluation.autoEarnedPoints !== undefined &&
                  evaluation.autoEarnedPoints !== evaluation.teacherAdjustedPoints
                    ? ` (původně ${evaluation.autoEarnedPoints} b.)`
                    : ''}
                </span>
              )}
            </div>
            {evaluation.teacherNote && (
              <p className="text-indigo-950 font-medium whitespace-pre-wrap">{evaluation.teacherNote}</p>
            )}
          </div>
        )}

        {/* Step-by-step solution explanation */}
        {hasSolution && (
          <section
            aria-label={`Postup řešení úlohy ${question.displayNumber}`}
            className="rounded-2xl border border-[#2B44B8]/20 bg-[#FAF6EE]/90 p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm sm:text-base font-extrabold text-[#2B44B8]">
              <BulbYellowIcon size={18} />
              <span>Postup řešení</span>
            </div>

            {question.solutionSummary && (
              <div className="rounded-xl border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#1E1B18]">
                <CermatContentRenderer text={question.solutionSummary} />
              </div>
            )}

            {question.solutionSteps.length > 0 && (
              <ol className="space-y-2.5">
                {question.solutionSteps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-[#1E1B18]">
                    <span className="shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#2B44B8]/10 text-[#2B44B8] text-xs font-extrabold mt-0.5">
                      {idx + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <CermatContentRenderer text={step} />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}
      </div>
    </article>
  );
};

export default CermatQuestionRenderer;
