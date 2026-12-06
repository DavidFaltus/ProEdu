import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, RefreshCw, Eye, Pencil, ExternalLink } from 'lucide-react';
import {
  BubbleYellowIcon,
  CorrectCyanIcon,
  TeamBlueIcon,
  BookCyanIcon,
  StarYellowIcon,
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
import { toast } from 'sonner';
import {
  getAllInquiries,
  QuestionInquiry,
  getInquiryLastActivityTime,
  getInquiryThread,
} from '../../services/inquiryService';

export interface InquiriesManagerProps {
  onInquiryUpdated?: () => void | Promise<void>;
}

export default function InquiriesManager({ onInquiryUpdated }: InquiriesManagerProps = {}) {
  const navigate = useNavigate();
  const [inquiries, setInquiries] = useState<QuestionInquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'pending' | 'answered'>('pending');
  const [modalInquiry, setModalInquiry] = useState<QuestionInquiry | null>(null);

  const fetchInquiries = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getAllInquiries();
      setInquiries(data);
    } catch (err) {
      console.error('Error fetching inquiries:', err);
      toast.error('Nepodařilo se načíst dotazy studentů');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInquiries();
  }, [fetchInquiries]);

  const handleInquiryUpdated = useCallback(async () => {
    await fetchInquiries();
    if (onInquiryUpdated) {
      await onInquiryUpdated();
    }
  }, [fetchInquiries, onInquiryUpdated]);

  const pendingInquiries = useMemo(
    () =>
      inquiries
        .filter((i) => i.status === 'pending')
        .sort((a, b) => getInquiryLastActivityTime(b) - getInquiryLastActivityTime(a)),
    [inquiries]
  );

  const answeredInquiries = useMemo(
    () =>
      inquiries
        .filter((i) => i.status === 'answered')
        .sort((a, b) => getInquiryLastActivityTime(b) - getInquiryLastActivityTime(a)),
    [inquiries]
  );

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

  const renderInquiryCard = (inquiry: QuestionInquiry) => {
    const isPending = inquiry.status === 'pending';
    const thread = getInquiryThread(inquiry);
    const isFollowUp = isPending && thread.length > 1;
    const hasRealId = isRealQuestionId(inquiry.questionId);
    const canQuickOpenPractice = Boolean(inquiry.subtopicId && hasRealId);
    const canQuickOpenEditor = Boolean(
      inquiry.subjectId && inquiry.topicId && inquiry.subtopicId && hasRealId
    );

    return (
      <Card
        key={inquiry.id}
        className="rounded-[2rem] border-none shadow-sm bg-white p-6 sm:p-7 space-y-4"
      >
        {/* Inquiry Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm ${
                isPending
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {isPending ? <TeamBlueIcon size={18} /> : <CorrectCyanIcon size={18} />}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-bold text-gray-900 text-base">
                  {inquiry.studentName || 'Student'}
                </h4>
                {inquiry.senderRole === 'teacher' && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-purple-100 text-purple-800 border border-purple-200">
                    Učitel / Test
                  </span>
                )}
                {isFollowUp && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-200">
                    Nová reakce studenta
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-400 font-semibold">
                {formatDate(inquiry.lastMessageAt || inquiry.createdAt)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${
                isPending
                  ? 'bg-amber-50 text-amber-800 border border-amber-200/60'
                  : 'bg-gray-100 text-gray-700'
              }`}
            >
              <BookCyanIcon size={13} /> {inquiry.topic || 'Procvičování'}
            </span>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                isPending
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {isPending ? 'Čeká na odpověď' : 'Zodpovězeno'}
            </span>
          </div>
        </div>

        {/* Question Context */}
        <div className="bg-[#FAF7F0] p-4 rounded-2xl border border-gray-200/70 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-black uppercase tracking-wider text-gray-400">
              Úloha k procvičování
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setModalInquiry(inquiry)}
                className="h-7 px-2.5 rounded-lg border-amber-200 bg-white hover:bg-amber-50 text-amber-900 font-bold text-xs flex items-center gap-1 cursor-pointer"
              >
                <Eye size={12} />
                <span>Zobrazit úlohu</span>
              </Button>

              {canQuickOpenEditor && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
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
                  className="h-7 px-2.5 rounded-lg border-gray-200 bg-white hover:bg-gray-50 text-gray-800 font-bold text-xs flex items-center gap-1 cursor-pointer"
                  title="Otevřít úlohu v editoru otázek"
                >
                  <Pencil size={11} />
                  <span>Otevřít v editoru</span>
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
            className="text-sm font-semibold text-gray-900 leading-relaxed cursor-pointer hover:bg-white/70 rounded-xl p-2 -mx-2 transition-colors"
            title="Kliknutím zobrazíte celé zadání, řešení a odkazy k úloze"
          >
            <MathRenderer content={inquiry.questionText || 'Bez textu zadání'} />
          </div>
        </div>

        {/* Shared Multi-Turn Conversation Thread & Composer */}
        <InquiryThreadView
          inquiry={inquiry}
          viewerRole="teacher"
          formatDate={formatDate}
          onUpdated={handleInquiryUpdated}
        />
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
        <div>
          <h2 className="text-2xl font-display font-black text-[#1E1B18] flex items-center gap-2.5">
            <BubbleYellowIcon size={28} />
            Dotazy studentů z procvičování
          </h2>
          <p className="text-sm text-gray-500 font-medium mt-1">
            Zde můžete reagovat na otázky a nejasnosti, které studenti odeslali během procvičování, a
            vést s nimi navazující konverzaci včetně matematických vzorců.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchInquiries}
            disabled={loading}
            className="rounded-xl font-bold flex items-center gap-2 cursor-pointer h-10 px-4"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>Obnovit</span>
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 p-1.5 bg-gray-100 rounded-2xl w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('pending')}
          className={`px-5 py-2.5 rounded-xl font-bold text-sm transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'pending'
              ? 'bg-white text-[#1E1B18] shadow-sm'
              : 'text-gray-600 hover:text-[#1E1B18]'
          }`}
        >
          <Clock
            size={16}
            className={activeTab === 'pending' ? 'text-amber-600' : 'text-gray-400'}
          />
          <span>Čekající na odpověď</span>
          {pendingInquiries.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-900 ml-1">
              {pendingInquiries.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('answered')}
          className={`px-5 py-2.5 rounded-xl font-bold text-sm transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'answered'
              ? 'bg-white text-[#1E1B18] shadow-sm'
              : 'text-gray-600 hover:text-[#1E1B18]'
          }`}
        >
          <CorrectCyanIcon size={16} />
          <span>Zodpovězené</span>
          {answeredInquiries.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-xs font-black bg-gray-200 text-gray-700 ml-1">
              {answeredInquiries.length}
            </span>
          )}
        </button>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <div className="w-10 h-10 border-4 border-[#1E1B18] border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-500 font-bold text-sm">Načítání dotazů...</p>
        </div>
      ) : activeTab === 'pending' ? (
        pendingInquiries.length === 0 ? (
          <Card className="rounded-[2rem] border-none shadow-sm bg-white p-12 text-center">
            <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto text-2xl mb-3">
              <StarYellowIcon size={28} />
            </div>
            <h3 className="text-xl font-display font-black text-[#1E1B18]">
              Žádné nevyřízené dotazy
            </h3>
            <p className="text-gray-500 text-sm mt-1 max-w-md mx-auto">
              Všechny studentské dotazy z procvičování byly zodpovězeny. Skvělá práce!
            </p>
          </Card>
        ) : (
          <div className="space-y-4">{pendingInquiries.map(renderInquiryCard)}</div>
        )
      ) : answeredInquiries.length === 0 ? (
        <Card className="rounded-[2rem] border-none shadow-sm bg-white p-12 text-center">
          <div className="w-14 h-14 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center mx-auto text-2xl mb-3">
            📭
          </div>
          <h3 className="text-xl font-display font-black text-[#1E1B18]">
            Zatím žádné zodpovězené dotazy
          </h3>
          <p className="text-gray-500 text-sm mt-1 max-w-md mx-auto">
            Jakmile odpovíte na dotaz studenta, zobrazí se v této záložce. Pokud student naváže
            další zprávou, konverzace se automaticky vrátí do čekajících.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">{answeredInquiries.map(renderInquiryCard)}</div>
      )}

      {/* Full Question Details Modal */}
      <InquiryQuestionModal
        inquiry={modalInquiry}
        isOpen={Boolean(modalInquiry)}
        onClose={() => setModalInquiry(null)}
        viewerRole="teacher"
      />
    </div>
  );
}
