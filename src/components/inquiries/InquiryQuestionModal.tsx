import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, Pencil, AlertCircle, BookOpen, Play } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../ui/dialog';
import { Button } from '../ui/button';
import MathRenderer from '../common/MathRenderer';
import {
  BubbleYellowIcon,
  BulbYellowIcon,
  InfoPinkIcon,
  CorrectCyanIcon,
} from '../common/CustomIcon';
import { QuestionInquiry } from '../../services/inquiryService';
import { getQuestionById } from '../../services/practiceService';
import { PracticeQuestion } from '../../types';
import { sanitizeSvg, sanitizeSafeUrl } from '../../utils/svgUtils';

export function isRealQuestionId(questionId?: string | null): boolean {
  const trimmed = String(questionId || '').trim();
  return Boolean(trimmed && trimmed !== 'general' && trimmed !== 'question');
}

export function buildPracticeQuestionUrl(subtopicId: string, questionId: string): string {
  return `/practice/session/${encodeURIComponent(subtopicId)}?questionId=${encodeURIComponent(questionId)}`;
}

export function buildTeacherEditorQuestionUrl(
  subjectId: string,
  topicId: string,
  subtopicId: string,
  questionId: string
): string {
  return `/teacher?tab=practices&subject=${encodeURIComponent(subjectId)}&topicId=${encodeURIComponent(topicId)}&subtopicId=${encodeURIComponent(subtopicId)}&questionId=${encodeURIComponent(questionId)}`;
}

const QUESTION_TYPE_LABELS: Record<PracticeQuestion['type'], string> = {
  choice: 'Výběr z možností',
  open: 'Volná odpověď',
  self_check: 'Vlastní kontrola',
};

export interface InquiryQuestionModalProps {
  inquiry: QuestionInquiry | null;
  isOpen: boolean;
  onClose: () => void;
  viewerRole: 'student' | 'teacher';
  initialQuestion?: PracticeQuestion | null;
}

export default function InquiryQuestionModal({
  inquiry,
  isOpen,
  onClose,
  viewerRole,
  initialQuestion,
}: InquiryQuestionModalProps) {
  const navigate = useNavigate();
  const [question, setQuestion] = useState<PracticeQuestion | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const inquiryQuestionId = inquiry?.questionId;
  const hasRealId = isRealQuestionId(inquiryQuestionId);

  useEffect(() => {
    if (!isOpen || !inquiry) {
      return;
    }

    if (initialQuestion && initialQuestion.id === inquiry.questionId) {
      setQuestion(initialQuestion);
      setLoading(false);
      setLoadFailed(false);
      return;
    }

    if (!hasRealId || !inquiryQuestionId) {
      setQuestion(null);
      setLoading(false);
      setLoadFailed(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadFailed(false);
    setQuestion(null);

    getQuestionById(inquiryQuestionId)
      .then((loaded) => {
        if (cancelled) return;
        setQuestion(loaded);
        setLoadFailed(!loaded);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load inquiry question details:', err);
        setQuestion(null);
        setLoadFailed(true);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, inquiry?.id, inquiryQuestionId, hasRealId, initialQuestion]);

  if (!inquiry) {
    return null;
  }

  const effectiveQuestionId = question?.id || (hasRealId ? inquiry.questionId : '');
  const effectiveSubtopicId = question?.subtopicId || inquiry.subtopicId || '';
  const effectiveTopicId = question?.topicId || inquiry.topicId || '';
  const effectiveSubjectId = question?.subjectId || inquiry.subjectId || '';

  const canOpenInPractice = Boolean(effectiveSubtopicId && effectiveQuestionId);
  const canOpenInEditor = Boolean(
    viewerRole === 'teacher' &&
      effectiveSubjectId &&
      effectiveTopicId &&
      effectiveSubtopicId &&
      effectiveQuestionId
  );

  const safeQuestionImage = sanitizeSafeUrl(question?.imageUrl);
  const safeSolutionImage = sanitizeSafeUrl(question?.solutionImageUrl);

  const handleOpenPractice = () => {
    if (!canOpenInPractice) return;
    onClose();
    navigate(buildPracticeQuestionUrl(effectiveSubtopicId, effectiveQuestionId));
  };

  const handleOpenEditor = () => {
    if (!canOpenInEditor) return;
    onClose();
    navigate(
      buildTeacherEditorQuestionUrl(
        effectiveSubjectId,
        effectiveTopicId,
        effectiveSubtopicId,
        effectiveQuestionId
      )
    );
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-2xl rounded-[1.75rem] border border-gray-200 bg-white p-5 sm:p-7 shadow-2xl space-y-5">
        <DialogHeader className="space-y-2 pr-6 text-left">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-amber-50 text-amber-900 border border-amber-200/80">
              <BubbleYellowIcon size={14} />
              <span>{inquiry.topic || 'Procvičování'}</span>
            </span>

            {effectiveSubjectId && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200/70">
                {effectiveSubjectId}
              </span>
            )}

            {question?.difficulty && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-gray-100 text-gray-700 border border-gray-200/70">
                Obtížnost: {question.difficulty}
              </span>
            )}

            {question?.type && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#FAF7F0] text-gray-600 border border-gray-200/70">
                {QUESTION_TYPE_LABELS[question.type] || question.type}
              </span>
            )}
          </div>

          <DialogTitle className="text-xl font-black text-[#1E1B18] tracking-tight">
            Zadání a podrobnosti úlohy
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm text-gray-500 font-medium">
            Úloha, ke které byl položen dotaz {inquiry.studentName ? `od ${inquiry.studentName}` : ''}.
          </DialogDescription>
        </DialogHeader>

        {/* Main Question Content */}
        <div className="space-y-4">
          {loading && (
            <div className="flex items-center gap-2.5 p-4 rounded-2xl bg-[#FAF7F0] border border-amber-200/70 text-xs sm:text-sm font-semibold text-amber-900">
              <div className="w-4 h-4 border-2 border-amber-600 border-t-transparent rounded-full animate-spin shrink-0" />
              <span>Načítám kompletní zadání a podrobnosti úlohy...</span>
            </div>
          )}

          {/* Question Text Card */}
          <div className="bg-[#FAF7F0] rounded-2xl border border-gray-200/80 p-4 sm:p-5 space-y-3">
            <div className="text-[11px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
              <BookOpen size={13} />
              <span>Zadání úlohy</span>
            </div>

            <div className="text-sm sm:text-base font-bold text-[#1E1B18] leading-relaxed break-words">
              <MathRenderer
                content={question?.question || inquiry.questionText || 'Zadání nebylo zadáno'}
              />
            </div>

            {/* Question SVG or Image */}
            {question?.svgContent ? (
              <div
                className="p-3 bg-white rounded-xl border border-gray-200 flex justify-center [&>svg]:max-h-64 [&>svg]:w-full [&>svg]:h-auto overflow-x-auto"
                dangerouslySetInnerHTML={{ __html: sanitizeSvg(question.svgContent) }}
              />
            ) : safeQuestionImage ? (
              <div className="p-2 bg-white rounded-xl border border-gray-200 flex justify-center">
                <img
                  src={safeQuestionImage}
                  alt="Obrázek k úloze"
                  className="max-h-64 rounded-lg object-contain cursor-pointer hover:scale-[1.01] transition-transform"
                  onClick={() => window.open(safeQuestionImage, '_blank', 'noopener,noreferrer')}
                  title="Kliknutím otevřete v plné velikosti"
                />
              </div>
            ) : null}
          </div>

          {/* Loaded Full Question Details */}
          {question && (
            <div className="space-y-3">
              {/* Choice Options */}
              {question.type === 'choice' && question.options && question.options.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-gray-500 block">
                    Možnosti odpovědí:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {question.options.map((opt, idx) => {
                      const isCorrect =
                        Boolean(question.correctAnswer) && opt === question.correctAnswer;
                      return (
                        <div
                          key={idx}
                          className={`p-3 rounded-xl border flex items-start gap-2.5 text-sm ${
                            isCorrect
                              ? 'bg-emerald-50 border-emerald-300 font-bold text-emerald-950'
                              : 'bg-white border-gray-200 text-gray-800'
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-lg flex items-center justify-center font-black text-xs shrink-0 mt-0.5 ${
                              isCorrect
                                ? 'bg-emerald-600 text-white'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {String.fromCharCode(65 + idx)}
                          </span>
                          <div className="flex-1 min-w-0 break-words leading-snug">
                            <MathRenderer content={opt} inline />
                          </div>
                          {isCorrect && (
                            <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-600 text-white font-bold px-1.5 py-0.5 rounded shrink-0 mt-0.5">
                              <CorrectCyanIcon size={11} />
                              Správně
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Open Question Correct Answer */}
              {question.type === 'open' && question.correctAnswer && (
                <div className="p-3.5 bg-emerald-50/90 border border-emerald-200 rounded-2xl text-emerald-950 space-y-1">
                  <span className="font-black block text-[10px] uppercase tracking-wider text-emerald-800">
                    Správné řešení:
                  </span>
                  <div className="text-sm font-bold leading-relaxed">
                    <MathRenderer content={question.correctAnswer} />
                  </div>
                </div>
              )}

              {/* Self-Check Solution (SVG + Image + Text) */}
              {question.type === 'self_check' &&
                (question.solutionSvgContent || safeSolutionImage || question.correctAnswer) && (
                  <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-2xl text-amber-950 space-y-2.5">
                    <span className="font-black block text-[10px] uppercase tracking-wider text-amber-800">
                      Vzorové řešení (Self-check):
                    </span>

                    {question.correctAnswer && (
                      <div className="text-sm font-semibold leading-relaxed bg-white/80 p-3 rounded-xl border border-amber-200/60">
                        <MathRenderer content={question.correctAnswer} />
                      </div>
                    )}

                    {question.solutionSvgContent && (
                      <div
                        className="p-3 bg-white rounded-xl border border-amber-200/80 flex justify-center [&>svg]:max-h-64 [&>svg]:w-full [&>svg]:h-auto overflow-x-auto"
                        dangerouslySetInnerHTML={{
                          __html: sanitizeSvg(question.solutionSvgContent),
                        }}
                      />
                    )}

                    {safeSolutionImage && (
                      <div className="p-2 bg-white rounded-xl border border-amber-200/80 flex justify-center">
                        <img
                          src={safeSolutionImage}
                          alt="Vzorové řešení"
                          className="max-h-64 rounded-lg object-contain cursor-pointer hover:scale-[1.01] transition-transform"
                          onClick={() =>
                            window.open(safeSolutionImage, '_blank', 'noopener,noreferrer')
                          }
                          title="Kliknutím otevřete v plné velikosti"
                        />
                      </div>
                    )}
                  </div>
                )}

              {/* Hint */}
              {question.hint && (
                <div className="flex items-start gap-2.5 text-amber-950 bg-amber-50/70 p-3.5 rounded-2xl border border-amber-200/70">
                  <BulbYellowIcon size={18} className="shrink-0 mt-0.5" />
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <span className="font-black block text-[10px] uppercase tracking-wider text-amber-800">
                      Nápověda:
                    </span>
                    <div className="text-xs sm:text-sm font-medium leading-relaxed">
                      <MathRenderer content={question.hint} />
                    </div>
                  </div>
                </div>
              )}

              {/* Explanation */}
              {question.explanation && (
                <div className="flex items-start gap-2.5 text-blue-950 bg-blue-50/70 p-3.5 rounded-2xl border border-blue-200/70">
                  <InfoPinkIcon size={18} className="shrink-0 mt-0.5" />
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <span className="font-black block text-[10px] uppercase tracking-wider text-blue-800">
                      Vysvětlení postupu:
                    </span>
                    <div className="text-xs sm:text-sm font-medium leading-relaxed">
                      <MathRenderer content={question.explanation} />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Fallback Notice when full PracticeQuestion could not be loaded */}
          {!loading && !question && (loadFailed || !hasRealId) && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-gray-50 border border-gray-200/80 text-xs text-gray-600 font-medium">
              <AlertCircle size={16} className="text-gray-400 shrink-0 mt-0.5" />
              <span>
                {!hasRealId
                  ? 'Tento dotaz není navázán na konkrétní položku v katalogu úloh — zobrazen je uložený text zadání.'
                  : 'Detailní data úlohy se nepodařilo načíst (úloha mohla být odstraněna nebo přesunuta). Zobrazen je uložený text zadání.'}
              </span>
            </div>
          )}
        </div>

        {/* Footer with Navigation Actions */}
        <DialogFooter className="pt-3 border-t border-gray-100 flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {viewerRole === 'teacher' && canOpenInEditor && (
              <Button
                type="button"
                onClick={handleOpenEditor}
                className="rounded-xl bg-[#1E1B18] hover:bg-black text-white font-bold text-xs h-10 px-4 flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Pencil size={13} />
                <span>Otevřít v editoru otázek</span>
              </Button>
            )}

            {canOpenInPractice && (
              <Button
                type="button"
                variant={viewerRole === 'teacher' && canOpenInEditor ? 'outline' : 'default'}
                onClick={handleOpenPractice}
                className={
                  viewerRole === 'teacher' && canOpenInEditor
                    ? 'rounded-xl border-gray-200 hover:border-gray-300 text-gray-800 font-bold text-xs h-10 px-4 flex items-center gap-1.5 cursor-pointer'
                    : 'rounded-xl bg-[#1E1B18] hover:bg-black text-white font-bold text-xs h-10 px-4 flex items-center gap-1.5 cursor-pointer shadow-sm'
                }
              >
                {viewerRole === 'student' ? <Play size={13} /> : <ExternalLink size={13} />}
                <span>
                  {viewerRole === 'student'
                    ? 'Otevřít úlohu v procvičování'
                    : 'Otevřít v procvičování'}
                </span>
              </Button>
            )}

            {!canOpenInPractice && effectiveSubtopicId && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  onClose();
                  navigate(`/practice/session/${encodeURIComponent(effectiveSubtopicId)}`);
                }}
                className="rounded-xl border-gray-200 hover:border-gray-300 text-gray-800 font-bold text-xs h-10 px-4 flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink size={13} />
                <span>Otevřít téma</span>
              </Button>
            )}
          </div>

          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="rounded-xl font-bold text-xs h-10 px-4 text-gray-600 hover:text-black cursor-pointer"
          >
            Zavřít
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
