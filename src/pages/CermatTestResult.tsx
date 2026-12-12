import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import {
  BookCyanIcon,
  BulbYellowIcon,
  CalendarBlueIcon,
  CorrectCyanIcon,
  InfoPinkIcon,
  MaterialYellowIcon,
  StarYellowIcon,
  StreakYellowIcon,
  SurveyBlueIcon,
  WrongPinkIcon,
} from '../components/common/CustomIcon';
import { useAuth } from '../context/AuthContext';
import {
  fetchCermatTestDetail,
  loadLatestSubmittedAttempt,
  updateAttemptSelfAssessment,
} from '../services/cermatTestService';
import UnifiedPaywallModal from '../components/common/UnifiedPaywallModal';
import { evaluateCermatTest } from '../utils/cermatEvaluator';
import { openCermatTestPrintableSheet } from '../utils/cermatPrintExport';
import { CermatQuestionRenderer } from '../components/cermat/CermatQuestionRenderer';
import { CermatContentRenderer } from '../components/cermat/CermatContentRenderer';
import type {
  CermatQuestionEvaluation,
  CermatSelfAssessment,
  CermatTest,
  CermatTestAccessMeta,
  CermatTestAccessStatus,
  CermatUserAttempt,
} from '../types/cermat';
import { cn } from '../lib/utils';
import { toast } from 'sonner';
import { setDynamicPageSeo, updateSeoMeta } from '../services/analyticsService';

type ReviewFilter = 'all' | 'incorrect_partial' | 'correct' | 'self_assessment';

function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatCzechDateTime(iso?: string): string {
  if (!iso) return '–';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '–';
  return new Intl.DateTimeFormat('cs-CZ', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export default function CermatTestResult() {
  const { testId } = useParams<{ testId: string }>();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const attemptIdParam = searchParams.get('attemptId');
  const shareToken = searchParams.get('token')?.trim() || '';
  const {
    user,
    loading: authLoading,
    isPremium,
    isCourseUser,
    isTeacher,
    openAuthModal,
  } = useAuth();

  const [test, setTest] = useState<CermatTest | null>(null);
  const [loadStatus, setLoadStatus] = useState<CermatTestAccessStatus>('ok');
  const [accessError, setAccessError] = useState<string | null>(null);
  const [accessMeta, setAccessMeta] = useState<CermatTestAccessMeta | null>(null);
  const [isPaywallOpen, setIsPaywallOpen] = useState<boolean>(false);
  const [reloadTick, setReloadTick] = useState<number>(0);
  const [attempt, setAttempt] = useState<CermatUserAttempt | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeFilter, setActiveFilter] = useState<ReviewFilter>('all');
  const [expandedContexts, setExpandedContexts] = useState<Record<string, boolean>>({});

  const attemptRef = useRef<CermatUserAttempt | null>(null);
  const reviewListRef = useRef<HTMLDivElement | null>(null);
  const lastTrackedSeoKeyRef = useRef<string | null>(null);

  useEffect(() => {
    attemptRef.current = attempt;
  }, [attempt]);

  // Dynamický titulek a meta tagy po načtení testu (v microtasku po globálním trackPageView z App.tsx)
  useEffect(() => {
    if (!test && (loading || authLoading)) return;
    let cancelled = false;
    const canonicalPath = test ? `/testy/${test.id}/vysledek` : location.pathname;

    queueMicrotask(() => {
      if (cancelled) return;
      if (test) {
        const pageTitle = `Výsledek: ${test.title} | ProEducator`;
        const description = `Podrobné vyhodnocení přijímačkového testu ${test.title}, bodové skóre a postup řešení jednotlivých úloh.`;
        if (lastTrackedSeoKeyRef.current !== test.id) {
          lastTrackedSeoKeyRef.current = test.id;
          setDynamicPageSeo({
            pagePath: canonicalPath,
            pageTitle,
            description,
            indexable: false,
          });
        } else {
          updateSeoMeta({
            title: pageTitle,
            description,
            canonicalPath,
            indexable: false,
          });
        }
      } else {
        lastTrackedSeoKeyRef.current = null;
        updateSeoMeta({
          title: 'Test nebyl nalezen | ProEducator',
          description: 'Požadovaný přijímačkový test nebyl nalezen.',
          canonicalPath,
          indexable: false,
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [test, loading, authLoading, location.pathname, location.search]);

  useEffect(() => {
    if (!testId) {
      setTest(null);
      setAttempt(null);
      setLoading(false);
      return;
    }

    if (authLoading) return;
    let cancelled = false;

    async function loadData() {
      setLoading(true);
      try {
        const res = await fetchCermatTestDetail(testId!, {
          uid: user?.uid,
          shareToken,
        });
        if (cancelled) return;
        setTest(res.test);
        setLoadStatus(res.status);
        setAccessError(res.error ?? null);
        setAccessMeta(res.testMeta ?? null);

        if (!res.test) {
          setAttempt(null);
          return;
        }

        const loadedAttempt = await loadLatestSubmittedAttempt(
          res.test.id,
          user?.uid,
          attemptIdParam
        );
        if (cancelled) return;
        attemptRef.current = loadedAttempt;
        setAttempt(loadedAttempt);
      } catch (err) {
        console.error('Chyba při načítání výsledků přijímačkového testu:', err);
        if (!cancelled) {
          setLoadStatus('error');
          setAttempt(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadData();
    return () => {
      cancelled = true;
    };
  }, [testId, attemptIdParam, shareToken, authLoading, user?.uid, isPremium, isCourseUser, isTeacher, reloadTick]);

  const evaluatedResults = useMemo<Record<string, CermatQuestionEvaluation>>(() => {
    if (!test || !attempt) return {};
    if (attempt.questionResults && Object.keys(attempt.questionResults).length > 0) {
      return attempt.questionResults;
    }
    return evaluateCermatTest(test, attempt.answers, attempt.selfAssessments).questionResults;
  }, [test, attempt]);

  const stats = useMemo(() => {
    if (!test || !attempt) {
      return {
        correct: 0,
        incorrectPartial: 0,
        selfAssessmentTotal: 0,
        pendingSelfAssessment: 0,
      };
    }

    let correct = 0;
    let incorrectPartial = 0;
    let selfAssessmentTotal = 0;
    let pendingSelfAssessment = 0;

    for (const q of test.questions) {
      const ev = evaluatedResults[q.id];
      const isSelfAssessTask =
        q.type === 'geometry_construction' ||
        Boolean(ev?.requiresSelfAssessment) ||
        ev?.status === 'pending_self_assessment';

      if (isSelfAssessTask) {
        selfAssessmentTotal++;
      }
      if (ev?.status === 'pending_self_assessment') {
        pendingSelfAssessment++;
      }
      if (ev?.status === 'correct') {
        correct++;
      } else if (
        ev?.status === 'partial' ||
        ev?.status === 'incorrect' ||
        ev?.status === 'unanswered'
      ) {
        incorrectPartial++;
      }
    }

    return {
      correct,
      incorrectPartial,
      selfAssessmentTotal,
      pendingSelfAssessment,
    };
  }, [test, attempt, evaluatedResults]);

  const filteredQuestions = useMemo(() => {
    if (!test) return [];
    return test.questions.filter((q) => {
      const ev = evaluatedResults[q.id];
      switch (activeFilter) {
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
        case 'self_assessment':
          return (
            q.type === 'geometry_construction' ||
            Boolean(ev?.requiresSelfAssessment) ||
            ev?.status === 'pending_self_assessment'
          );
      }
    });
  }, [test, evaluatedResults, activeFilter]);

  const handleSelfAssessmentChange = useCallback(
    async (questionId: string, rubric: CermatSelfAssessment) => {
      if (!test || !attemptRef.current) return;
      const baseAttempt = attemptRef.current;

      // Optimistic live recalculation for instant feedback
      const nextSelfAssessments = {
        ...baseAttempt.selfAssessments,
        [questionId]: rubric,
      };
      const evalSummary = evaluateCermatTest(test, baseAttempt.answers, nextSelfAssessments);
      const optimisticAttempt: CermatUserAttempt = {
        ...baseAttempt,
        selfAssessments: nextSelfAssessments,
        score: evalSummary.totalEarnedPoints,
        maxScore: evalSummary.maxPoints,
        percentage: evalSummary.percentage,
        questionResults: evalSummary.questionResults,
        updatedAt: new Date().toISOString(),
      };
      attemptRef.current = optimisticAttempt;
      setAttempt(optimisticAttempt);

      try {
        const persisted = await updateAttemptSelfAssessment(
          test,
          baseAttempt,
          questionId,
          rubric,
          user?.uid
        );
        attemptRef.current = persisted;
        setAttempt(persisted);
      } catch (err) {
        console.error('Nepodařilo se uložit sebehodnocení konstrukční úlohy:', err);
        toast.error('Sebehodnocení se nepodařilo uložit na server.');
      }
    },
    [test, user?.uid]
  );

  const toggleContextForQuestion = (questionId: string) => {
    setExpandedContexts((prev) => ({
      ...prev,
      [questionId]: !prev[questionId],
    }));
  };

  const handleJumpToSelfAssessment = () => {
    setActiveFilter('self_assessment');
    window.setTimeout(() => {
      reviewListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleExportPdfWithSolutions = () => {
    if (!test) return;
    try {
      openCermatTestPrintableSheet(test, { includeSolutions: true, attempt });
    } catch (err) {
      console.error('Nepodařilo se otevřít export testu s řešením:', err);
      toast.error('Nepodařilo se otevřít export testu do PDF.');
    }
  };

  if (loading || authLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div
          className="w-10 h-10 border-4 border-[#2B44B8] border-t-transparent rounded-full animate-spin"
          aria-hidden="true"
        />
        <p className="text-sm font-bold text-gray-600">Načítáme výsledky testu…</p>
      </div>
    );
  }

  const tokenSuffix = shareToken ? `&token=${encodeURIComponent(shareToken)}` : '';

  if (!test && loadStatus === 'locked') {
    return (
      <div className="max-w-xl mx-auto py-16 px-4 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200/80 flex items-center justify-center mx-auto text-amber-600">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="w-8 h-8"
          >
            <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </div>
        <h1 className="text-3xl sm:text-4xl font-playful text-gray-700 tracking-tight leading-tight">
          Test je součástí ProEducator Premium
        </h1>
        {accessMeta?.title && (
          <p className="text-sm font-extrabold text-[#2B44B8] bg-[#EEF2FF] inline-block px-3.5 py-1.5 rounded-full">
            {accessMeta.title}
          </p>
        )}
        <p className="text-sm sm:text-base text-gray-600 font-medium">
          {accessError ||
            'Přijímačkové testy a jejich podrobné vyhodnocení jsou dostupné předplatitelům ProEducator Premium.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setIsPaywallOpen(true)}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#F5C400] hover:bg-[#e7b900] text-[#1E1B18] border-b-4 border-[#C29B00] font-black text-sm shadow-xs transition-all cursor-pointer"
          >
            <span>Odemknout Premium</span>
          </button>
          <Link
            to="/testy"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 font-extrabold text-sm shadow-2xs transition-all"
          >
            <span aria-hidden="true">←</span>
            <span>Zpět na rozcestník</span>
          </Link>
        </div>
        <UnifiedPaywallModal
          isOpen={isPaywallOpen}
          onClose={() => setIsPaywallOpen(false)}
          type="premium"
          title="Odemkni přijímačkové testy CERMAT"
          description="Získej plný přístup ke všem přijímačkovým testům v režimu zkoušky i tréninku, podrobným řešením a studijním materiálům."
          onSuccess={() => {
            setIsPaywallOpen(false);
            setReloadTick((t) => t + 1);
          }}
        />
      </div>
    );
  }

  if (!test && loadStatus === 'auth_required') {
    return (
      <div className="max-w-xl mx-auto py-16 px-4 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-[#EEF2FF] border border-[#C7D2FE] flex items-center justify-center mx-auto text-[#2B44B8]">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="w-8 h-8"
          >
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
        </div>
        <h1 className="text-3xl sm:text-4xl font-playful text-gray-700 tracking-tight leading-tight">
          Pro zobrazení výsledku se přihlas
        </h1>
        {accessMeta?.title && (
          <p className="text-sm font-extrabold text-[#2B44B8] bg-[#EEF2FF] inline-block px-3.5 py-1.5 rounded-full">
            {accessMeta.title}
          </p>
        )}
        <p className="text-sm sm:text-base text-gray-600 font-medium">
          {accessError ||
            'Tento sdílený test vyžaduje přihlášení k tvému účtu (zdarma, bez nutnosti Premium).'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#F5C400] hover:bg-[#e7b900] text-[#1E1B18] border-b-4 border-[#C29B00] font-black text-sm shadow-xs transition-all cursor-pointer"
          >
            <span>Přihlásit se / Registrovat</span>
          </button>
          <Link
            to="/testy"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 font-extrabold text-sm shadow-2xs transition-all"
          >
            <span aria-hidden="true">←</span>
            <span>Zpět na rozcestník</span>
          </Link>
        </div>
      </div>
    );
  }

  if (!test) {
    return (
      <div className="max-w-xl mx-auto py-16 px-4 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-[#FDF2F8] flex items-center justify-center mx-auto">
          <SurveyBlueIcon size={34} />
        </div>
        <h1 className="text-3xl sm:text-4xl font-playful text-gray-700 tracking-tight leading-tight">
          Test nebyl nalezen
        </h1>
        <p className="text-sm sm:text-base text-gray-600 font-medium">
          Výsledky tohoto testu nelze zobrazit, protože zadání neexistuje.
        </p>
        <Link
          to="/testy"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#F5C400] hover:bg-[#e7b900] text-[#1E1B18] border-b-4 border-[#C29B00] font-black text-sm shadow-xs transition-all"
        >
          <span aria-hidden="true">←</span>
          <span>Zpět na rozcestník</span>
        </Link>
      </div>
    );
  }

  if (!attempt) {
    return (
      <div className="max-w-2xl mx-auto py-14 px-4 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-[#EEF2FF] flex items-center justify-center mx-auto">
          <StarYellowIcon size={34} />
        </div>
        <h1 className="text-3xl sm:text-4xl font-playful text-gray-700 tracking-tight leading-tight">
          Zatím nemáš odevzdaný pokus
        </h1>
        <p className="text-sm sm:text-base text-gray-600 font-medium">
          Pro test <strong className="text-[#1E1B18]">{test.title}</strong> jsme nenašli žádný
          odevzdaný výsledek. Spusť test v režimu zkoušky nebo v tréninkovém režimu.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to={`/testy/${test.id}?mode=exam&fresh=1${tokenSuffix}`}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#F5C400] hover:bg-[#e7b900] text-[#1E1B18] border-b-4 border-[#C29B00] font-black text-sm shadow-xs transition-all"
          >
            <CalendarBlueIcon size={16} />
            <span>Spustit (Zkouška)</span>
          </Link>
          <Link
            to={`/testy/${test.id}?mode=training&fresh=1${tokenSuffix}`}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white hover:bg-[#EEF2FF] text-[#2B44B8] border-2 border-[#2B44B8]/25 font-black text-sm shadow-2xs transition-all"
          >
            <BookCyanIcon size={16} />
            <span>Spustit (Trénink)</span>
          </Link>
          <Link
            to="/testy"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 font-extrabold text-sm shadow-2xs transition-all"
          >
            <span aria-hidden="true">←</span>
            <span>Zpět na rozcestník</span>
          </Link>
        </div>
      </div>
    );
  }

  const isResultsHiddenForViewer = Boolean(
    !isTeacher && (test.hideResultsForStudents === true || attempt.resultsHidden === true)
  );

  if (isResultsHiddenForViewer) {
    return (
      <div className="max-w-2xl mx-auto py-12 sm:py-16 px-4 space-y-6">
        <div className="bg-white rounded-[2rem] border border-gray-200/80 shadow-sm p-6 sm:p-10 text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
            <CorrectCyanIcon size={34} />
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF2FF] text-[#2B44B8] border border-[#C7D2FE] text-xs font-black">
              <span>{test.subject === 'cj' ? 'Český jazyk' : 'Matematika'}</span>
              <span>•</span>
              <span>{attempt.mode === 'exam' ? 'Režim zkoušky' : 'Tréninkový režim'}</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-playful text-gray-700 tracking-tight leading-tight">
              Test byl úspěšně odevzdán
            </h1>
            <p className="text-base font-extrabold text-[#1E1B18]">{test.title}</p>
          </div>

          <p className="text-sm sm:text-base text-gray-600 font-medium leading-relaxed max-w-lg mx-auto">
            Tvé odpovědi jsou bezpečně uloženy. Test ti zkontroluje lektor a zašle výsledky.
          </p>

          <div className="grid grid-cols-2 gap-3 max-w-md mx-auto pt-1">
            <div className="rounded-2xl bg-[#FAF6EE] border border-gray-200/70 px-4 py-3 text-left">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-500 uppercase tracking-wide">
                <StreakYellowIcon size={14} />
                <span>Čas řešení</span>
              </div>
              <div className="text-lg font-black text-[#1E1B18] font-mono mt-0.5">
                {formatMmSs(attempt.elapsedSeconds)}
              </div>
            </div>
            <div className="rounded-2xl bg-[#FAF6EE] border border-gray-200/70 px-4 py-3 text-left">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-500 uppercase tracking-wide">
                <CalendarBlueIcon size={14} />
                <span>Odevzdáno</span>
              </div>
              <div className="text-xs font-extrabold text-[#1E1B18] mt-1 leading-snug">
                {formatCzechDateTime(attempt.submittedAt || attempt.updatedAt)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              to="/testy"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#F5C400] hover:bg-[#e7b900] text-[#1E1B18] border-b-4 border-[#C29B00] font-black text-sm shadow-xs transition-all"
            >
              <span aria-hidden="true">←</span>
              <span>Zpět na přehled testů</span>
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 font-extrabold text-sm shadow-2xs transition-all"
            >
              <span>Hlavní stránka</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const scorePercent = Math.min(100, Math.max(0, attempt.percentage));
  const scoreTier =
    scorePercent >= 75
      ? {
          bar: 'bg-emerald-500',
          badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
          label: 'Skvělý výsledek!',
        }
      : scorePercent >= 50
        ? {
            bar: 'bg-amber-500',
            badge: 'bg-amber-50 text-amber-900 border-amber-200',
            label: 'Dobrý základ – pojď doladit chyby',
          }
        : {
            bar: 'bg-rose-500',
            badge: 'bg-rose-50 text-rose-800 border-rose-200',
            label: 'Skvělá příležitost k procvičení',
          };

  return (
    <div className="space-y-6 md:space-y-8">
      {/* Top Breadcrumb + Page Title */}
      <div className="space-y-3">
        <Link
          to="/testy"
          className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#2B44B8] hover:underline"
        >
          <span aria-hidden="true">←</span>
          <span>Zpět na přehled přijímačkových testů</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={cn(
              'px-3 py-1 rounded-full text-xs font-black border',
              test.subject === 'cj'
                ? 'bg-[#FDF2F8] text-[#B80053] border-[#FBCFE8]'
                : 'bg-[#EEF2FF] text-[#2B44B8] border-[#C7D2FE]'
            )}
          >
            {test.subject === 'cj' ? 'Český jazyk' : 'Matematika'}
          </span>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border',
              attempt.mode === 'exam'
                ? 'bg-amber-50 text-amber-900 border-amber-200'
                : 'bg-[#EEF2FF] text-[#2B44B8] border-[#C7D2FE]'
            )}
          >
            {attempt.mode === 'exam' ? (
              <>
                <StreakYellowIcon size={14} />
                <span>Režim zkoušky</span>
              </>
            ) : (
              <>
                <BookCyanIcon size={14} />
                <span>Tréninkový režim</span>
              </>
            )}
          </span>
        </div>

        <h1 className="text-3xl sm:text-4xl md:text-5xl font-playful text-gray-700 tracking-tight leading-tight">
          Výsledek: {test.title}
        </h1>
      </div>

      {/* Summary Header Card */}
      <section className="bg-white rounded-[1.75rem] border border-gray-200/80 shadow-xs p-5 sm:p-7 md:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          {/* Score + Progress */}
          <div className="space-y-3 flex-1 max-w-2xl">
            <div className="flex flex-wrap items-baseline gap-3">
              <div className="text-4xl sm:text-5xl font-black text-[#1E1B18] tracking-tight">
                {attempt.score}{' '}
                <span className="text-2xl sm:text-3xl text-gray-400 font-extrabold">
                  / {attempt.maxScore} bodů
                </span>
              </div>
              <span
                className={cn(
                  'inline-flex items-center px-3.5 py-1 rounded-full text-base sm:text-lg font-black border',
                  scoreTier.badge
                )}
              >
                {scorePercent} %
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="h-3.5 w-full rounded-full bg-gray-100 overflow-hidden border border-gray-200/60">
                <div
                  className={cn('h-full rounded-full transition-all duration-700', scoreTier.bar)}
                  style={{ width: `${scorePercent}%` }}
                />
              </div>
              <p className="text-xs sm:text-sm font-bold text-gray-600">{scoreTier.label}</p>
            </div>
          </div>

          {/* Meta stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-3 shrink-0">
            <div className="rounded-2xl bg-[#FAF6EE] border border-gray-200/70 px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-500 uppercase tracking-wide">
                <StreakYellowIcon size={14} />
                <span>Čas</span>
              </div>
              <div className="text-lg font-black text-[#1E1B18] font-mono mt-0.5">
                {formatMmSs(attempt.elapsedSeconds)}
              </div>
            </div>

            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200/70 px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 uppercase tracking-wide">
                <CorrectCyanIcon size={14} />
                <span>Správně</span>
              </div>
              <div className="text-lg font-black text-emerald-900 mt-0.5">
                {stats.correct} / {test.questions.length}
              </div>
            </div>

            <div className="rounded-2xl bg-rose-50/70 border border-rose-200/70 px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-700 uppercase tracking-wide">
                <WrongPinkIcon size={14} />
                <span>Chybné / část.</span>
              </div>
              <div className="text-lg font-black text-rose-900 mt-0.5">
                {stats.incorrectPartial}
              </div>
            </div>

            <div className="rounded-2xl bg-[#FAF6EE] border border-gray-200/70 px-4 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-500 uppercase tracking-wide">
                <CalendarBlueIcon size={14} />
                <span>Odevzdáno</span>
              </div>
              <div className="text-xs font-extrabold text-[#1E1B18] mt-1 leading-snug">
                {formatCzechDateTime(attempt.submittedAt || attempt.updatedAt)}
              </div>
            </div>
          </div>
        </div>

        {/* Teacher Feedback Banner (if teacher reviewed & left a note) */}
        {attempt.teacherFeedback && (
          <div className="rounded-2xl border-2 border-[#2B44B8]/25 bg-[#EEF2FF]/60 p-4 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#2B44B8]">
                <SurveyBlueIcon size={16} />
                <span>Hodnocení učitele{attempt.teacherReviewedByName ? ` (${attempt.teacherReviewedByName})` : ''}</span>
              </div>
              {attempt.teacherReviewedAt && (
                <span className="text-[11px] font-bold text-gray-500">
                  {formatCzechDateTime(attempt.teacherReviewedAt)}
                </span>
              )}
            </div>
            <p className="text-sm font-medium text-[#1E1B18] whitespace-pre-wrap leading-relaxed">
              {attempt.teacherFeedback}
            </p>
          </div>
        )}

        {/* Geometry Self-Assessment Info Banner */}
        {stats.selfAssessmentTotal > 0 && (
          <div
            className={cn(
              'rounded-2xl border-2 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3',
              stats.pendingSelfAssessment > 0
                ? 'bg-violet-50/90 border-violet-300 text-violet-950'
                : 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
            )}
          >
            <div className="flex items-start gap-3">
              <div
                className={cn(
                  'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
                  stats.pendingSelfAssessment > 0 ? 'bg-violet-200/70' : 'bg-emerald-200/70'
                )}
              >
                <BulbYellowIcon size={22} />
              </div>
              <div className="space-y-0.5">
                <h2 className="text-sm font-black">
                  {stats.pendingSelfAssessment > 0
                    ? `Zbývá doplnit sebehodnocení u ${stats.pendingSelfAssessment} konstrukčních úloh`
                    : 'Konstrukční úlohy jsou ohodnocené'}
                </h2>
                <p className="text-xs sm:text-sm font-medium opacity-90">
                  Porovnej svůj náčrtek na papíře se vzorovým řešením a zaškrtni splněná kritéria –
                  celkové skóre i procenta se okamžitě přepočítají a uloží.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleJumpToSelfAssessment}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-violet-100/60 text-violet-900 border border-violet-300 font-black text-xs sm:text-sm shrink-0 transition-colors cursor-pointer shadow-2xs"
            >
              <InfoPinkIcon size={16} />
              <span>Zobrazit úlohy k sebehodnocení</span>
            </button>
          </div>
        )}

        {/* Action Buttons */}
        <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center gap-3">
          <Link
            to={`/testy/${test.id}?mode=exam&fresh=1${tokenSuffix}`}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#F5C400] hover:bg-[#e7b900] text-[#1E1B18] border-b-4 border-[#C29B00] font-black text-sm shadow-xs transition-all"
          >
            <span aria-hidden="true" className="text-base leading-none">
              ↺
            </span>
            <span>Spustit znovu (Zkouška)</span>
          </Link>

          <Link
            to={`/testy/${test.id}?mode=training&fresh=1${tokenSuffix}`}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-white hover:bg-[#EEF2FF] text-[#2B44B8] border-2 border-[#2B44B8]/25 hover:border-[#2B44B8]/50 font-black text-sm shadow-2xs transition-all"
          >
            <BookCyanIcon size={16} />
            <span>Procvičit znovu (Trénink)</span>
          </Link>

          <button
            type="button"
            onClick={handleExportPdfWithSolutions}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-white hover:bg-amber-50 text-[#1E1B18] border-2 border-[#E9B451]/60 hover:border-[#E9B451] font-black text-sm shadow-2xs transition-all cursor-pointer"
          >
            <MaterialYellowIcon size={18} />
            <span>Exportovat test s řešením (PDF)</span>
          </button>

          <Link
            to="/testy"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#FAF6EE] hover:bg-gray-100 text-gray-700 border border-gray-200 font-extrabold text-sm transition-all"
          >
            <span aria-hidden="true">←</span>
            <span>Zpět na rozcestník</span>
          </Link>
        </div>
      </section>

      {/* Filter Tabs */}
      <div
        ref={reviewListRef}
        className="bg-white rounded-[1.5rem] border border-gray-200/80 p-3 sm:p-4 shadow-2xs flex flex-wrap items-center gap-2"
        role="tablist"
        aria-label="Filtr úloh ve výsledcích"
      >
        {(
          [
            { key: 'all', label: 'Všechny úlohy', count: test.questions.length },
            {
              key: 'incorrect_partial',
              label: 'Chybné a částečné',
              count: stats.incorrectPartial,
            },
            { key: 'correct', label: 'Správné', count: stats.correct },
            {
              key: 'self_assessment',
              label: 'K sebehodnocení',
              count: stats.selfAssessmentTotal,
            },
          ] as const
        ).map((tab) => {
          const isActive = activeFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveFilter(tab.key)}
              className={cn(
                'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-extrabold transition-all cursor-pointer select-none',
                isActive
                  ? 'bg-[#F5C400] text-[#1E1B18] border-b-2 border-[#C29B00] shadow-xs'
                  : 'bg-[#FAF6EE] text-gray-600 hover:bg-gray-100 hover:text-[#1E1B18]'
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  'px-2 py-0.5 rounded-full text-xs font-black',
                  isActive ? 'bg-white/75 text-[#1E1B18]' : 'bg-white text-gray-600'
                )}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Question-by-Question Review List */}
      {filteredQuestions.length === 0 ? (
        <div className="bg-white rounded-[1.75rem] border border-gray-200/80 p-10 text-center space-y-3 shadow-xs">
          <p className="text-base font-black text-[#1E1B18]">
            V této kategorii nejsou žádné úlohy.
          </p>
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FAF6EE] hover:bg-gray-100 text-sm font-extrabold text-[#1E1B18] border border-gray-200 cursor-pointer"
          >
            Zobrazit všechny úlohy
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredQuestions.map((question) => {
            const parentContext = question.parentContextId
              ? test.parentContexts.find((ctx) => ctx.id === question.parentContextId) ?? null
              : null;
            const isContextExpanded = Boolean(expandedContexts[question.id]);

            return (
              <div key={question.id} className="space-y-2.5">
                {/* Optional collapsible parent context */}
                {parentContext && (
                  <div className="rounded-2xl border border-[#C7D2FE]/90 bg-white shadow-2xs overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleContextForQuestion(question.id)}
                      aria-expanded={isContextExpanded}
                      className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left bg-[#EEF2FF]/55 hover:bg-[#EEF2FF]/90 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <SurveyBlueIcon size={16} />
                        <span className="text-xs sm:text-sm font-black text-[#2B44B8]">
                          {isContextExpanded
                            ? 'Skrýt výchozí podklad'
                            : 'Zobrazit výchozí podklad'}
                        </span>
                        <span className="text-xs font-bold text-gray-500 truncate hidden sm:inline">
                          ({parentContext.label})
                        </span>
                      </div>
                      <span aria-hidden="true" className="text-sm font-black text-[#2B44B8] shrink-0">
                        {isContextExpanded ? '▴' : '▾'}
                      </span>
                    </button>

                    {isContextExpanded && (
                      <div className="p-4 sm:p-5 bg-white border-t border-gray-200/80 space-y-2.5">
                        <div className="text-[11px] font-black uppercase tracking-wider text-[#2B44B8]">
                          {parentContext.label}
                        </div>
                        {parentContext.title && (
                          <h3 className="text-base font-black text-[#1E1B18]">
                            {parentContext.title}
                          </h3>
                        )}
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
                  answer={attempt.answers[question.id]}
                  evaluation={evaluatedResults[question.id]}
                  showResult={true}
                  readOnly={true}
                  selfAssessment={attempt.selfAssessments?.[question.id]}
                  onSelfAssessmentChange={(rubric) =>
                    void handleSelfAssessmentChange(question.id, rubric)
                  }
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
