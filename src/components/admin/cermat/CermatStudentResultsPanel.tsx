import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  adminDeleteCermatAttempt,
  adminFetchCermatAttempts,
  type AdminCermatTestSummaryOption,
} from '../../../services/cermatTestService';
import type { AdminCermatAttemptSummary, CermatSubject, CermatUserAttempt } from '../../../types/cermat';
import {
  BookCyanIcon,
  BrainPinkIcon,
  CalendarBlueIcon,
  CorrectCyanIcon,
  StreakYellowIcon,
  SurveyBlueIcon,
  TeamBlueIcon,
  WrongPinkIcon,
} from '../../common/CustomIcon';
import { CermatAttemptDetailModal } from './CermatAttemptDetailModal';
import { cn } from '../../../lib/utils';

export interface CermatStudentResultsPanelProps {
  initialTestId?: string | null;
  onClearInitialTestId?: () => void;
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

export const CermatStudentResultsPanel: React.FC<CermatStudentResultsPanelProps> = ({
  initialTestId = null,
  onClearInitialTestId,
}) => {
  const [attempts, setAttempts] = useState<AdminCermatAttemptSummary[]>([]);
  const [tests, setTests] = useState<AdminCermatTestSummaryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedTestId, setSelectedTestId] = useState<string>(initialTestId || 'all');
  const [subjectFilter, setSubjectFilter] = useState<'all' | CermatSubject>('all');
  const [modeFilter, setModeFilter] = useState<'all' | 'exam' | 'training'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (initialTestId) {
      setSelectedTestId(initialTestId);
    }
  }, [initialTestId]);

  const loadAttempts = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await adminFetchCermatAttempts({ status: 'submitted' });
      setAttempts(res.attempts);
      setTests(res.tests);
    } catch (err) {
      console.error('Failed to load CERMAT student attempts:', err);
      toast.error(err instanceof Error ? err.message : 'Nepodařilo se načíst výsledky studentů.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAttempts(false);
  }, [loadAttempts]);

  const filteredAttempts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return attempts.filter((a) => {
      if (selectedTestId !== 'all' && a.testId !== selectedTestId) return false;
      if (subjectFilter !== 'all' && a.subject !== subjectFilter) return false;
      if (modeFilter !== 'all' && a.mode !== modeFilter) return false;
      if (q) {
        const hay = `${a.studentName} ${a.studentEmail} ${a.testTitle} ${a.testId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [attempts, selectedTestId, subjectFilter, modeFilter, searchQuery]);

  const summary = useMemo(() => {
    const uniqueStudents = new Set(filteredAttempts.map((a) => a.uid)).size;
    const avgPct =
      filteredAttempts.length > 0
        ? Math.round(
            filteredAttempts.reduce((sum, a) => sum + (Number(a.percentage) || 0), 0) /
              filteredAttempts.length
          )
        : 0;
    const reviewedCount = filteredAttempts.filter((a) => Boolean(a.teacherReviewedAt)).length;
    return {
      total: filteredAttempts.length,
      uniqueStudents,
      avgPct,
      reviewedCount,
    };
  }, [filteredAttempts]);

  const handleAttemptUpdated = (updated: CermatUserAttempt) => {
    setAttempts((prev) =>
      prev.map((a) =>
        a.id === updated.id
          ? {
              ...a,
              score: updated.score,
              maxScore: updated.maxScore,
              percentage: updated.percentage,
              questionResults: updated.questionResults,
              teacherFeedback: updated.teacherFeedback,
              teacherReviewedAt: updated.teacherReviewedAt,
              teacherReviewedBy: updated.teacherReviewedBy,
              teacherReviewedByName: updated.teacherReviewedByName,
              updatedAt: updated.updatedAt,
            }
          : a
      )
    );
  };

  const handleQuickDelete = async (attempt: AdminCermatAttemptSummary) => {
    const confirmed = window.confirm(
      `Opravdu chcete smazat odevzdaný pokus studenta „${attempt.studentName}“ z testu „${attempt.testTitle}“?`
    );
    if (!confirmed) return;

    setDeletingId(attempt.id);
    try {
      await adminDeleteCermatAttempt(attempt.id);
      setAttempts((prev) => prev.filter((a) => a.id !== attempt.id));
      toast.success('Pokus byl smazán.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Nepodařilo se smazat pokus.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center">
              <TeamBlueIcon size={24} />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-gray-800">
                Výsledky studentů v testech
              </h2>
              <p className="text-xs sm:text-sm text-gray-500">
                Kompletní přehled všech odevzdaných přijímačkových testů (včetně testů se skrytými výsledky).
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadAttempts(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs sm:text-sm font-bold text-gray-700 cursor-pointer disabled:opacity-50"
          >
            <span>{refreshing ? 'Obnovuji…' : '↻ Obnovit výsledky'}</span>
          </button>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#FAF6EE] border border-gray-200/70 p-3">
            <div className="text-[11px] font-bold text-gray-500 uppercase tracking-wide">
              Odevzdané pokusy
            </div>
            <div className="text-xl font-black text-[#1E1B18] mt-0.5">{summary.total}</div>
          </div>
          <div className="rounded-xl bg-[#EEF2FF]/70 border border-[#C7D2FE]/70 p-3">
            <div className="text-[11px] font-bold text-[#2B44B8] uppercase tracking-wide">
              Studentů
            </div>
            <div className="text-xl font-black text-[#2B44B8] mt-0.5">{summary.uniqueStudents}</div>
          </div>
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 p-3">
            <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wide">
              Průměrná úspěšnost
            </div>
            <div className="text-xl font-black text-emerald-900 mt-0.5">{summary.avgPct} %</div>
          </div>
          <div className="rounded-xl bg-indigo-50/70 border border-indigo-200/70 p-3">
            <div className="text-[11px] font-bold text-indigo-700 uppercase tracking-wide">
              Zkontrolováno učitelem
            </div>
            <div className="text-xl font-black text-indigo-900 mt-0.5">{summary.reviewedCount}</div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-gray-200 p-3.5 shadow-xs flex flex-wrap items-center gap-3">
        <select
          value={selectedTestId}
          onChange={(e) => {
            setSelectedTestId(e.target.value);
            if (e.target.value === 'all') onClearInitialTestId?.();
          }}
          aria-label="Filtr podle testu"
          className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs sm:text-sm font-bold text-gray-800 max-w-xs"
        >
          <option value="all">Všechny testy ({tests.length})</option>
          {tests.map((t) => (
            <option key={t.id} value={t.id}>
              [{t.subject.toUpperCase()}] {t.title}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1">
          {(
            [
              { key: 'all', label: 'Vše' },
              { key: 'cj', label: 'ČJ' },
              { key: 'ma', label: 'MA' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setSubjectFilter(item.key)}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors',
                subjectFilter === item.key
                  ? 'bg-[#2B44B8] text-white'
                  : 'bg-gray-50 text-gray-700 hover:bg-gray-100 border border-gray-200'
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <select
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value as 'all' | 'exam' | 'training')}
          aria-label="Filtr podle režimu"
          className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700"
        >
          <option value="all">Všechny režimy</option>
          <option value="exam">Režim zkoušky</option>
          <option value="training">Tréninkový režim</option>
        </select>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Hledat studenta (jméno, e-mail) nebo test…"
          className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/25 focus:border-[#2B44B8]"
        />
      </div>

      {/* Attempts List */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center text-sm font-bold text-gray-500">
          Načítání výsledků studentů…
        </div>
      ) : filteredAttempts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center mx-auto">
            <SurveyBlueIcon size={24} />
          </div>
          <p className="text-sm font-bold text-gray-700">
            {attempts.length === 0
              ? 'Zatím žádný student neodevzdal žádný přijímačkový test.'
              : 'Zadaným filtrům neodpovídají žádné odevzdané pokusy.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredAttempts.map((a) => {
            const pct = Math.min(100, Math.max(0, Number(a.percentage) || 0));
            const pctBadge =
              pct >= 75
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : pct >= 50
                  ? 'bg-amber-50 text-amber-900 border-amber-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200';

            return (
              <div
                key={a.id}
                className="bg-white rounded-2xl border border-gray-200 p-4 shadow-2xs hover:border-[#2B44B8]/40 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-gray-900">{a.studentName}</span>
                    {a.studentEmail && (
                      <span className="text-xs font-medium text-gray-400">{a.studentEmail}</span>
                    )}
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border',
                        a.subject === 'cj'
                          ? 'bg-cyan-50 text-cyan-900 border-cyan-200'
                          : 'bg-pink-50 text-[#B80053] border-pink-200'
                      )}
                    >
                      {a.subject === 'cj' ? <BookCyanIcon size={12} /> : <BrainPinkIcon size={12} />}
                      <span>{a.subject === 'cj' ? 'ČJ' : 'MA'}</span>
                    </span>
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-full text-[11px] font-bold border',
                        a.mode === 'exam'
                          ? 'bg-amber-50 text-amber-900 border-amber-200'
                          : 'bg-blue-50 text-blue-800 border-blue-200'
                      )}
                    >
                      {a.mode === 'exam' ? 'Zkouška' : 'Trénink'}
                    </span>
                    {a.testHideResultsForStudents && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        Skryté výsledky
                      </span>
                    )}
                    {a.teacherReviewedAt && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                        <CorrectCyanIcon size={11} />
                        Zkontrolováno
                      </span>
                    )}
                  </div>

                  <div className="text-sm font-bold text-[#2B44B8] truncate">{a.testTitle}</div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 font-semibold">
                    <span className="inline-flex items-center gap-1">
                      <CalendarBlueIcon size={12} />
                      {formatDateTime(a.submittedAt || a.updatedAt)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <StreakYellowIcon size={12} />
                      Čas: {formatMmSs(a.elapsedSeconds)}
                    </span>
                    {a.teacherFeedback && (
                      <span className="text-indigo-700 truncate max-w-md">
                        Poznámka: {a.teacherFeedback}
                      </span>
                    )}
                  </div>
                </div>

                {/* Score & Actions */}
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <div className="text-right">
                    <div className="text-base font-black text-[#1E1B18]">
                      {a.score} / {a.maxScore} b.
                    </div>
                  </div>
                  <span className={cn('px-2.5 py-1 rounded-xl text-xs font-black border', pctBadge)}>
                    {pct} %
                  </span>

                  <button
                    type="button"
                    onClick={() => setActiveAttemptId(a.id)}
                    className="px-3.5 py-2 rounded-xl bg-[#2B44B8] hover:bg-[#223799] text-white text-xs font-bold shadow-2xs cursor-pointer"
                  >
                    Zkontrolovat odpovědi
                  </button>

                  <button
                    type="button"
                    disabled={deletingId === a.id}
                    onClick={() => void handleQuickDelete(a)}
                    title="Smazat pokus"
                    className="p-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer disabled:opacity-50"
                  >
                    <WrongPinkIcon size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CermatAttemptDetailModal
        attemptId={activeAttemptId}
        onClose={() => setActiveAttemptId(null)}
        onUpdated={handleAttemptUpdated}
        onDeleted={(deletedId) => setAttempts((prev) => prev.filter((a) => a.id !== deletedId))}
      />
    </div>
  );
};

export default CermatStudentResultsPanel;
