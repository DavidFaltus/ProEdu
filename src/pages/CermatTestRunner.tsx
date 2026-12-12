import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  BookCyanIcon,
  BrainPinkIcon,
  BubbleYellowIcon,
  CorrectCyanIcon,
  InfoPinkIcon,
  StarPinkIcon,
  StarYellowIcon,
  StreakYellowIcon,
  SurveyBlueIcon,
} from '../components/common/CustomIcon';
import { useAuth } from '../context/AuthContext';
import { useSidebar } from '../context/SidebarContext';
import {
  clearDraftAttempt,
  createFreshAttempt,
  fetchCermatTestDetail,
  getActiveDraftAttempt,
  loadCermatFormulas,
  saveDraftAttempt,
  submitCermatAttempt,
} from '../services/cermatTestService';
import UnifiedPaywallModal from '../components/common/UnifiedPaywallModal';
import { evaluateCermatQuestion, isQuestionAnswered } from '../utils/cermatEvaluator';
import { CermatQuestionRenderer } from '../components/cermat/CermatQuestionRenderer';
import { CermatContentRenderer } from '../components/cermat/CermatContentRenderer';
import { CermatFormulaSheetModal } from '../components/cermat/CermatFormulaSheetModal';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import type {
  CermatFormulaSection,
  CermatQuestionEvaluation,
  CermatSelfAssessment,
  CermatTest,
  CermatTestAccessMeta,
  CermatTestAccessStatus,
  CermatTestMode,
  CermatUserAnswer,
  CermatUserAttempt,
} from '../types/cermat';
import { cn } from '../lib/utils';
import { toast } from 'sonner';
import { setDynamicPageSeo, updateSeoMeta } from '../services/analyticsService';

function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function CermatTestRunner() {
  const { testId } = useParams<{ testId: string }>();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    user,
    loading: authLoading,
    isPremium,
    isCourseUser,
    isTeacher,
    openAuthModal,
  } = useAuth();
  const { isCollapsed: isSidebarCollapsed } = useSidebar();

  const mode: CermatTestMode = searchParams.get('mode') === 'exam' ? 'exam' : 'training';
  const isFreshRequested = searchParams.get('fresh') === '1';
  const shareToken = searchParams.get('token')?.trim() || '';

  const [test, setTest] = useState<CermatTest | null>(null);
  const [loadStatus, setLoadStatus] = useState<CermatTestAccessStatus>('ok');
  const [accessError, setAccessError] = useState<string | null>(null);
  const [accessMeta, setAccessMeta] = useState<CermatTestAccessMeta | null>(null);
  const [isPaywallOpen, setIsPaywallOpen] = useState<boolean>(false);
  const [reloadTick, setReloadTick] = useState<number>(0);
  const [testLoading, setTestLoading] = useState<boolean>(Boolean(testId));
  const [formulaSections, setFormulaSections] = useState<CermatFormulaSection[] | undefined>(
    undefined
  );

  const [attempt, setAttempt] = useState<CermatUserAttempt | null>(null);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isFormulaModalOpen, setIsFormulaModalOpen] = useState<boolean>(false);
  const [isSubmitDialogOpen, setIsSubmitDialogOpen] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isMobileContextOpen, setIsMobileContextOpen] = useState<boolean>(false);

  const attemptRef = useRef<CermatUserAttempt | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const fiveMinWarningShownRef = useRef<boolean>(false);
  const autoSubmittedRef = useRef<boolean>(false);
  const initializedKeyRef = useRef<string | null>(null);
  const lastTrackedSeoKeyRef = useRef<string | null>(null);

  useEffect(() => {
    attemptRef.current = attempt;
  }, [attempt]);

  // Dynamický titulek a meta tagy po načtení testu (v microtasku po globálním trackPageView z App.tsx)
  useEffect(() => {
    if (!test && (testLoading || authLoading)) return;
    let cancelled = false;
    const canonicalPath = test ? `/testy/${test.id}` : location.pathname;

    queueMicrotask(() => {
      if (cancelled) return;
      if (test) {
        const pageTitle = `${test.title} | ProEducator`;
        const description =
          test.description ||
          'Interaktivní přijímačkový didaktický test z matematiky nebo českého jazyka v režimu zkoušky i tréninku.';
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
  }, [test, testLoading, authLoading, location.pathname, location.search]);

  // Load test asynchronously from live backend (enforces Premium / link-only token)
  useEffect(() => {
    if (!testId) {
      setTest(null);
      setLoadStatus('not_found');
      setAccessError(null);
      setAccessMeta(null);
      setTestLoading(false);
      return;
    }

    if (authLoading) return;
    let cancelled = false;
    setTestLoading(true);

    fetchCermatTestDetail(testId, { uid: user?.uid, shareToken })
      .then((res) => {
        if (!cancelled) {
          setTest(res.test);
          setLoadStatus(res.status);
          setAccessError(res.error ?? null);
          setAccessMeta(res.testMeta ?? null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTest(null);
          setLoadStatus('error');
          setAccessError('Nepodařilo se načíst zadání testu.');
          setAccessMeta(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setTestLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [testId, authLoading, user?.uid, isPremium, isCourseUser, isTeacher, shareToken, reloadTick]);

  // Load live Math formulas when running a math test
  useEffect(() => {
    if (test?.subject !== 'ma') return;
    let cancelled = false;

    loadCermatFormulas()
      .then((sections) => {
        if (!cancelled && Array.isArray(sections) && sections.length > 0) {
          setFormulaSections(sections);
        }
      })
      .catch(() => {
        // Fallback to default formulas inside CermatFormulaSheetModal
      });

    return () => {
      cancelled = true;
    };
  }, [test?.subject]);

  // Initialize or resume attempt once auth and test are ready
  useEffect(() => {
    if (authLoading || !test) return;

    const uid = user?.uid ?? null;
    const initKey = `${test.id}|${mode}|${uid ?? 'guest'}|${isFreshRequested ? 'fresh' : 'resume'}`;
    if (initializedKeyRef.current === initKey) return;
    initializedKeyRef.current = initKey;

    fiveMinWarningShownRef.current = false;
    autoSubmittedRef.current = false;

    let activeAttempt: CermatUserAttempt;
    if (isFreshRequested) {
      clearDraftAttempt(test.id, uid, mode);
      activeAttempt = createFreshAttempt(test, mode, uid);
      void saveDraftAttempt(activeAttempt, uid);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('fresh');
      nextParams.set('mode', mode);
      setSearchParams(nextParams, { replace: true });
    } else {
      const existing = getActiveDraftAttempt(test.id, uid, mode);
      if (existing && existing.status === 'in_progress' && existing.mode === mode) {
        activeAttempt = existing;
      } else {
        activeAttempt = createFreshAttempt(test, mode, uid);
        void saveDraftAttempt(activeAttempt, uid);
      }
    }

    attemptRef.current = activeAttempt;
    setAttempt(activeAttempt);
    setCurrentIndex(0);
    setIsMobileContextOpen(false);
  }, [authLoading, test, mode, isFreshRequested, user?.uid, searchParams, setSearchParams]);

  const scheduleDraftSave = useCallback(
    (nextAttempt: CermatUserAttempt, immediate = false) => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (immediate) {
        void saveDraftAttempt(nextAttempt, user?.uid);
        return;
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        if (attemptRef.current && attemptRef.current.status === 'in_progress') {
          void saveDraftAttempt(attemptRef.current, user?.uid);
        }
      }, 450);
    },
    [user?.uid]
  );

  // Finalize and submit attempt
  const handleConfirmSubmit = useCallback(
    async (isAutoSubmit = false) => {
      if (!test || !attemptRef.current || isSubmitting) return;
      if (isAutoSubmit && autoSubmittedRef.current) return;
      if (isAutoSubmit) autoSubmittedRef.current = true;

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      setIsSubmitting(true);
      setIsSubmitDialogOpen(false);
      try {
        const submitted = await submitCermatAttempt(test, attemptRef.current, user?.uid, {
          shareToken,
        });
        attemptRef.current = submitted;
        setAttempt(submitted);
        const hiddenForStudent = Boolean(test.hideResultsForStudents && !isTeacher);
        if (isAutoSubmit) {
          toast.warning('Časový limit vypršel – test byl automaticky odevzdán.');
        } else if (hiddenForStudent) {
          toast.success('Test byl úspěšně odevzdán ke kontrole učiteli.');
        } else {
          toast.success('Test byl úspěšně odevzdán a vyhodnocen.');
        }
        const tokenPart = shareToken ? `&token=${encodeURIComponent(shareToken)}` : '';
        navigate(`/testy/${test.id}/vysledek?attemptId=${encodeURIComponent(submitted.id)}${tokenPart}`, {
          replace: true,
        });
      } catch (err) {
        console.error('Chyba při odevzdávání přijímačkového testu:', err);
        toast.error(
          err instanceof Error && err.message
            ? err.message
            : 'Nepodařilo se odevzdat test. Zkus to prosím znovu.'
        );
        autoSubmittedRef.current = false;
        setIsSubmitting(false);
      }
    },
    [test, isSubmitting, user?.uid, shareToken, isTeacher, navigate]
  );

  // 1-second timer tick (countdown in exam mode, elapsed in both modes)
  useEffect(() => {
    if (!test || !attempt || attempt.status !== 'in_progress' || isSubmitting) return;

    const intervalId = window.setInterval(() => {
      setAttempt((prev) => {
        if (!prev || prev.status !== 'in_progress') return prev;
        const nextElapsed = prev.elapsedSeconds + 1;
        const nextRemaining =
          prev.mode === 'exam' ? Math.max(0, prev.remainingSeconds - 1) : prev.remainingSeconds;
        const updated: CermatUserAttempt = {
          ...prev,
          elapsedSeconds: nextElapsed,
          remainingSeconds: nextRemaining,
          updatedAt: new Date().toISOString(),
        };
        attemptRef.current = updated;
        return updated;
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [test, attempt?.id, attempt?.status, isSubmitting]);

  // 5-minute warning & auto-submit at 0 in exam mode
  useEffect(() => {
    if (!attempt || attempt.mode !== 'exam' || attempt.status !== 'in_progress') return;

    if (
      attempt.remainingSeconds <= 300 &&
      attempt.remainingSeconds > 0 &&
      !fiveMinWarningShownRef.current
    ) {
      fiveMinWarningShownRef.current = true;
      toast.warning('Zbývá méně než 5 minut!', {
        description: 'Zkontroluj si prosím označené a nezodpovězené úlohy.',
        duration: 6000,
      });
    }

    if (attempt.remainingSeconds <= 0 && !autoSubmittedRef.current && !isSubmitting) {
      void handleConfirmSubmit(true);
    }
  }, [attempt?.remainingSeconds, attempt?.mode, attempt?.status, isSubmitting, handleConfirmSubmit]);

  // Periodic auto-save every 5 seconds + beforeunload / visibilitychange flush
  useEffect(() => {
    if (!test || !attempt || attempt.status !== 'in_progress') return;

    const syncIntervalId = window.setInterval(() => {
      const latest = attemptRef.current;
      if (latest && latest.status === 'in_progress') {
        void saveDraftAttempt(latest, user?.uid);
      }
    }, 5000);

    const flushDraft = () => {
      const latest = attemptRef.current;
      if (latest && latest.status === 'in_progress') {
        void saveDraftAttempt(latest, user?.uid);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushDraft();
      }
    };

    window.addEventListener('beforeunload', flushDraft);
    window.addEventListener('pagehide', flushDraft);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(syncIntervalId);
      window.removeEventListener('beforeunload', flushDraft);
      window.removeEventListener('pagehide', flushDraft);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      flushDraft();
    };
  }, [test, attempt?.id, attempt?.status, user?.uid]);

  const currentQuestion = test?.questions[currentIndex] ?? null;

  const parentContext = useMemo(() => {
    if (!test || !currentQuestion?.parentContextId) return null;
    return test.parentContexts.find((ctx) => ctx.id === currentQuestion.parentContextId) ?? null;
  }, [test, currentQuestion?.parentContextId]);

  const siblingQuestions = useMemo(() => {
    if (!test || !parentContext) return [];
    return test.questions
      .map((q, index) => ({ question: q, index }))
      .filter(({ question }) => question.parentContextId === parentContext.id);
  }, [test, parentContext]);

  // Close mobile context drawer when navigating to a question with a different context
  useEffect(() => {
    setIsMobileContextOpen(false);
  }, [parentContext?.id]);

  // Summary counts for navigator & submission confirmation
  const { answeredIds, unansweredQuestions, flaggedQuestions } = useMemo(() => {
    const answered = new Set<string>();
    const unanswered: Array<{ id: string; displayNumber: string; index: number }> = [];
    const flagged: Array<{ id: string; displayNumber: string; index: number }> = [];

    if (!test || !attempt) {
      return { answeredIds: answered, unansweredQuestions: unanswered, flaggedQuestions: flagged };
    }

    const flaggedSet = new Set(attempt.flaggedQuestionIds);
    test.questions.forEach((q, index) => {
      if (isQuestionAnswered(q, attempt.answers[q.id])) {
        answered.add(q.id);
      } else {
        unanswered.push({ id: q.id, displayNumber: q.displayNumber, index });
      }
      if (flaggedSet.has(q.id)) {
        flagged.push({ id: q.id, displayNumber: q.displayNumber, index });
      }
    });

    return { answeredIds: answered, unansweredQuestions: unanswered, flaggedQuestions: flagged };
  }, [test, attempt]);

  // Training mode live evaluations for all checked questions
  const trainingEvaluationsById = useMemo(() => {
    const map: Record<string, CermatQuestionEvaluation> = {};
    if (!test || !attempt || attempt.mode !== 'training') return map;
    const checkedSet = new Set(attempt.checkedQuestionIds ?? []);
    for (const q of test.questions) {
      if (checkedSet.has(q.id)) {
        map[q.id] = evaluateCermatQuestion(q, attempt.answers[q.id], attempt.selfAssessments[q.id]);
      }
    }
    return map;
  }, [test, attempt]);

  const handleAnswerChange = useCallback(
    (questionId: string, answer: CermatUserAnswer) => {
      setAttempt((prev) => {
        if (!prev || prev.status !== 'in_progress') return prev;
        const next: CermatUserAttempt = {
          ...prev,
          answers: {
            ...prev.answers,
            [questionId]: answer,
          },
          updatedAt: new Date().toISOString(),
        };
        attemptRef.current = next;
        const isTextual =
          answer.type === 'short_text_input' || answer.type === 'open_math_step_by_step';
        scheduleDraftSave(next, !isTextual);
        return next;
      });
    },
    [scheduleDraftSave]
  );

  const handleSelfAssessmentChange = useCallback(
    (questionId: string, rubric: CermatSelfAssessment) => {
      setAttempt((prev) => {
        if (!prev || prev.status !== 'in_progress') return prev;
        const next: CermatUserAttempt = {
          ...prev,
          selfAssessments: {
            ...prev.selfAssessments,
            [questionId]: rubric,
          },
          updatedAt: new Date().toISOString(),
        };
        attemptRef.current = next;
        scheduleDraftSave(next, true);
        return next;
      });
    },
    [scheduleDraftSave]
  );

  const handleToggleFlag = useCallback(
    (questionId: string) => {
      setAttempt((prev) => {
        if (!prev || prev.status !== 'in_progress') return prev;
        const exists = prev.flaggedQuestionIds.includes(questionId);
        const flaggedQuestionIds = exists
          ? prev.flaggedQuestionIds.filter((id) => id !== questionId)
          : [...prev.flaggedQuestionIds, questionId];
        const next: CermatUserAttempt = {
          ...prev,
          flaggedQuestionIds,
          updatedAt: new Date().toISOString(),
        };
        attemptRef.current = next;
        scheduleDraftSave(next, true);
        return next;
      });
    },
    [scheduleDraftSave]
  );

  const handleCheckCurrentQuestion = useCallback(() => {
    if (!currentQuestion || !attempt || attempt.mode !== 'training') return;
    const evaluation = evaluateCermatQuestion(
      currentQuestion,
      attempt.answers[currentQuestion.id],
      attempt.selfAssessments[currentQuestion.id]
    );

    setAttempt((prev) => {
      if (!prev) return prev;
      const existingChecked = prev.checkedQuestionIds ?? [];
      const checkedQuestionIds = existingChecked.includes(currentQuestion.id)
        ? existingChecked
        : [...existingChecked, currentQuestion.id];
      const next: CermatUserAttempt = {
        ...prev,
        checkedQuestionIds,
        updatedAt: new Date().toISOString(),
      };
      attemptRef.current = next;
      scheduleDraftSave(next, true);
      return next;
    });

    if (evaluation.status === 'correct') {
      toast.success(`Správně! (${evaluation.earnedPoints} / ${evaluation.maxPoints} b.)`);
    } else if (evaluation.status === 'partial') {
      toast.info(`Částečně správně (${evaluation.earnedPoints} / ${evaluation.maxPoints} b.)`);
    } else if (evaluation.status === 'pending_self_assessment') {
      toast.info('Zkontroluj svou konstrukci podle vzorového řešení a sebehodnocení.');
    } else {
      toast.error(`Získáno ${evaluation.earnedPoints} / ${evaluation.maxPoints} b. Podívej se na postup řešení.`);
    }
  }, [currentQuestion, attempt, scheduleDraftSave]);

  const handleHideTrainingCheck = useCallback(() => {
    if (!currentQuestion) return;
    setAttempt((prev) => {
      if (!prev) return prev;
      const checkedQuestionIds = (prev.checkedQuestionIds ?? []).filter(
        (id) => id !== currentQuestion.id
      );
      const next: CermatUserAttempt = {
        ...prev,
        checkedQuestionIds,
        updatedAt: new Date().toISOString(),
      };
      attemptRef.current = next;
      scheduleDraftSave(next, true);
      return next;
    });
  }, [currentQuestion, scheduleDraftSave]);

  const goToQuestion = useCallback(
    (index: number) => {
      if (!test) return;
      const clamped = Math.max(0, Math.min(test.questions.length - 1, index));
      setCurrentIndex(clamped);
    },
    [test]
  );

  // Loading state
  if (authLoading || testLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div
          className="w-10 h-10 border-4 border-[#2B44B8] border-t-transparent rounded-full animate-spin"
          aria-hidden="true"
        />
        <p className="text-sm font-bold text-gray-600">Připravujeme zadání testu…</p>
      </div>
    );
  }

  // Premium paywall gate when opening a locked catalog test directly via URL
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
            'Přijímačkové testy CERMAT v režimu zkoušky i tréninku jsou dostupné předplatitelům ProEducator Premium.'}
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
            <span>Zpět na přehled testů</span>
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

  // Sign-in prompt when opening a valid link-only test while unauthenticated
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
          Pro otevření testu se přihlas
        </h1>
        {accessMeta?.title && (
          <p className="text-sm font-extrabold text-[#2B44B8] bg-[#EEF2FF] inline-block px-3.5 py-1.5 rounded-full">
            {accessMeta.title}
          </p>
        )}
        <p className="text-sm sm:text-base text-gray-600 font-medium">
          {accessError ||
            'Tento sdílený test je dostupný pro všechny přihlášené uživatele zdarma (bez nutnosti Premium). Přihlas se nebo si vytvoř účet a test se ihned otevře.'}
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
            <span>Zpět na přehled testů</span>
          </Link>
        </div>
      </div>
    );
  }

  // Friendly 404 when testId is invalid or link token is missing/wrong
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
          Požadovaný přijímačkový test neexistuje, byl přesunut nebo vyžaduje platný sdílený odkaz.
        </p>
        <Link
          to="/testy"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#F5C400] hover:bg-[#e7b900] text-[#1E1B18] border-b-4 border-[#C29B00] font-black text-sm shadow-xs transition-all"
        >
          <span aria-hidden="true">←</span>
          <span>Zpět na přehled testů</span>
        </Link>
      </div>
    );
  }

  if (!attempt || !currentQuestion) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div
          className="w-10 h-10 border-4 border-[#2B44B8] border-t-transparent rounded-full animate-spin"
          aria-hidden="true"
        />
        <p className="text-sm font-bold text-gray-600">Načítáme rozpracovaný test…</p>
      </div>
    );
  }

  const isExamMode = attempt.mode === 'exam';
  const isResultsHiddenForStudent = Boolean(test.hideResultsForStudents && !isTeacher);
  const canUseInstantCheck = !isExamMode && !isResultsHiddenForStudent;
  const isTimeWarning = isExamMode && attempt.remainingSeconds <= 300;
  const isCurrentFlagged = attempt.flaggedQuestionIds.includes(currentQuestion.id);
  const isCurrentChecked =
    canUseInstantCheck && Boolean(attempt.checkedQuestionIds?.includes(currentQuestion.id));
  const currentEvaluation = isCurrentChecked
    ? trainingEvaluationsById[currentQuestion.id]
    : undefined;
  const isLastQuestion = currentIndex === test.questions.length - 1;

  const questionCard = (
    <div className="space-y-4">
      {/* Sibling context quick-jump pills */}
      {parentContext && siblingQuestions.length > 1 && (
        <div className="bg-white/95 rounded-2xl border border-gray-200/80 px-4 py-2.5 shadow-2xs flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold text-gray-500 mr-1">
            Úlohy k tomuto zadání:
          </span>
          {siblingQuestions.map(({ question: sq, index }) => {
            const isActive = index === currentIndex;
            const isAnswered = answeredIds.has(sq.id);
            const isFlagged = attempt.flaggedQuestionIds.includes(sq.id);
            return (
              <button
                key={sq.id}
                type="button"
                onClick={() => goToQuestion(index)}
                className={cn(
                  'relative px-3 py-1 rounded-xl text-xs font-black transition-all cursor-pointer border',
                  isActive
                    ? 'bg-[#F5C400] text-[#1E1B18] border-[#C29B00] shadow-2xs'
                    : isAnswered
                      ? 'bg-[#EEF2FF] text-[#2B44B8] border-[#C7D2FE] hover:bg-blue-100'
                      : 'bg-[#FAF6EE] text-gray-600 border-gray-200 hover:bg-gray-100'
                )}
              >
                Úloha {sq.displayNumber}
                {isFlagged && (
                  <span
                    className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 border-2 border-white"
                    aria-label="Označeno vlaječkou"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Active Question Renderer */}
      <div className="space-y-3">
        <CermatQuestionRenderer
          question={currentQuestion}
          mode={isResultsHiddenForStudent ? 'exam' : attempt.mode}
          answer={attempt.answers[currentQuestion.id]}
          onAnswerChange={(ans) => handleAnswerChange(currentQuestion.id, ans)}
          evaluation={currentEvaluation}
          showResult={isCurrentChecked}
          readOnly={isCurrentChecked}
          selfAssessment={attempt.selfAssessments[currentQuestion.id]}
          onSelfAssessmentChange={(rubric) =>
            handleSelfAssessmentChange(currentQuestion.id, rubric)
          }
        />

        {/* Per-question action toolbar */}
        <div className="bg-white rounded-2xl border border-[#E8E1D5] shadow-2xs px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleToggleFlag(currentQuestion.id)}
              className={cn(
                'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition-all cursor-pointer',
                isCurrentFlagged
                  ? 'bg-amber-50 text-amber-900 border-amber-300 shadow-2xs'
                  : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50 hover:text-[#1E1B18]'
              )}
            >
              {isCurrentFlagged ? (
                <StarPinkIcon size={16} />
              ) : (
                <StarYellowIcon size={16} className="opacity-70" />
              )}
              <span>{isCurrentFlagged ? 'Označeno k kontrole' : 'Označit vlaječkou'}</span>
            </button>

            {canUseInstantCheck && !isCurrentChecked && (
              <button
                type="button"
                onClick={handleCheckCurrentQuestion}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-black bg-[#2B44B8] hover:bg-[#223799] text-white shadow-2xs transition-all cursor-pointer"
              >
                <CorrectCyanIcon size={16} />
                <span>Zkontrolovat</span>
              </button>
            )}

            {canUseInstantCheck && isCurrentChecked && (
              <button
                type="button"
                onClick={handleHideTrainingCheck}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold bg-gray-100 hover:bg-gray-200 text-gray-700 transition-all cursor-pointer"
              >
                <BubbleYellowIcon size={16} />
                <span>Upravit odpověď</span>
              </button>
            )}
          </div>

          <span className="text-xs font-bold text-gray-400">
            Úloha {currentIndex + 1} z {test.questions.length}
          </span>
        </div>
      </div>

      {/* Bottom Prev / Next Navigation */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => goToQuestion(currentIndex - 1)}
          disabled={currentIndex === 0}
          className="inline-flex items-center gap-2 px-4 sm:px-5 py-3 rounded-2xl bg-white hover:bg-gray-50 disabled:opacity-45 disabled:cursor-not-allowed text-[#1E1B18] border border-gray-200 font-black text-sm shadow-2xs transition-all cursor-pointer"
        >
          <span aria-hidden="true">←</span>
          <span>Předchozí úloha</span>
        </button>

        {isLastQuestion ? (
          <button
            type="button"
            onClick={() => setIsSubmitDialogOpen(true)}
            className="inline-flex items-center gap-2 px-5 sm:px-6 py-3 rounded-2xl bg-[#F5C400] hover:bg-[#e7b900] text-[#1E1B18] border-b-4 border-[#C29B00] font-black text-sm shadow-xs transition-all cursor-pointer"
          >
            <SurveyBlueIcon size={16} />
            <span>Odevzdat test</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => goToQuestion(currentIndex + 1)}
            className="inline-flex items-center gap-2 px-5 sm:px-6 py-3 rounded-2xl bg-[#1E1B18] hover:bg-[#332f2b] text-white font-black text-sm shadow-xs transition-all cursor-pointer"
          >
            <span>Další úloha</span>
            <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md rounded-2xl border border-gray-200/80 shadow-sm px-3.5 sm:px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Back link + title + mode */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <Link
              to="/testy"
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#FAF6EE] hover:bg-gray-100 text-gray-700 border border-gray-200/80 transition-colors shrink-0 text-base font-black"
              title="Zpět na přehled testů"
              aria-label="Zpět na přehled testů"
            >
              <span aria-hidden="true">←</span>
            </Link>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="text-sm sm:text-base md:text-lg font-black text-[#1E1B18] truncate leading-tight">
                  {test.title}
                </h1>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black border shrink-0',
                    isExamMode
                      ? 'bg-amber-50 text-amber-900 border-amber-200'
                      : 'bg-[#EEF2FF] text-[#2B44B8] border-[#C7D2FE]'
                  )}
                >
                  {isExamMode ? (
                    <>
                      <StreakYellowIcon size={13} />
                      <span>Režim zkoušky</span>
                    </>
                  ) : (
                    <>
                      <BookCyanIcon size={13} />
                      <span>Tréninkový režim</span>
                    </>
                  )}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs font-bold text-gray-500 hidden sm:block">
                Zodpovězeno {answeredIds.size} z {test.questions.length} úloh • Průběžně ukládáno
              </p>
            </div>
          </div>

          {/* Right: Timer + Formula Sheet (MA) + Print PDF + Submit */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Timer pill */}
            {isExamMode ? (
              <div
                role="timer"
                aria-live="polite"
                className={cn(
                  'inline-flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-xl border font-mono text-sm sm:text-base font-black transition-colors',
                  isTimeWarning
                    ? 'bg-red-50 border-red-300 text-red-700 animate-pulse'
                    : 'bg-[#FAF6EE] border-gray-200/90 text-[#1E1B18]'
                )}
              >
                {isTimeWarning ? <InfoPinkIcon size={16} /> : <StreakYellowIcon size={16} />}
                <span>{formatMmSs(attempt.remainingSeconds)}</span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50/80 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-extrabold">
                <StreakYellowIcon size={16} />
                <span>Bez limitu • {formatMmSs(attempt.elapsedSeconds)}</span>
              </div>
            )}

            {/* Formula sheet button for Math */}
            {test.subject === 'ma' && (
              <button
                type="button"
                onClick={() => setIsFormulaModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-[#EEF2FF] hover:bg-[#e0e7ff] text-[#2B44B8] border border-[#C7D2FE] text-xs sm:text-sm font-black transition-colors cursor-pointer"
              >
                <BrainPinkIcon size={16} />
                <span className="hidden sm:inline">Přehled vzorců</span>
                <span className="sm:hidden">Vzorce</span>
              </button>
            )}

            {/* Submit button */}
            <button
              type="button"
              onClick={() => setIsSubmitDialogOpen(true)}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-[#F5C400] hover:bg-[#e7b900] text-[#1E1B18] border-b-2 border-[#C29B00] text-xs sm:text-sm font-black shadow-2xs transition-all cursor-pointer disabled:opacity-50"
            >
              <SurveyBlueIcon size={15} />
              <span>Odevzdat test</span>
            </button>
          </div>
        </div>
      </header>

      {/* Question Navigator Bar */}
      <section
        aria-label="Navigace mezi úlohami"
        className="bg-white rounded-2xl border border-gray-200/80 p-3.5 sm:p-4 shadow-2xs space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-black text-[#1E1B18]">
            Přehled úloh ({answeredIds.size}/{test.questions.length})
          </span>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-gray-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-white border border-gray-300 inline-block" />
              Nezodpovězeno
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#EEF2FF] border border-[#93A8F4] inline-block" />
              Zodpovězeno
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
              Vlaječka ({flaggedQuestions.length})
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {test.questions.map((q, index) => {
            const isActive = index === currentIndex;
            const isAnswered = answeredIds.has(q.id);
            const isFlagged = attempt.flaggedQuestionIds.includes(q.id);
            const checkedEval = !isExamMode ? trainingEvaluationsById[q.id] : undefined;

            let stateClass = 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50';
            if (checkedEval) {
              if (checkedEval.status === 'correct') {
                stateClass = 'bg-emerald-100 border-emerald-400 text-emerald-900 font-extrabold';
              } else if (checkedEval.status === 'partial') {
                stateClass = 'bg-amber-100 border-amber-400 text-amber-900 font-extrabold';
              } else if (checkedEval.status === 'pending_self_assessment') {
                stateClass = 'bg-violet-100 border-violet-400 text-violet-900 font-extrabold';
              } else {
                stateClass = 'bg-red-100 border-red-400 text-red-900 font-extrabold';
              }
            } else if (isAnswered) {
              stateClass = 'bg-[#EEF2FF] border-[#93A8F4] text-[#2B44B8] font-extrabold';
            }

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => goToQuestion(index)}
                aria-label={`Úloha ${q.displayNumber}${isAnswered ? ', zodpovězeno' : ', nezodpovězeno'}${isFlagged ? ', označeno vlaječkou' : ''}`}
                aria-current={isActive ? 'step' : undefined}
                className={cn(
                  'relative min-w-[34px] h-[34px] px-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-center select-none',
                  stateClass,
                  isActive &&
                    'ring-2 ring-[#1E1B18] ring-offset-1 bg-[#F5C400] border-[#C29B00] text-[#1E1B18] font-black shadow-2xs'
                )}
              >
                <span>{q.displayNumber}</span>
                {isFlagged && (
                  <span
                    className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 border-2 border-white"
                    title="Označeno vlaječkou"
                  />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Content Area: Split-Screen with Parent Context OR Centered Single Column */}
      {parentContext ? (
        <div className="space-y-4">
          {/* Mobile (< lg) sticky collapsible parent context bar */}
          <div className="lg:hidden sticky top-[4.5rem] z-20">
            <div className="bg-white/95 backdrop-blur-md rounded-2xl border-2 border-[#2B44B8]/25 shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => setIsMobileContextOpen((open) => !open)}
                aria-expanded={isMobileContextOpen}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left bg-[#EEF2FF]/70 hover:bg-[#EEF2FF] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <SurveyBlueIcon size={16} />
                  <span className="text-sm font-black text-[#2B44B8] truncate">
                    {isMobileContextOpen ? 'Skrýt výchozí text' : 'Zobrazit výchozí text'}
                  </span>
                  <span className="text-[11px] font-bold text-[#2B44B8]/80 bg-white/80 px-2 py-0.5 rounded-full truncate hidden xs:inline">
                    {parentContext.label}
                  </span>
                </div>
                <span aria-hidden="true" className="text-sm font-black text-[#2B44B8] shrink-0">
                  {isMobileContextOpen ? '▴' : '▾'}
                </span>
              </button>

              {isMobileContextOpen && (
                <div className="p-4 border-t border-gray-200/80 max-h-[55vh] overflow-y-auto space-y-3 bg-white">
                  <div className="space-y-1">
                    <div className="text-[11px] font-black uppercase tracking-wider text-[#2B44B8]">
                      {parentContext.label}
                    </div>
                    {parentContext.title && (
                      <h2 className="text-base font-black text-[#1E1B18]">
                        {parentContext.title}
                      </h2>
                    )}
                  </div>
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
          </div>

          {/* Desktop split-screen (left sticky context, right active question) */}
          <div className="lg:grid lg:grid-cols-12 lg:gap-6 items-start">
            <aside
              aria-label="Výchozí text nebo zadání"
              className={cn(
                'hidden lg:block lg:sticky lg:top-24 lg:max-h-[calc(100vh-8.5rem)] lg:overflow-y-auto bg-white rounded-[1.75rem] border border-gray-200/80 shadow-xs p-5 xl:p-6 space-y-3.5 transition-all',
                isSidebarCollapsed ? 'lg:col-span-6 xl:col-span-6' : 'lg:col-span-5 xl:col-span-5'
              )}
            >
              <div className="space-y-1 pb-2.5 border-b border-gray-100">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EEF2FF] text-[#2B44B8] text-[11px] font-black uppercase tracking-wider">
                  <SurveyBlueIcon size={14} />
                  <span>{parentContext.label}</span>
                </div>
                {parentContext.title && (
                  <h2 className="text-lg font-black text-[#1E1B18] leading-snug pt-1">
                    {parentContext.title}
                  </h2>
                )}
              </div>

              <CermatContentRenderer
                html={parentContext.htmlContent}
                svgMarkup={parentContext.svgMarkup}
                imageUrl={parentContext.imageUrl}
                imageCaption={parentContext.imageCaption}
                isIllustrativeImage={parentContext.isIllustrativeImage}
                footnotes={parentContext.footnotes}
              />
            </aside>

            <div className={cn(isSidebarCollapsed ? 'lg:col-span-6 xl:col-span-6' : 'lg:col-span-7 xl:col-span-7')}>
              {questionCard}
            </div>
          </div>
        </div>
      ) : (
        <div className={cn('mx-auto transition-[max-width] duration-200', isSidebarCollapsed ? 'max-w-6xl' : 'max-w-4xl')}>
          {questionCard}
        </div>
      )}

      {/* Formula Sheet Modal (Math only) */}
      {test.subject === 'ma' && (
        <CermatFormulaSheetModal
          open={isFormulaModalOpen}
          onOpenChange={setIsFormulaModalOpen}
          sections={formulaSections}
        />
      )}

      {/* Submit Confirmation Dialog */}
      <Dialog open={isSubmitDialogOpen} onOpenChange={setIsSubmitDialogOpen}>
        <DialogContent className="rounded-[2rem] p-6 sm:p-7 max-w-md bg-white border border-gray-200 shadow-2xl">
          <DialogHeader className="space-y-2">
            <DialogTitle className="text-xl sm:text-2xl font-black text-[#1E1B18]">
              {isResultsHiddenForStudent ? 'Odevzdat test ke kontrole?' : 'Odevzdat test k vyhodnocení?'}
            </DialogTitle>
            <DialogDescription className="text-sm text-gray-600 font-medium">
              {isResultsHiddenForStudent
                ? 'Po odevzdání budou tvé odpovědi uloženy a předány učiteli ke kontrole. Výsledky a správné odpovědi jsou u tohoto testu skryty.'
                : 'Po odevzdání se zobrazí celkové skóre, správné odpovědi i podrobný postup řešení všech úloh.'}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-3 gap-2.5 my-4">
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-center">
              <div className="text-xl font-black text-emerald-800">{answeredIds.size}</div>
              <div className="text-[11px] font-bold text-emerald-700">Zodpovězeno</div>
            </div>
            <div
              className={cn(
                'rounded-2xl border p-3 text-center',
                unansweredQuestions.length > 0
                  ? 'bg-amber-50 border-amber-200'
                  : 'bg-gray-50 border-gray-200'
              )}
            >
              <div
                className={cn(
                  'text-xl font-black',
                  unansweredQuestions.length > 0 ? 'text-amber-800' : 'text-gray-700'
                )}
              >
                {unansweredQuestions.length}
              </div>
              <div
                className={cn(
                  'text-[11px] font-bold',
                  unansweredQuestions.length > 0 ? 'text-amber-700' : 'text-gray-500'
                )}
              >
                Nezodpovězeno
              </div>
            </div>
            <div className="rounded-2xl bg-[#EEF2FF] border border-[#C7D2FE] p-3 text-center">
              <div className="text-xl font-black text-[#2B44B8]">{flaggedQuestions.length}</div>
              <div className="text-[11px] font-bold text-[#2B44B8]">Vlaječkou</div>
            </div>
          </div>

          {unansweredQuestions.length > 0 && (
            <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-3.5 space-y-2 mb-2">
              <div className="flex items-center gap-2 text-xs font-black text-amber-900">
                <InfoPinkIcon size={16} />
                <span>Máš nezodpovězené úlohy – kliknutím se k nim můžeš vrátit:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {unansweredQuestions.slice(0, 12).map((uq) => (
                  <button
                    key={uq.id}
                    type="button"
                    onClick={() => {
                      setIsSubmitDialogOpen(false);
                      goToQuestion(uq.index);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-xs font-black text-amber-900 cursor-pointer"
                  >
                    {uq.displayNumber}
                  </button>
                ))}
                {unansweredQuestions.length > 12 && (
                  <span className="px-2 py-1 text-xs font-bold text-amber-800">
                    +{unansweredQuestions.length - 12} dalších
                  </span>
                )}
              </div>
            </div>
          )}

          {flaggedQuestions.length > 0 && (
            <div className="rounded-2xl bg-[#FAF6EE] border border-gray-200 p-3.5 space-y-2 mb-2">
              <div className="flex items-center gap-2 text-xs font-black text-gray-800">
                <StarPinkIcon size={16} />
                <span>Označené vlaječkou:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {flaggedQuestions.map((fq) => (
                  <button
                    key={fq.id}
                    type="button"
                    onClick={() => {
                      setIsSubmitDialogOpen(false);
                      goToQuestion(fq.index);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 border border-gray-200 text-xs font-black text-[#1E1B18] cursor-pointer"
                  >
                    Úloha {fq.displayNumber}
                  </button>
                ))}
              </div>
            </div>
          )}

          <DialogFooter className="mt-4 gap-2">
            <button
              type="button"
              onClick={() => setIsSubmitDialogOpen(false)}
              className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-extrabold text-sm transition-colors cursor-pointer"
            >
              Vrátit se k testu
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleConfirmSubmit(false)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#F5C400] hover:bg-[#e7b900] text-[#1E1B18] border-b-2 border-[#C29B00] font-black text-sm shadow-xs transition-all cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <span
                    className="w-4 h-4 border-2 border-[#1E1B18] border-t-transparent rounded-full animate-spin"
                    aria-hidden="true"
                  />
                  <span>{isResultsHiddenForStudent ? 'Odevzdávám…' : 'Vyhodnocuji…'}</span>
                </>
              ) : (
                <>
                  <SurveyBlueIcon size={16} />
                  <span>{isResultsHiddenForStudent ? 'Odevzdat test' : 'Odevzdat a vyhodnotit'}</span>
                </>
              )}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
