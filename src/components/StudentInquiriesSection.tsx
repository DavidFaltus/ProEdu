import React, { useState, useMemo, useRef } from 'react';
import {
  Clock,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
} from 'lucide-react';
import {
  BubbleYellowIcon,
  DialogCyanIcon,
  CorrectCyanIcon,
  BulbYellowIcon,
  InfoPinkIcon,
} from './common/CustomIcon';
import { Button } from './ui/button';
import { Card } from './ui/card';
import MathRenderer from './common/MathRenderer';
import InquiryQuestionModal, {
  isRealQuestionId,
  buildPracticeQuestionUrl,
} from './inquiries/InquiryQuestionModal';
import InquiryThreadView from './inquiries/InquiryThreadView';
import {
  QuestionInquiry,
  getInquiryLastActivityTime,
} from '../services/inquiryService';
import { getQuestionById } from '../services/practiceService';
import { PracticeQuestion } from '../types';
import { sanitizeSvg, sanitizeSafeUrl } from '../utils/svgUtils';
import { useNavigate } from 'react-router-dom';

interface StudentInquiriesSectionProps {
  inquiries: QuestionInquiry[];
  onMarkAsRead: (inquiryId: string) => Promise<void>;
  formatDate: (val: any) => string;
  onRefresh?: () => Promise<void> | void;
}

export default function StudentInquiriesSection({
  inquiries,
  onMarkAsRead,
  formatDate,
  onRefresh,
}: StudentInquiriesSectionProps) {
  const navigate = useNavigate();
  const sectionRef = useRef<HTMLDivElement>(null);

  // Expanded state: false = show only 1 inquiry; true = expand full standalone section
  const [isExpanded, setIsExpanded] = useState(false);

  // Active filter when expanded: 'all' | 'answered' | 'pending' | 'unread'
  const [activeFilter, setActiveFilter] = useState<'all' | 'answered' | 'pending' | 'unread'>('all');

  // Cache for loaded question details (PracticeQuestion)
  const [questionDetailsCache, setQuestionDetailsCache] = useState<
    Record<string, PracticeQuestion | null>
  >({});
  const [loadingQuestionMap, setLoadingQuestionMap] = useState<Record<string, boolean>>({});

  // Toggled state for showing inline question details per inquiry
  const [showDetailsMap, setShowDetailsMap] = useState<Record<string, boolean>>({});

  // Full question preview modal state
  const [modalInquiry, setModalInquiry] = useState<QuestionInquiry | null>(null);

  // Sort inquiries: unread answered inquiries first, then most recent activity desc
  const sortedInquiries = useMemo(() => {
    return [...inquiries].sort((a, b) => {
      const aUnread = a.status === 'answered' && !a.isReadByStudent;
      const bUnread = b.status === 'answered' && !b.isReadByStudent;
      if (aUnread && !bUnread) return -1;
      if (!aUnread && bUnread) return 1;

      return getInquiryLastActivityTime(b) - getInquiryLastActivityTime(a);
    });
  }, [inquiries]);

  const primaryInquiry = sortedInquiries[0];
  const unreadCount = useMemo(
    () => inquiries.filter((i) => i.status === 'answered' && !i.isReadByStudent).length,
    [inquiries]
  );
  const answeredCount = useMemo(
    () => inquiries.filter((i) => i.status === 'answered').length,
    [inquiries]
  );
  const pendingCount = useMemo(
    () => inquiries.filter((i) => i.status === 'pending').length,
    [inquiries]
  );

  // Filtered inquiries for expanded section
  const filteredInquiries = useMemo(() => {
    if (activeFilter === 'answered') return sortedInquiries.filter((i) => i.status === 'answered');
    if (activeFilter === 'pending') return sortedInquiries.filter((i) => i.status === 'pending');
    if (activeFilter === 'unread') {
      return sortedInquiries.filter((i) => i.status === 'answered' && !i.isReadByStudent);
    }
    return sortedInquiries;
  }, [sortedInquiries, activeFilter]);

  // Fetch question details on-demand
  const handleToggleQuestionDetails = async (inquiryId: string, questionId: string) => {
    const isCurrentlyShown = !!showDetailsMap[inquiryId];
    setShowDetailsMap((prev) => ({ ...prev, [inquiryId]: !isCurrentlyShown }));

    if (
      !isCurrentlyShown &&
      isRealQuestionId(questionId) &&
      questionDetailsCache[questionId] === undefined
    ) {
      setLoadingQuestionMap((prev) => ({ ...prev, [questionId]: true }));
      try {
        const details = await getQuestionById(questionId);
        setQuestionDetailsCache((prev) => ({ ...prev, [questionId]: details }));
      } catch (err) {
        console.error('Failed to load question details:', err);
        setQuestionDetailsCache((prev) => ({ ...prev, [questionId]: null }));
      } finally {
        setLoadingQuestionMap((prev) => ({ ...prev, [questionId]: false }));
      }
    }
  };

  if (!inquiries || inquiries.length === 0 || !primaryInquiry) {
    return null;
  }

  // Render an inquiry card (used for both single preview and in the full section)
  const renderInquiryCard = (inquiry: QuestionInquiry, isHighlighted = false) => {
    const isAnswered = inquiry.status === 'answered';
    const isUnread = isAnswered && !inquiry.isReadByStudent;
    const isDetailsOpen = !!showDetailsMap[inquiry.id];
    const qDetails = inquiry.questionId ? questionDetailsCache[inquiry.questionId] : null;
    const isLoadingDetails = inquiry.questionId ? !!loadingQuestionMap[inquiry.questionId] : false;

    const effectiveSubtopicId = qDetails?.subtopicId || inquiry.subtopicId || '';
    const hasRealId = isRealQuestionId(inquiry.questionId);
    const canQuickOpenPractice = Boolean(effectiveSubtopicId && hasRealId);

    const safeQuestionImage = sanitizeSafeUrl(qDetails?.imageUrl);
    const safeSolutionImage = sanitizeSafeUrl(qDetails?.solutionImageUrl);

    return (
      <div
        key={inquiry.id}
        className={`p-5 sm:p-7 rounded-[2rem] border transition-all space-y-4 ${
          isUnread
            ? 'border-amber-300 bg-amber-50/40 shadow-sm'
            : isHighlighted
              ? 'border-amber-200/90 bg-white shadow-xs'
              : 'border-gray-200/70 bg-[#FAF7F0]/40'
        }`}
      >
        {/* Card Header: Topic & Date & Status */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-3 py-1 rounded-full text-xs font-black bg-white text-gray-800 border border-gray-200 shadow-2xs">
              {inquiry.topic || 'Procvičování'}
            </span>
            <span className="text-xs text-gray-400 font-semibold flex items-center gap-1">
              <Clock size={12} />
              {formatDate(inquiry.lastMessageAt || inquiry.createdAt)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isAnswered ? (
              <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 flex items-center gap-1.5 shadow-2xs">
                <CorrectCyanIcon size={14} /> Zodpovězeno
              </span>
            ) : (
              <span className="px-3 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-900 flex items-center gap-1.5 shadow-2xs">
                <Clock size={13} /> Čeká na odpověď lektora
              </span>
            )}

            {isUnread && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-rose-500 text-white animate-pulse">
                Nová odpověď
              </span>
            )}
          </div>
        </div>

        {/* Question Details Section */}
        <div className="bg-white rounded-2xl border border-gray-200/80 p-4 sm:p-5 space-y-3 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-gray-500">
              <BubbleYellowIcon size={16} />
              <span className="text-[11px] font-black uppercase tracking-wider text-gray-500">
                Otázka / Zadání úlohy
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setModalInquiry(inquiry)}
                className="h-7 px-2.5 rounded-lg border-amber-200 bg-amber-50/70 hover:bg-amber-100/80 text-amber-900 font-bold text-xs flex items-center gap-1 cursor-pointer"
              >
                <Eye size={12} />
                <span>Zobrazit úlohu</span>
              </Button>

              {canQuickOpenPractice && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    navigate(buildPracticeQuestionUrl(effectiveSubtopicId, inquiry.questionId))
                  }
                  className="h-7 px-2 rounded-lg text-xs font-bold text-brand-blue hover:text-blue-800 hover:bg-blue-50 flex items-center gap-1 cursor-pointer"
                >
                  <span>Otevřít v procvičování</span>
                  <ExternalLink size={12} />
                </Button>
              )}

              <button
                type="button"
                onClick={() => handleToggleQuestionDetails(inquiry.id, inquiry.questionId)}
                className="text-xs font-bold text-gray-500 hover:text-gray-800 flex items-center gap-1 cursor-pointer"
              >
                <span>{isDetailsOpen ? 'Skrýt' : 'Rychlý detail'}</span>
                {isDetailsOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>
          </div>

          <div
            onClick={() => setModalInquiry(inquiry)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setModalInquiry(inquiry);
              }
            }}
            className="text-sm font-bold text-gray-900 leading-relaxed cursor-pointer hover:text-black rounded-xl p-2 -mx-2 hover:bg-[#FAF7F0]/80 transition-colors"
            title="Kliknutím otevřeš kompletní zadání úlohy"
          >
            <MathRenderer content={inquiry.questionText || 'Zadání nebylo zadáno'} />
          </div>

          {/* Expanded Inline Question Details */}
          {isDetailsOpen && (
            <div className="mt-3 pt-3 border-t border-gray-100 space-y-3 text-xs">
              {isLoadingDetails && (
                <div className="flex items-center gap-2 text-gray-400 py-1 font-semibold">
                  <div className="w-3.5 h-3.5 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
                  <span>Načítání podrobností o otázce...</span>
                </div>
              )}

              {qDetails ? (
                <div className="space-y-3 bg-[#FAF7F0] p-3.5 rounded-xl border border-gray-200/60">
                  {/* Optional Image or SVG */}
                  {qDetails.svgContent ? (
                    <div
                      className="p-3 bg-white rounded-xl border border-gray-200 flex justify-center [&>svg]:max-h-56 [&>svg]:w-full [&>svg]:h-auto overflow-x-auto"
                      dangerouslySetInnerHTML={{ __html: sanitizeSvg(qDetails.svgContent) }}
                    />
                  ) : safeQuestionImage ? (
                    <div className="p-2 bg-white rounded-xl border border-gray-200 flex justify-center">
                      <img
                        src={safeQuestionImage}
                        alt="Obrázek k úloze"
                        className="max-h-48 rounded-lg object-contain cursor-pointer hover:scale-[1.01] transition-transform"
                        onClick={() =>
                          window.open(safeQuestionImage, '_blank', 'noopener,noreferrer')
                        }
                        title="Kliknutím otevřete v plné velikosti"
                      />
                    </div>
                  ) : null}

                  {/* Options if choice */}
                  {qDetails.type === 'choice' && qDetails.options && qDetails.options.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="font-bold text-gray-500 block uppercase tracking-wider text-[10px]">
                        Možnosti odpovědí:
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {qDetails.options.map((opt, idx) => {
                          const isCorrect =
                            Boolean(qDetails.correctAnswer) && opt === qDetails.correctAnswer;
                          return (
                            <div
                              key={idx}
                              className={`p-2.5 rounded-lg border flex items-start gap-2 ${
                                isCorrect
                                  ? 'bg-emerald-50 border-emerald-300 font-bold text-emerald-950'
                                  : 'bg-white border-gray-200 text-gray-700'
                              }`}
                            >
                              <span className="w-5 h-5 rounded-md bg-gray-100 flex items-center justify-center font-black text-[10px] text-gray-600 shrink-0 mt-0.5">
                                {String.fromCharCode(65 + idx)}
                              </span>
                              <span className="flex-1 min-w-0 break-words">
                                <MathRenderer content={opt} inline />
                              </span>
                              {isCorrect && (
                                <span className="text-[10px] bg-emerald-600 text-white font-bold px-1.5 py-0.5 rounded shrink-0">
                                  Správně
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Correct answer for open questions */}
                  {qDetails.correctAnswer && qDetails.type === 'open' && (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-950 space-y-1">
                      <span className="font-bold block text-[10px] uppercase tracking-wider text-emerald-800">
                        Správné řešení:
                      </span>
                      <div className="font-bold">
                        <MathRenderer content={qDetails.correctAnswer} />
                      </div>
                    </div>
                  )}

                  {/* Solution for self_check questions (SVG + Image + Text) */}
                  {qDetails.type === 'self_check' &&
                    (qDetails.solutionSvgContent || safeSolutionImage || qDetails.correctAnswer) && (
                      <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-950 space-y-2">
                        <span className="font-bold block text-[10px] uppercase tracking-wider text-amber-800">
                          Vzorové řešení (Self-check):
                        </span>
                        {qDetails.correctAnswer && (
                          <div className="bg-white/80 p-2 rounded-lg border border-amber-200/60">
                            <MathRenderer content={qDetails.correctAnswer} />
                          </div>
                        )}
                        {qDetails.solutionSvgContent && (
                          <div
                            className="p-2.5 bg-white rounded-lg border border-amber-200/80 flex justify-center [&>svg]:max-h-48 [&>svg]:w-full [&>svg]:h-auto overflow-x-auto"
                            dangerouslySetInnerHTML={{
                              __html: sanitizeSvg(qDetails.solutionSvgContent),
                            }}
                          />
                        )}
                        {safeSolutionImage && (
                          <img
                            src={safeSolutionImage}
                            alt="Vzorové řešení"
                            className="max-h-48 rounded-lg object-contain cursor-pointer"
                            onClick={() =>
                              window.open(safeSolutionImage, '_blank', 'noopener,noreferrer')
                            }
                          />
                        )}
                      </div>
                    )}

                  {/* Hint */}
                  {qDetails.hint && (
                    <div className="flex items-start gap-2 text-amber-900 bg-amber-50/70 p-2.5 rounded-lg border border-amber-200/60">
                      <BulbYellowIcon size={16} className="shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <span className="font-bold block text-[10px] uppercase tracking-wider text-amber-800">
                          Nápověda:
                        </span>
                        <MathRenderer content={qDetails.hint} />
                      </div>
                    </div>
                  )}

                  {/* Explanation */}
                  {qDetails.explanation && (
                    <div className="flex items-start gap-2 text-blue-950 bg-blue-50/70 p-2.5 rounded-lg border border-blue-200/60">
                      <InfoPinkIcon size={16} className="shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <span className="font-bold block text-[10px] uppercase tracking-wider text-blue-800">
                          Vysvětlení úlohy:
                        </span>
                        <MathRenderer content={qDetails.explanation} />
                      </div>
                    </div>
                  )}

                  {/* Difficulty & Practice deep-link */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-gray-200/60 text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="text-gray-400 font-semibold">Obtížnost:</span>
                      <span className="font-bold text-gray-700 bg-white px-2 py-0.5 rounded border border-gray-200">
                        {qDetails.difficulty || 'Střední'}
                      </span>
                    </div>

                    {qDetails.subtopicId && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          navigate(buildPracticeQuestionUrl(qDetails.subtopicId, qDetails.id))
                        }
                        className="h-7 text-xs font-bold text-brand-blue hover:text-blue-800 hover:bg-blue-50 rounded-lg flex items-center gap-1 cursor-pointer px-2"
                      >
                        <span>Otevřít úlohu v procvičování</span>
                        <ExternalLink size={12} />
                      </Button>
                    )}
                  </div>
                </div>
              ) : !isLoadingDetails ? (
                <div className="p-3 bg-gray-50 rounded-xl text-gray-500 text-xs flex items-center justify-between gap-2">
                  <span>
                    Tato otázka byla položena k úloze z procvičování:{' '}
                    <strong>{inquiry.topic || 'Obecné'}</strong>.
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => navigate('/practice')}
                    className="h-7 text-xs font-bold rounded-lg cursor-pointer"
                  >
                    Katalog témat
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Multi-turn Conversation Thread & Composer */}
        <InquiryThreadView
          inquiry={inquiry}
          viewerRole="student"
          formatDate={formatDate}
          onUpdated={async () => {
            if (onRefresh) await onRefresh();
          }}
          onMarkAsRead={onMarkAsRead}
          isUnreadForStudent={isUnread}
          compact
        />
      </div>
    );
  };

  const remainingInquiries = sortedInquiries.slice(1);

  return (
    <div ref={sectionRef} className="w-full">
      {/* MAIN CARD: Odpověď od lektora */}
      <Card className="rounded-[1.75rem] sm:rounded-[2.5rem] border-none shadow-xl bg-white p-4 sm:p-6 md:p-8 space-y-6">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shadow-inner">
              <DialogCyanIcon size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-sans font-black text-xl sm:text-2xl text-[#1E1B18]">
                  Odpověď od lektora
                </h3>
                {unreadCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-rose-500 text-white animate-pulse">
                    Nové ({unreadCount})
                  </span>
                )}
              </div>
              <p className="text-gray-400 text-xs font-semibold">
                {inquiries.length > 1
                  ? 'Zobrazuje se nejnovější konverzace. Další můžeš rozbalit níže.'
                  : 'Otázka k úloze z procvičování a konverzace s lektorem'}
              </p>
            </div>
          </div>

          {inquiries.length > 1 && (
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <span className="text-xs font-bold text-gray-500 bg-gray-50 px-3 py-1.5 rounded-xl border border-gray-200/60">
                Celkem dotazů: {inquiries.length}
              </span>
            </div>
          )}
        </div>

        {/* Display only the SINGLE primary inquiry */}
        <div className="space-y-4">{renderInquiryCard(primaryInquiry, true)}</div>

        {/* Action button inside card: expands remaining inquiries inside this card */}
        {remainingInquiries.length > 0 && (
          <div className="space-y-4 pt-1">
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              className="w-full py-3.5 px-5 rounded-2xl bg-[#FAF7F0] hover:bg-amber-50/80 border border-amber-200/80 text-amber-950 font-bold text-xs sm:text-sm flex items-center justify-between transition-all hover:shadow-xs cursor-pointer group"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <DialogCyanIcon size={18} />
                </div>
                <div className="text-left">
                  <p className="font-black text-[#1E1B18] group-hover:text-amber-950">
                    {isExpanded
                      ? 'Sbalit na 1 dotaz'
                      : `Zobrazit další dotazy a odpovědi (${remainingInquiries.length})`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!isExpanded &&
                  unreadCount >
                    (primaryInquiry.status === 'answered' && !primaryInquiry.isReadByStudent
                      ? 1
                      : 0) && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-rose-500 text-white">
                      Nové
                    </span>
                  )}
                <div className="w-7 h-7 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-700 shadow-2xs group-hover:border-amber-300">
                  {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </div>
              </div>
            </button>

            {isExpanded && (
              <div className="space-y-4 pt-2 border-t border-gray-100 animate-in fade-in slide-in-from-top-2 duration-300">
                {/* Filter Tabs if multiple remaining inquiries */}
                {inquiries.length > 2 && (
                  <div className="flex flex-wrap gap-1.5 p-1 bg-[#FAF7F0] rounded-xl border border-gray-200/60 w-fit text-xs">
                    <button
                      type="button"
                      onClick={() => setActiveFilter('all')}
                      className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                        activeFilter === 'all'
                          ? 'bg-white text-[#1E1B18] shadow-xs'
                          : 'text-gray-600 hover:text-black'
                      }`}
                    >
                      Všechny ({inquiries.length})
                    </button>

                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveFilter('unread')}
                        className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1 cursor-pointer ${
                          activeFilter === 'unread'
                            ? 'bg-rose-500 text-white shadow-xs'
                            : 'text-rose-600 hover:bg-rose-50'
                        }`}
                      >
                        <span>Nové</span>
                        <span className="px-1 py-0.2 rounded-full text-[10px] font-black bg-white/20">
                          {unreadCount}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setActiveFilter('answered')}
                      className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1 cursor-pointer ${
                        activeFilter === 'answered'
                          ? 'bg-white text-emerald-800 shadow-xs'
                          : 'text-gray-600 hover:text-emerald-700'
                      }`}
                    >
                      <span>Zodpovězené ({answeredCount})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveFilter('pending')}
                      className={`px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1 cursor-pointer ${
                        activeFilter === 'pending'
                          ? 'bg-white text-amber-800 shadow-xs'
                          : 'text-gray-600 hover:text-amber-800'
                      }`}
                    >
                      <span>Čekající ({pendingCount})</span>
                    </button>
                  </div>
                )}

                {/* List of remaining inquiries */}
                <div className="space-y-4">
                  {(activeFilter === 'all'
                    ? remainingInquiries
                    : filteredInquiries.filter((i) => i.id !== primaryInquiry.id)
                  ).map((inquiry) => renderInquiryCard(inquiry))}
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Full Question Details Modal */}
      <InquiryQuestionModal
        inquiry={modalInquiry}
        isOpen={Boolean(modalInquiry)}
        onClose={() => setModalInquiry(null)}
        viewerRole="student"
        initialQuestion={
          modalInquiry?.questionId ? questionDetailsCache[modalInquiry.questionId] ?? null : null
        }
      />
    </div>
  );
}
