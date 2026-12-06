import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Clock,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Eye,
  Pencil,
  ExternalLink,
} from 'lucide-react';
import {
  DialogCyanIcon,
  TeamBlueIcon,
  CorrectCyanIcon,
  BubbleYellowIcon,
} from '../common/CustomIcon';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import MathRenderer from '../common/MathRenderer';
import InquiryQuestionModal, {
  isRealQuestionId,
  buildPracticeQuestionUrl,
  buildTeacherEditorQuestionUrl,
} from '../inquiries/InquiryQuestionModal';
import InquiryThreadView from '../inquiries/InquiryThreadView';
import {
  QuestionInquiry,
  getInquiryLastActivityTime,
} from '../../services/inquiryService';
import { cn } from '../../lib/utils';

interface TeacherInquiriesOverviewProps {
  inquiries: QuestionInquiry[];
  onRefresh: () => Promise<void>;
  onNavigateToTab?: (tab: string) => void;
}

export default function TeacherInquiriesOverview({
  inquiries,
  onRefresh,
  onNavigateToTab,
}: TeacherInquiriesOverviewProps) {
  const navigate = useNavigate();
  const [isExpanded, setIsExpanded] = useState(false);
  const [modalInquiry, setModalInquiry] = useState<QuestionInquiry | null>(null);

  // Sort: pending first, then newest activity desc
  const sortedInquiries = useMemo(() => {
    if (!inquiries || inquiries.length === 0) return [];
    return [...inquiries].sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (b.status === 'pending' && a.status !== 'pending') return 1;
      return getInquiryLastActivityTime(b) - getInquiryLastActivityTime(a);
    });
  }, [inquiries]);

  if (!inquiries || inquiries.length === 0) {
    return (
      <Card className="rounded-[1.75rem] sm:rounded-[2.5rem] border-none shadow-xl bg-white p-5 sm:p-8 space-y-4 w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shadow-inner">
              <DialogCyanIcon size={22} />
            </div>
            <div>
              <h3 className="font-sans font-black text-xl sm:text-2xl text-[#1E1B18]">
                Dotazy od studentů
              </h3>
              <p className="text-gray-400 text-xs font-semibold">
                Žádné nevyřízené dotazy
              </p>
            </div>
          </div>

          {onNavigateToTab && (
            <button
              type="button"
              onClick={() => onNavigateToTab('inquiries')}
              className="text-xs font-bold text-brand-blue hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Správa v administraci</span>
              <ArrowRight size={13} />
            </button>
          )}
        </div>

        <div className="bg-[#FAF7F0] rounded-2xl p-5 text-center text-gray-500 font-medium text-xs sm:text-sm border border-gray-200/60">
          Nemáte žádné čekající dotazy od studentů. Jakmile student odešle dotaz z procvičování,
          zobrazí se zde.
        </div>
      </Card>
    );
  }

  const pendingCount = inquiries.filter((i) => i.status === 'pending').length;
  const primaryInquiry = sortedInquiries[0];
  const remainingInquiries = sortedInquiries.slice(1);

  const formatDate = (val: any) => {
    if (!val) return '';
    try {
      const date = val.toDate ? val.toDate() : new Date(val.seconds ? val.seconds * 1000 : val);
      return date.toLocaleDateString('cs-CZ', {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const renderInquiryCard = (inquiry: QuestionInquiry, isPrimary = false) => {
    const isAnswered = inquiry.status === 'answered';
    const hasRealId = isRealQuestionId(inquiry.questionId);
    const canQuickOpenPractice = Boolean(inquiry.subtopicId && hasRealId);
    const canQuickOpenEditor = Boolean(
      inquiry.subjectId && inquiry.topicId && inquiry.subtopicId && hasRealId
    );

    return (
      <div
        key={inquiry.id}
        className={cn(
          'rounded-3xl p-5 sm:p-6 transition-all border space-y-4',
          !isAnswered
            ? 'border-amber-300 bg-amber-50/40 shadow-xs'
            : isPrimary
              ? 'border-gray-200/80 bg-white shadow-xs'
              : 'border-gray-200/60 bg-[#FAF7F0]/40 hover:border-gray-300'
        )}
      >
        {/* Header of single inquiry card */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-3 py-1 rounded-full text-xs font-black bg-white text-gray-800 border border-gray-200 shadow-2xs flex items-center gap-1.5">
              <TeamBlueIcon size={14} />
              <span>{inquiry.studentName || 'Student'}</span>
            </span>

            {inquiry.senderRole === 'teacher' && (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-purple-100 text-purple-800 border border-purple-200">
                Učitel / Test
              </span>
            )}

            <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white/80 border border-gray-200 text-gray-600">
              {inquiry.topic || 'Procvičování'}
            </span>

            <span className="text-xs text-gray-400 font-semibold flex items-center gap-1">
              <Clock size={12} />
              {formatDate(inquiry.lastMessageAt || inquiry.createdAt)}
            </span>
          </div>

          <div>
            {!isAnswered ? (
              <span className="px-3 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-900 flex items-center gap-1.5 shadow-2xs animate-pulse">
                <Clock size={13} /> Čeká na tvou odpověď
              </span>
            ) : (
              <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 flex items-center gap-1.5 shadow-2xs">
                <CorrectCyanIcon size={14} /> Zodpovězeno
              </span>
            )}
          </div>
        </div>

        {/* Referenced Question Context Box */}
        <div className="bg-white rounded-2xl border border-gray-200/80 p-3.5 sm:p-4 space-y-2 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-gray-400">
              <BubbleYellowIcon size={14} />
              <span>Úloha k procvičování</span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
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

              {canQuickOpenEditor && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    navigate(
                      buildTeacherEditorQuestionUrl(
                        inquiry.subjectId!,
                        inquiry.topicId!,
                        inquiry.subtopicId!,
                        inquiry.questionId
                      )
                    )
                  }
                  className="h-7 px-2 rounded-lg text-xs font-bold text-gray-700 hover:text-black hover:bg-gray-100 flex items-center gap-1 cursor-pointer"
                  title="Otevřít úlohu v editoru otázek"
                >
                  <Pencil size={11} />
                  <span>Editor</span>
                </Button>
              )}

              {canQuickOpenPractice && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    navigate(buildPracticeQuestionUrl(inquiry.subtopicId!, inquiry.questionId))
                  }
                  className="h-7 px-2 rounded-lg text-xs font-bold text-brand-blue hover:text-blue-800 hover:bg-blue-50 flex items-center gap-1 cursor-pointer"
                  title="Otevřít úlohu v procvičování"
                >
                  <ExternalLink size={11} />
                  <span>Procvičování</span>
                </Button>
              )}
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
            className="text-sm font-bold text-gray-900 leading-relaxed cursor-pointer hover:bg-[#FAF7F0]/80 rounded-xl p-2 -mx-2 transition-colors"
            title="Kliknutím zobrazíš celé zadání a podrobnosti úlohy"
          >
            <MathRenderer content={inquiry.questionText || 'Bez textu zadání'} />
          </div>
        </div>

        {/* Multi-turn Conversation Thread & Composer */}
        <InquiryThreadView
          inquiry={inquiry}
          viewerRole="teacher"
          formatDate={formatDate}
          onUpdated={onRefresh}
          compact
        />
      </div>
    );
  };

  return (
    <>
      <Card className="rounded-[2.5rem] border-none shadow-xl bg-white p-6 sm:p-8 space-y-6 w-full">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shadow-inner">
              <DialogCyanIcon size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-sans font-black text-xl sm:text-2xl text-[#1E1B18]">
                  Dotaz od studenta
                </h3>
                {pendingCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-rose-500 text-white animate-pulse">
                    K vyřízení ({pendingCount})
                  </span>
                )}
              </div>
              <p className="text-gray-400 text-xs font-semibold">
                {inquiries.length > 1
                  ? 'Zobrazuje se nejnovější konverzace. Další můžeš rozbalit níže.'
                  : 'Otázka od studenta z procvičování k vyřízení'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {onNavigateToTab && (
              <button
                type="button"
                onClick={() => onNavigateToTab('inquiries')}
                className="text-xs font-bold text-brand-blue hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>Všechny dotazy</span>
                <ArrowRight size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Primary single inquiry */}
        <div className="space-y-4">{renderInquiryCard(primaryInquiry, true)}</div>

        {/* Expand/Collapse Toggle inside card */}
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
                <span className="font-black text-[#1E1B18] group-hover:text-amber-950">
                  {isExpanded
                    ? 'Sbalit na 1 dotaz'
                    : `Zobrazit další dotazy od studentů (${remainingInquiries.length})`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {!isExpanded &&
                  pendingCount > (primaryInquiry.status === 'pending' ? 1 : 0) && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-rose-500 text-white">
                      K vyřízení
                    </span>
                  )}
                <div className="w-7 h-7 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-700 shadow-2xs group-hover:border-amber-300">
                  {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </div>
              </div>
            </button>

            {isExpanded && (
              <div className="space-y-4 pt-2 border-t border-gray-100 animate-in fade-in slide-in-from-top-2 duration-300">
                {remainingInquiries.map((inquiry) => renderInquiryCard(inquiry, false))}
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
        viewerRole="teacher"
      />
    </>
  );
}
