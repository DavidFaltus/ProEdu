import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../../ui/dialog';
import {
  adminDeleteCermatAttempt,
  adminFetchCermatAttemptDetail,
  adminUpdateCermatAttemptGrade,
} from '../../../services/cermatTestService';
import { evaluateCermatTest } from '../../../utils/cermatEvaluator';
import { CermatQuestionRenderer } from '../../cermat/CermatQuestionRenderer';
import { CermatContentRenderer } from '../../cermat/CermatContentRenderer';
import type {
  CermatQuestionEvaluation,
  CermatTest,
  CermatUserAttempt,
} from '../../../types/cermat';
import {
  BookCyanIcon,
  CalendarBlueIcon,
  CorrectCyanIcon,
  InfoPinkIcon,
  StreakYellowIcon,
  SurveyBlueIcon,
  WrongPinkIcon,
} from '../../common/CustomIcon';
import { cn } from '../../../lib/utils';

type DetailFilter = 'all' | 'incorrect_partial' | 'correct' | 'manual_check';

interface CermatAttemptDetailModalProps {
  attemptId: string | null;
  onClose: () => void;
  onUpdated?: (attempt: CermatUserAttempt) => void;
  onDeleted?: (attemptId: string) => void;
}

function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  return new Intl.DateTimeFormat('cs-CZ', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export const CermatAttemptDetailModal: React.FC<CermatAttemptDetailModalProps> = ({
  attemptId,
  onClose,
  onUpdated,
  onDeleted,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<CermatUserAttempt | null>(null);
  const [student, setStudent] = useState<{
    uid: string;
    name: string;
    email: string;
    role: string;
  } | null>(null);
  const [test, setTest] = useState<CermatTest | null>(null);

  const [filter, setFilter] = useState<DetailFilter>('all');
  const [expandedContexts, setExpandedContexts] = useState<Record<string, boolean>>({});

  // Teacher grading draft state
  const [teacherFeedback, setTeacherFeedback] = useState('');
  const [pointDrafts, setPointDrafts] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!attemptId) {
      setAttempt(null);
      setStudent(null);
      setTest(null);
      setError(null);
      setConfirmDelete(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setFilter('all');
    setExpandedContexts({});
    setConfirmDelete(false);

    adminFetchCermatAttemptDetail(attemptId)
      .then((data) => {
        if (cancelled) return;
        setAttempt(data.attempt);
        setStudent(data.student);
        setTest(data.test);
        setTeacherFeedback(data.attempt.teacherFeedback || '');

        const initialPoints: Record<string, string> = {};
        const initialNotes: Record<string, string> = {};
        const results =
          data.attempt.questionResults && Object.keys(data.attempt.questionResults).length > 0
            ? data.attempt.questionResults
            : data.test
              ? evaluateCermatTest(
                  data.test,
                  data.attempt.answers || {},
                  data.attempt.selfAssessments || {}
                ).questionResults
              : {};

        for (const [qId, ev] of Object.entries(results)) {
          initialPoints[qId] = String(ev.earnedPoints ?? 0);
          if (ev.teacherNote) {
            initialNotes[qId] = ev.teacherNote;
          }
        }
        setPointDrafts(initialPoints);
        setNoteDrafts(initialNotes);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Nepodařilo se načíst detail pokusu.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [attemptId]);

  const baseEvaluations = useMemo<Record<string, CermatQuestionEvaluation>>(() => {
    if (!attempt) return {};
    if (attempt.questionResults && Object.keys(attempt.questionResults).length > 0) {
      return attempt.questionResults;
    }
    if (test) {
      return evaluateCermatTest(test, attempt.answers || {}, attempt.selfAssessments || {})
        .questionResults;
    }
    return {};
  }, [attempt, test]);

  const liveTotals = useMemo(() => {
    if (!test || !attempt) {
      return { score: attempt?.score ?? 0, maxScore: attempt?.maxScore ?? 50, percentage: attempt?.percentage ?? 0 };
    }
    let sum = 0;
    for (const q of test.questions) {
      const rawDraft = pointDrafts[q.id];
      const parsed = rawDraft !== undefined && rawDraft.trim() !== '' ? Number(rawDraft.replace(',', '.')) : NaN;
      const pts = Number.isFinite(parsed)
        ? Math.max(0, Math.min(q.maxPoints, parsed))
        : (baseEvaluations[q.id]?.earnedPoints ?? 0);
      sum += pts;
    }
    const maxScore = test.maxPoints || attempt.maxScore || 50;
    const score = Math.max(0, Math.min(maxScore, Math.round(sum * 100) / 100));
    const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
    return { score, maxScore, percentage };
  }, [test, attempt, pointDrafts, baseEvaluations]);

  const hasUnsavedChanges = useMemo(() => {
    if (!attempt || !test) return false;
    if ((teacherFeedback || '').trim() !== (attempt.teacherFeedback || '').trim()) return true;
    for (const q of test.questions) {
      const ev = baseEvaluations[q.id];
      const currentPts = ev?.earnedPoints ?? 0;
      const draftPtsRaw = pointDrafts[q.id];
      if (draftPtsRaw !== undefined && draftPtsRaw.trim() !== '') {
        const parsed = Number(draftPtsRaw.replace(',', '.'));
        if (Number.isFinite(parsed) && Math.round(parsed * 100) / 100 !== currentPts) {
          return true;
        }
      }
      const currentNote = (ev?.teacherNote || '').trim();
      const draftNote = (noteDrafts[q.id] || '').trim();
      if (draftNote !== currentNote) return true;
    }
    return false;
  }, [attempt, test, teacherFeedback, baseEvaluations, pointDrafts, noteDrafts]);

  const stats = useMemo(() => {
    if (!test) return { correct: 0, incorrectPartial: 0, manualCheck: 0 };
    let correct = 0;
    let incorrectPartial = 0;
    let manualCheck = 0;
    for (const q of test.questions) {
      const ev = baseEvaluations[q.id];
      if (ev?.status === 'correct') correct++;
      else if (ev?.status === 'partial' || ev?.status === 'incorrect' || ev?.status === 'unanswered') {
        incorrectPartial++;
      }
      if (
        q.type === 'geometry_construction' ||
        q.type === 'open_math_step_by_step' ||
        ev?.status === 'pending_self_assessment' ||
        ev?.teacherAdjustedPoints !== undefined
      ) {
        manualCheck++;
      }
    }
    return { correct, incorrectPartial, manualCheck };
  }, [test, baseEvaluations]);

  const filteredQuestions = useMemo(() => {
    if (!test) return [];
    return test.questions.filter((q) => {
      const ev = baseEvaluations[q.id];
      switch (filter) {
        case 'all':
          return true;
        case 'correct':
          return ev?.status === 'correct';
        case 'incorrect_partial':
          return (
            ev?.status === 'incorrect' ||
            ev?.status === 'partial' ||
            ev?.status === 'unanswered'
          );
        case 'manual_check':
          return (
            q.type === 'geometry_construction' ||
            q.type === 'open_math_step_by_step' ||
            ev?.status === 'pending_self_assessment' ||
            ev?.teacherAdjustedPoints !== undefined
          );
      }
    });
  }, [test, baseEvaluations, filter]);

  const handleSaveGrading = async () => {
    if (!attempt || !test) return;

    const questionOverrides: Record<string, { earnedPoints?: number; teacherNote?: string }> = {};

    for (const q of test.questions) {
      const ev = baseEvaluations[q.id];
      const origPts = ev?.earnedPoints ?? 0;
      const origNote = (ev?.teacherNote || '').trim();
      const draftPtsStr = (pointDrafts[q.id] ?? '').trim();
      const draftNote = (noteDrafts[q.id] ?? '').trim();

      const entry: { earnedPoints?: number; teacherNote?: string } = {};
      if (draftPtsStr !== '') {
        const parsed = Number(draftPtsStr.replace(',', '.'));
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > q.maxPoints) {
          toast.error(`Body u úlohy ${q.displayNumber} musí být číslo v rozmezí 0–${q.maxPoints}.`);
          return;
        }
        const rounded = Math.round(parsed * 100) / 100;
        if (rounded !== origPts) {
          entry.earnedPoints = rounded;
        }
      }
      if (draftNote !== origNote) {
        entry.teacherNote = draftNote;
      }

      if (entry.earnedPoints !== undefined || entry.teacherNote !== undefined) {
        questionOverrides[q.id] = entry;
      }
    }

    setSaving(true);
    try {
      const updated = await adminUpdateCermatAttemptGrade(attempt.id, {
        questionOverrides,
        teacherFeedback: teacherFeedback.trim(),
      });
      setAttempt(updated);
      const nextPoints: Record<string, string> = {};
      const nextNotes: Record<string, string> = {};
      for (const [qId, ev] of Object.entries(updated.questionResults || {})) {
        nextPoints[qId] = String(ev.earnedPoints ?? 0);
        if (ev.teacherNote) nextNotes[qId] = ev.teacherNote;
      }
      setPointDrafts(nextPoints);
      setNoteDrafts(nextNotes);
      setTeacherFeedback(updated.teacherFeedback || '');
      toast.success('Hodnocení učitele bylo uloženo a celkové skóre přepočítáno.');
      onUpdated?.(updated);
    } catch (err) {
      console.error('Failed to save teacher grading:', err);
      toast.error(err instanceof Error ? err.message : 'Nepodařilo se uložit hodnocení.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAttempt = async () => {
    if (!attempt) return;
    setDeleting(true);
    try {
      await adminDeleteCermatAttempt(attempt.id);
      toast.success('Odevzdaný pokus studenta byl smazán.');
      const deletedId = attempt.id;
      onDeleted?.(deletedId);
      onClose();
    } catch (err) {
      console.error('Failed to delete attempt:', err);
      toast.error(err instanceof Error ? err.message : 'Nepodařilo se smazat pokus.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog open={Boolean(attemptId)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[96vw] max-w-5xl max-h-[92dvh] overflow-y-auto rounded-[2rem] p-4 sm:p-6 bg-[#FAF6EE] border border-gray-200 shadow-2xl">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-xl sm:text-2xl font-black text-[#1E1B18] pr-8">
            Kontrola odevzdaného testu
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm font-medium text-gray-600">
            Přehled všech odpovědí studenta, možnost ručně upravit body a zapsat poznámku učitele.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3">
            <div className="w-9 h-9 border-4 border-[#2B44B8] border-t-transparent rounded-full animate-spin" />
            <p className="text-sm font-bold text-gray-600">Načítání detailu testu a odpovědí…</p>
          </div>
        ) : error ? (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-center space-y-3">
            <p className="text-sm font-bold text-rose-800">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white border border-rose-200 text-xs font-bold text-rose-800 cursor-pointer"
            >
              Zavřít
            </button>
          </div>
        ) : attempt ? (
          <div className="space-y-5 mt-2">
            {/* Summary Header Card */}
            <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 shadow-xs space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#2B44B8] border border-blue-200 text-xs font-black">
                      {student?.name || attempt.uid}
                    </span>
                    {student?.email && (
                      <span className="text-xs font-medium text-gray-500">{student.email}</span>
                    )}
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black border',
                        attempt.mode === 'exam'
                          ? 'bg-amber-50 text-amber-900 border-amber-200'
                          : 'bg-[#EEF2FF] text-[#2B44B8] border-[#C7D2FE]'
                      )}
                    >
                      {attempt.mode === 'exam' ? (
                        <>
                          <StreakYellowIcon size={12} />
                          <span>Režim zkoušky</span>
                        </>
                      ) : (
                        <>
                          <BookCyanIcon size={12} />
                          <span>Trénink</span>
                        </>
                      )}
                    </span>
                    {test?.hideResultsForStudents && (
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold">
                        Výsledky skryty studentům
                      </span>
                    )}
                  </div>

                  <h3 className="text-base sm:text-lg font-black text-[#1E1B18] leading-snug">
                    {test?.title || attempt.testId}
                  </h3>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 font-semibold">
                    <span className="inline-flex items-center gap-1">
                      <CalendarBlueIcon size={13} />
                      Odevzdáno: {formatDateTime(attempt.submittedAt || attempt.updatedAt)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <StreakYellowIcon size={13} />
                      Čas: {formatMmSs(attempt.elapsedSeconds)}
                    </span>
                    {attempt.teacherReviewedAt && (
                      <span className="text-indigo-700 font-bold">
                        Zkontrolováno: {formatDateTime(attempt.teacherReviewedAt)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Live Score Pill */}
                <div className="flex items-center gap-3 shrink-0 bg-[#FAF6EE] border border-gray-200/80 rounded-2xl px-4 py-3">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wide text-gray-500">
                      Celkové skóre
                    </div>
                    <div className="text-2xl font-black text-[#1E1B18] leading-tight">
                      {liveTotals.score}{' '}
                      <span className="text-sm font-bold text-gray-400">
                        / {liveTotals.maxScore} b.
                      </span>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'px-3 py-1.5 rounded-xl text-sm font-black border',
                      liveTotals.percentage >= 75
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : liveTotals.percentage >= 50
                          ? 'bg-amber-50 text-amber-900 border-amber-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                    )}
                  >
                    {liveTotals.percentage} %
                  </span>
                </div>
              </div>

              {/* Overall Teacher Feedback & Actions */}
              <div className="pt-3 border-t border-gray-100 space-y-2.5">
                <label className="block text-xs font-bold text-gray-700">
                  Celková poznámka / zpětná vazba učitele k tomuto testu (volitelné)
                </label>
                <textarea
                  rows={2}
                  value={teacherFeedback}
                  onChange={(e) => setTeacherFeedback(e.target.value)}
                  placeholder="Např. Skvělá práce u úloh z geometrie, pozor na znaménka u rovnic..."
                  className="w-full px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/25 focus:border-[#2B44B8]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveGrading()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2B44B8] hover:bg-[#223799] disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer"
                    >
                      <CorrectCyanIcon size={15} />
                      <span>
                        {saving
                          ? 'Ukládám…'
                          : hasUnsavedChanges
                            ? 'Uložit úpravy hodnocení'
                            : 'Uložit hodnocení'}
                      </span>
                    </button>
                    {hasUnsavedChanges && (
                      <span className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                        Neuložené úpravy bodů / poznámky
                      </span>
                    )}
                  </div>

                  {confirmDelete ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={() => void handleDeleteAttempt()}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {deleting ? 'Mažu…' : 'Potvrdit smazání pokusu'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-600 cursor-pointer"
                      >
                        Zrušit
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                    >
                      <WrongPinkIcon size={13} />
                      <span>Smazat pokus</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Question List */}
            {!test ? (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-5 text-sm font-semibold text-amber-900">
                Definice tohoto testu již v databázi neexistuje (test byl smazán), proto nelze zobrazit zadání jednotlivých úloh.
              </div>
            ) : (
              <>
                <div className="bg-white rounded-2xl border border-gray-200 p-2.5 flex flex-wrap items-center gap-2">
                  {(
                    [
                      { key: 'all', label: 'Všechny úlohy', count: test.questions.length },
                      { key: 'incorrect_partial', label: 'Chybné / částečné', count: stats.incorrectPartial },
                      { key: 'correct', label: 'Správné', count: stats.correct },
                      { key: 'manual_check', label: 'Otevřené / ruční kontrola', count: stats.manualCheck },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFilter(tab.key)}
                      className={cn(
                        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer',
                        filter === tab.key
                          ? 'bg-[#F5C400] text-[#1E1B18] border-b-2 border-[#C29B00]'
                          : 'bg-[#FAF6EE] text-gray-600 hover:bg-gray-100'
                      )}
                    >
                      <span>{tab.label}</span>
                      <span className="px-1.5 py-0.5 rounded-full bg-white/80 text-[11px] font-black text-gray-700">
                        {tab.count}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="space-y-4">
                  {filteredQuestions.map((question) => {
                    const parentContext = question.parentContextId
                      ? test.parentContexts.find((ctx) => ctx.id === question.parentContextId) ?? null
                      : null;
                    const isCtxOpen = Boolean(expandedContexts[question.id]);
                    const ev = baseEvaluations[question.id];
                    const draftPts = pointDrafts[question.id] ?? String(ev?.earnedPoints ?? 0);
                    const draftNote = noteDrafts[question.id] ?? '';

                    return (
                      <div key={question.id} className="space-y-2">
                        {parentContext && (
                          <div className="rounded-xl border border-[#C7D2FE]/90 bg-white overflow-hidden">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedContexts((prev) => ({
                                  ...prev,
                                  [question.id]: !prev[question.id],
                                }))
                              }
                              className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left bg-[#EEF2FF]/60 hover:bg-[#EEF2FF] text-xs font-black text-[#2B44B8] cursor-pointer"
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <SurveyBlueIcon size={14} />
                                {isCtxOpen ? 'Skrýt výchozí podklad' : 'Zobrazit výchozí podklad'} ({parentContext.label})
                              </span>
                              <span>{isCtxOpen ? '▴' : '▾'}</span>
                            </button>
                            {isCtxOpen && (
                              <div className="p-4 border-t border-gray-200 bg-white">
                                <CermatContentRenderer
                                  html={parentContext.htmlContent}
                                  svgMarkup={parentContext.svgMarkup}
                                  imageUrl={parentContext.imageUrl}
                                  imageCaption={parentContext.imageCaption}
                                  isIllustrativeImage={parentContext.isIllustrativeImage}
                                  footnotes={parentContext.footnotes}
                                />
                              </div>
                            )}
                          </div>
                        )}

                        <CermatQuestionRenderer
                          question={question}
                          answer={attempt.answers?.[question.id]}
                          evaluation={ev}
                          showResult={true}
                          readOnly={true}
                          selfAssessment={attempt.selfAssessments?.[question.id]}
                        />

                        {/* Per-question teacher grading bar */}
                        <div className="rounded-xl border border-indigo-200/90 bg-indigo-50/50 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
                          <div className="flex items-center gap-2 shrink-0">
                            <InfoPinkIcon size={14} />
                            <label
                              htmlFor={`grade-pts-${question.id}`}
                              className="text-xs font-black text-indigo-950"
                            >
                              Body učitele:
                            </label>
                            <input
                              id={`grade-pts-${question.id}`}
                              type="number"
                              min={0}
                              max={question.maxPoints}
                              step={0.5}
                              value={draftPts}
                              onChange={(e) =>
                                setPointDrafts((prev) => ({
                                  ...prev,
                                  [question.id]: e.target.value,
                                }))
                              }
                              className="w-20 px-2.5 py-1 rounded-lg border border-indigo-200 bg-white text-xs font-black text-center text-[#1E1B18]"
                            />
                            <span className="text-xs font-bold text-indigo-900/75">
                              / {question.maxPoints} b.
                            </span>
                            {ev?.autoEarnedPoints !== undefined && (
                              <span className="text-[11px] font-semibold text-indigo-700">
                                (auto: {ev.autoEarnedPoints} b.)
                              </span>
                            )}
                          </div>

                          <input
                            type="text"
                            value={draftNote}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({
                                ...prev,
                                [question.id]: e.target.value,
                              }))
                            }
                            placeholder="Volitelná poznámka k úloze (např. uznáno za drobný překlep)..."
                            className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs text-[#1E1B18]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
};

export default CermatAttemptDetailModal;
