import React, { useMemo, useRef, useState } from 'react';
import {
  Send,
  Sigma,
  Eye,
  EyeOff,
  Edit3,
  Check,
  X,
  AlertTriangle,
  Clock,
  MessageSquare,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import MathRenderer from '../common/MathRenderer';
import QuickFormulaToolbar from '../admin/QuickFormulaToolbar';
import {
  StarYellowIcon,
  TeamBlueIcon,
  CorrectCyanIcon,
} from '../common/CustomIcon';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import { validateLatexSyntax } from '../../utils/mathPreprocessor';
import { insertFormulaSnippet, preserveMathLineBreaks } from '../../utils/formulaInsert';
import {
  QuestionInquiry,
  MAX_INQUIRY_COMMENT_LENGTH,
  MAX_INQUIRY_MESSAGES,
  getInquiryThread,
  appendStudentReply,
  replyToInquiry,
  editLastTeacherReply,
} from '../../services/inquiryService';

export interface InquiryThreadViewProps {
  inquiry: QuestionInquiry;
  viewerRole: 'student' | 'teacher';
  formatDate: (val: any) => string;
  onUpdated: () => Promise<void> | void;
  compact?: boolean;
  onMarkAsRead?: (inquiryId: string) => Promise<void>;
  isUnreadForStudent?: boolean;
}

function formatMessageCountCz(count: number): string {
  if (count === 1) return '1 zpráva';
  if (count >= 2 && count <= 4) return `${count} zprávy`;
  return `${count} zpráv`;
}

export default function InquiryThreadView({
  inquiry,
  viewerRole,
  formatDate,
  onUpdated,
  compact = false,
  onMarkAsRead,
  isUnreadForStudent = false,
}: InquiryThreadViewProps) {
  const { user, profile } = useAuth();

  // New message composer state
  const [replyText, setReplyText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showFormulaToolbar, setShowFormulaToolbar] = useState(false);
  const [previewToggle, setPreviewToggle] = useState<boolean | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  // Teacher inline edit state for their latest reply
  const [isEditingLastTeacher, setIsEditingLastTeacher] = useState(false);
  const [editText, setEditText] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [showEditToolbar, setShowEditToolbar] = useState(false);
  const [editPreviewToggle, setEditPreviewToggle] = useState<boolean | null>(null);
  const editTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const thread = useMemo(() => getInquiryThread(inquiry), [inquiry]);

  // Index of the latest teacher reply (never index 0, which is the opening question comment)
  const lastTeacherMessageIndex = useMemo(() => {
    for (let i = thread.length - 1; i >= 1; i--) {
      if (thread[i].senderRole === 'teacher') {
        return i;
      }
    }
    return -1;
  }, [thread]);

  const storedMessagesCount = inquiry.messages?.length ?? 0;
  const legacyReplyMigrationCount =
    viewerRole === 'teacher' && inquiry.schemaVersion !== 2 && inquiry.reply?.trim() ? 1 : 0;
  const isLimitReached = storedMessagesCount + legacyReplyMigrationCount >= MAX_INQUIRY_MESSAGES;

  // Math preview + validation for main composer
  const composerHasMath = useMemo(() => /[$\\]/.test(replyText), [replyText]);
  const showComposerPreview =
    replyText.trim().length > 0 && (previewToggle !== null ? previewToggle : composerHasMath);
  const composerLatexCheck = useMemo(
    () => (replyText.trim() ? validateLatexSyntax(replyText) : { isValid: true }),
    [replyText]
  );

  // Math preview + validation for inline teacher edit
  const editHasMath = useMemo(() => /[$\\]/.test(editText), [editText]);
  const showEditPreview =
    editText.trim().length > 0 && (editPreviewToggle !== null ? editPreviewToggle : editHasMath);
  const editLatexCheck = useMemo(
    () => (editText.trim() ? validateLatexSyntax(editText) : { isValid: true }),
    [editText]
  );

  const resolveSenderName = () => {
    if (viewerRole === 'teacher') {
      return profile?.name || user?.displayName || user?.email || 'Lektor';
    }
    return profile?.name || user?.displayName || inquiry.studentName || 'Student';
  };

  const handleInsertComposerFormula = (snippet: string) => {
    const el = composerRef.current;
    const { nextValue, nextCursorPos } = insertFormulaSnippet(el, replyText, snippet);
    const bounded = nextValue.slice(0, MAX_INQUIRY_COMMENT_LENGTH);
    setReplyText(bounded);
    requestAnimationFrame(() => {
      if (!composerRef.current) return;
      composerRef.current.focus();
      const clampedPos = Math.min(nextCursorPos, bounded.length);
      try {
        composerRef.current.setSelectionRange(clampedPos, clampedPos);
      } catch {
        // ignore selection range errors on unsupported inputs
      }
    });
  };

  const handleInsertEditFormula = (snippet: string) => {
    const el = editTextareaRef.current;
    const { nextValue, nextCursorPos } = insertFormulaSnippet(el, editText, snippet);
    const bounded = nextValue.slice(0, MAX_INQUIRY_COMMENT_LENGTH);
    setEditText(bounded);
    requestAnimationFrame(() => {
      if (!editTextareaRef.current) return;
      editTextareaRef.current.focus();
      const clampedPos = Math.min(nextCursorPos, bounded.length);
      try {
        editTextareaRef.current.setSelectionRange(clampedPos, clampedPos);
      } catch {
        // ignore
      }
    });
  };

  const handleSendMessage = async () => {
    const trimmed = replyText.trim();
    if (!trimmed) {
      toast.error('Prosím napiš text zprávy.');
      return;
    }
    if (trimmed.length > MAX_INQUIRY_COMMENT_LENGTH) {
      toast.error(`Zpráva může mít maximálně ${MAX_INQUIRY_COMMENT_LENGTH} znaků.`);
      return;
    }
    if (!user) {
      toast.error('Nejste přihlášen.');
      return;
    }
    if (isLimitReached) {
      toast.error(`Konverzace dosáhla limitu ${MAX_INQUIRY_MESSAGES} zpráv.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const senderName = resolveSenderName();
      if (viewerRole === 'teacher') {
        await replyToInquiry(inquiry.id, trimmed, user.uid, senderName);
        toast.success('Odpověď byla úspěšně odeslána studentovi.');
      } else {
        await appendStudentReply(inquiry.id, trimmed, user.uid, senderName);
        toast.success('Zpráva byla odeslána lektorovi.');
      }
      setReplyText('');
      setPreviewToggle(null);
      setShowFormulaToolbar(false);
      await onUpdated();
    } catch (err: any) {
      console.error('Error sending inquiry message:', err);
      toast.error(err?.message || 'Nepodařilo se odeslat zprávu.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartEditLastTeacher = (currentText: string) => {
    setEditText(currentText);
    setEditPreviewToggle(null);
    setShowEditToolbar(false);
    setIsEditingLastTeacher(true);
  };

  const handleSaveEditLastTeacher = async () => {
    const trimmed = editText.trim();
    if (!trimmed) {
      toast.error('Odpověď nesmí být prázdná.');
      return;
    }
    if (trimmed.length > MAX_INQUIRY_COMMENT_LENGTH) {
      toast.error(`Odpověď může mít maximálně ${MAX_INQUIRY_COMMENT_LENGTH} znaků.`);
      return;
    }
    if (!user) {
      toast.error('Nejste přihlášen.');
      return;
    }

    setIsSavingEdit(true);
    try {
      const teacherName = resolveSenderName();
      await editLastTeacherReply(inquiry.id, trimmed, user.uid, teacherName);
      toast.success('Poslední odpověď byla upravena.');
      setIsEditingLastTeacher(false);
      setEditPreviewToggle(null);
      setShowEditToolbar(false);
      await onUpdated();
    } catch (err: any) {
      console.error('Error editing last teacher reply:', err);
      toast.error(err?.message || 'Nepodařilo se upravit odpověď.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!isSubmitting && replyText.trim()) {
        void handleSendMessage();
      }
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Thread Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-gray-400">
          <MessageSquare size={13} />
          <span>Konverzace ({formatMessageCountCz(thread.length)})</span>
        </div>

        {viewerRole === 'student' && inquiry.status === 'answered' && (
          <div>
            {isUnreadForStudent && onMarkAsRead ? (
              <Button
                type="button"
                size="sm"
                onClick={() => onMarkAsRead(inquiry.id)}
                className="h-8 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <CorrectCyanIcon size={14} />
                <span>Označit jako přečtené</span>
              </Button>
            ) : (
              <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                <CorrectCyanIcon size={14} /> Přečteno
              </span>
            )}
          </div>
        )}
      </div>

      {/* Chronological Message Bubbles */}
      <div className={cn('space-y-2.5', compact ? 'max-h-[420px] overflow-y-auto pr-0.5' : '')}>
        {thread.map((msg, idx) => {
          const isOpeningPrompt = idx === 0;
          const isTeacherBubble = !isOpeningPrompt && msg.senderRole === 'teacher';
          const isEditableTeacherReply =
            viewerRole === 'teacher' && idx === lastTeacherMessageIndex;
          const isOwnBubble =
            (viewerRole === 'teacher' && isTeacherBubble) ||
            (viewerRole === 'student' && !isTeacherBubble);

          const displayName = isTeacherBubble
            ? viewerRole === 'teacher'
              ? `${msg.senderName || 'Lektor'} (Ty)`
              : msg.senderName || 'Lektor'
            : viewerRole === 'student'
              ? 'Ty'
              : msg.senderName || inquiry.studentName || 'Student';

          return (
            <div
              key={msg.id || `${idx}`}
              className={cn(
                'rounded-2xl border p-3.5 sm:p-4 space-y-2 transition-colors',
                isTeacherBubble
                  ? 'bg-[#ECFDF5] border-emerald-200/90 text-emerald-950'
                  : 'bg-[#FAF7F0] border-amber-200/70 text-[#1E1B18]'
              )}
            >
              {/* Bubble Metadata Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  {isTeacherBubble ? (
                    <StarYellowIcon size={15} className="shrink-0" />
                  ) : (
                    <TeamBlueIcon size={14} className="shrink-0" />
                  )}

                  <span
                    className={cn(
                      'text-xs font-black',
                      isTeacherBubble ? 'text-emerald-900' : 'text-[#1E1B18]'
                    )}
                  >
                    {displayName}
                  </span>

                  <span
                    className={cn(
                      'px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider',
                      isTeacherBubble
                        ? 'bg-emerald-100 text-emerald-800'
                        : isOpeningPrompt
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-white text-gray-600 border border-gray-200/80'
                    )}
                  >
                    {isTeacherBubble
                      ? 'Lektor'
                      : isOpeningPrompt
                        ? 'Úvodní dotaz'
                        : isOwnBubble
                          ? 'Doplnění'
                          : 'Student'}
                  </span>

                  {msg.createdAt && (
                    <span
                      className={cn(
                        'text-[11px] font-semibold',
                        isTeacherBubble ? 'text-emerald-700/75' : 'text-gray-400'
                      )}
                    >
                      {formatDate(msg.createdAt)}
                    </span>
                  )}
                </div>

                {isEditableTeacherReply && !isEditingLastTeacher && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleStartEditLastTeacher(msg.text)}
                    className="h-7 px-2 text-xs font-bold text-emerald-800 hover:text-emerald-950 hover:bg-emerald-100/80 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 size={12} />
                    <span>Upravit</span>
                  </Button>
                )}
              </div>

              {/* Bubble Body or Inline Edit Mode */}
              {isEditableTeacherReply && isEditingLastTeacher ? (
                <div className="space-y-2.5 bg-white/95 rounded-xl p-3 border border-emerald-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowEditToolbar((prev) => !prev)}
                        className={cn(
                          'px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 cursor-pointer transition-colors',
                          showEditToolbar
                            ? 'bg-amber-100 border-amber-300 text-amber-950'
                            : 'bg-[#FAF7F0] border-gray-200 text-gray-700 hover:border-amber-300'
                        )}
                      >
                        <Sigma size={12} />
                        <span>Vzorce</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditPreviewToggle(!showEditPreview)}
                        className={cn(
                          'px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 cursor-pointer transition-colors',
                          showEditPreview
                            ? 'bg-blue-50 border-blue-200 text-blue-800'
                            : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'
                        )}
                      >
                        {showEditPreview ? <EyeOff size={12} /> : <Eye size={12} />}
                        <span>{showEditPreview ? 'Skrýt náhled' : 'Náhled'}</span>
                      </button>
                    </div>

                    <span
                      className={cn(
                        'text-[11px] font-bold tabular-nums',
                        editText.length > MAX_INQUIRY_COMMENT_LENGTH
                          ? 'text-rose-600'
                          : editText.length > MAX_INQUIRY_COMMENT_LENGTH - 200
                            ? 'text-amber-700'
                            : 'text-gray-400'
                      )}
                    >
                      {editText.length} / {MAX_INQUIRY_COMMENT_LENGTH}
                    </span>
                  </div>

                  {showEditToolbar && (
                    <QuickFormulaToolbar size="xs" onInsert={handleInsertEditFormula} />
                  )}

                  <Textarea
                    ref={editTextareaRef}
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    maxLength={MAX_INQUIRY_COMMENT_LENGTH}
                    className="min-h-[88px] text-sm rounded-xl bg-white border-gray-200 focus:border-emerald-500 resize-y"
                  />

                  {!editLatexCheck.isValid && (
                    <div className="flex items-start gap-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                      <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                      <span>{editLatexCheck.error}</span>
                    </div>
                  )}

                  {showEditPreview && (
                    <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200/80 space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 block">
                        Náhled upravené odpovědi:
                      </span>
                      <div className="text-sm font-medium text-emerald-950 leading-relaxed break-words">
                        <MathRenderer content={preserveMathLineBreaks(editText)} />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isSavingEdit}
                      onClick={() => setIsEditingLastTeacher(false)}
                      className="rounded-xl font-bold text-xs h-8 px-3 flex items-center gap-1 cursor-pointer"
                    >
                      <X size={13} />
                      <span>Zrušit</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        isSavingEdit ||
                        !editText.trim() ||
                        editText.trim().length > MAX_INQUIRY_COMMENT_LENGTH
                      }
                      onClick={handleSaveEditLastTeacher}
                      className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs h-8 px-3.5 flex items-center gap-1 cursor-pointer"
                    >
                      <Check size={13} />
                      <span>{isSavingEdit ? 'Ukládám...' : 'Uložit úpravu'}</span>
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  className={cn(
                    'text-sm leading-relaxed break-words rounded-xl px-3.5 py-2.5',
                    isTeacherBubble
                      ? 'bg-white/80 border border-emerald-100 font-medium text-emerald-950'
                      : 'bg-white/75 border border-amber-200/40 font-medium text-gray-800'
                  )}
                >
                  <MathRenderer content={preserveMathLineBreaks(msg.text)} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Subtle status info for student when waiting on teacher */}
      {viewerRole === 'student' && inquiry.status === 'pending' && (
        <div className="bg-amber-50/70 border border-amber-200/70 rounded-xl px-3.5 py-2.5 text-xs font-medium text-amber-900 flex items-center gap-2">
          <Clock size={14} className="text-amber-600 shrink-0" />
          <span>
            Dotaz čeká na odpověď lektora. Kdykoliv můžeš dopsat další upřesnění níže.
          </span>
        </div>
      )}

      {/* Reply Composer (always available up to MAX_INQUIRY_MESSAGES) */}
      {isLimitReached ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs font-semibold text-amber-900 flex items-start gap-2">
          <AlertTriangle size={15} className="text-amber-600 shrink-0 mt-0.5" />
          <span>
            Tato konverzace dosáhla maximálního limitu {MAX_INQUIRY_MESSAGES} zpráv. Pokud potřebuješ
            řešit další dotaz, otevři prosím nový dotaz přímo u úlohy v procvičování.
          </span>
        </div>
      ) : (
        <div className="rounded-2xl border border-gray-200/90 bg-white p-3.5 sm:p-4 space-y-2.5 shadow-2xs">
          {/* Composer Header & Toolbar Toggles */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={`inquiry-reply-${inquiry.id}`}
              className="text-xs font-black text-gray-700"
            >
              {viewerRole === 'teacher'
                ? inquiry.status === 'pending'
                  ? 'Napsat odpověď studentovi:'
                  : 'Přidat další zprávu studentovi:'
                : 'Napsat odpověď nebo doplňující dotaz:'}
            </label>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setShowFormulaToolbar((prev) => !prev)}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 cursor-pointer transition-colors',
                  showFormulaToolbar
                    ? 'bg-amber-100 border-amber-300 text-amber-950'
                    : 'bg-[#FAF7F0] border-gray-200 text-gray-700 hover:border-amber-300'
                )}
                title="Zobrazit nebo skrýt lištu pro vkládání matematických vzorců"
              >
                <Sigma size={12} />
                <span>Vzorce</span>
              </button>

              <button
                type="button"
                onClick={() => setPreviewToggle(!showComposerPreview)}
                disabled={!replyText.trim()}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
                  showComposerPreview
                    ? 'bg-blue-50 border-blue-200 text-blue-800'
                    : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'
                )}
                title="Zobrazit nebo skrýt živý náhled formátování a rovnic"
              >
                {showComposerPreview ? <EyeOff size={12} /> : <Eye size={12} />}
                <span>{showComposerPreview ? 'Skrýt náhled' : 'Náhled'}</span>
              </button>

              <span
                className={cn(
                  'text-[11px] font-bold tabular-nums pl-1',
                  replyText.length > MAX_INQUIRY_COMMENT_LENGTH
                    ? 'text-rose-600'
                    : replyText.length > MAX_INQUIRY_COMMENT_LENGTH - 200
                      ? 'text-amber-700'
                      : 'text-gray-400'
                )}
              >
                {replyText.length} / {MAX_INQUIRY_COMMENT_LENGTH}
              </span>
            </div>
          </div>

          {/* Toggleable Math Formula Toolbar */}
          {showFormulaToolbar && (
            <QuickFormulaToolbar size="xs" onInsert={handleInsertComposerFormula} />
          )}

          {/* Textarea */}
          <Textarea
            id={`inquiry-reply-${inquiry.id}`}
            ref={composerRef}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            onKeyDown={handleComposerKeyDown}
            maxLength={MAX_INQUIRY_COMMENT_LENGTH}
            placeholder={
              viewerRole === 'teacher'
                ? 'Vysvětli studentovi postup, napiš vzorec ($\\frac{a}{b}$) nebo radu...'
                : 'Doptat se na detail postupu, napsat svůj výpočet ($x^2 + 1$) nebo reagovat na odpověď...'
            }
            className={cn(
              'text-sm rounded-xl bg-gray-50/60 border-gray-200 focus:bg-white focus:border-[#1E1B18] resize-y',
              compact ? 'min-h-[76px]' : 'min-h-[96px]'
            )}
          />

          {/* Inline LaTeX Validation Warning */}
          {!composerLatexCheck.isValid && (
            <div className="flex items-start gap-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span>{composerLatexCheck.error}</span>
            </div>
          )}

          {/* Live Math Preview */}
          {showComposerPreview && (
            <div className="p-3 rounded-xl bg-amber-50/50 border border-amber-200/80 space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 block">
                Živý náhled zprávy:
              </span>
              <div className="text-sm font-medium text-[#1E1B18] leading-relaxed break-words">
                <MathRenderer content={preserveMathLineBreaks(replyText)} />
              </div>
            </div>
          )}

          {/* Send Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] text-gray-400 font-medium">
              Tip: pro matematiku použij <code className="font-mono text-gray-600">$vzorec$</code>{' '}
              nebo tlačítko Vzorce (Ctrl+Enter odešle)
            </span>

            <Button
              type="button"
              size="sm"
              disabled={
                isSubmitting ||
                !replyText.trim() ||
                replyText.trim().length > MAX_INQUIRY_COMMENT_LENGTH
              }
              onClick={handleSendMessage}
              className="rounded-xl bg-[#1E1B18] hover:bg-black text-white font-bold text-xs h-9 px-4 flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-40"
            >
              <Send size={13} />
              <span>
                {isSubmitting
                  ? 'Odesílám...'
                  : viewerRole === 'teacher'
                    ? 'Odeslat odpověď'
                    : 'Odeslat zprávu'}
              </span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
