import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookCyanIcon,
  BookWhiteIcon,
  CalendarBlueIcon,
  StarYellowIcon,
  StreakYellowIcon,
  SurveyBlueIcon,
} from '../components/common/CustomIcon';
import { CermatTestShelf, CermatTestShelfSkeleton } from '../components/cermat/CermatTestShelf';
import UnifiedPaywallModal from '../components/common/UnifiedPaywallModal';
import { useAuth } from '../context/AuthContext';
import { CERMAT_TESTS } from '../data/cermatTests';
import {
  CermatTestBestScore,
  CermatTestDraftsByMode,
  getActiveDraftsByMode,
  loadBestScoresByTest,
  loadUserTestCatalog,
} from '../services/cermatTestService';
import type { CermatSubject, CermatTest, CermatTestMode } from '../types/cermat';
import { cn } from '../lib/utils';

type SubjectFilter = 'all' | CermatSubject;

export default function CermatTestsHub() {
  const { user, loading: authLoading, isPremium, isCourseUser, isTeacher } = useAuth();
  const hasTestsAccess = isPremium || isCourseUser || isTeacher;
  const navigate = useNavigate();

  const [tests, setTests] = useState<CermatTest[]>([]);
  const [bestScores, setBestScores] = useState<Record<string, CermatTestBestScore>>({});
  const [draftsByTest, setDraftsByTest] = useState<Record<string, CermatTestDraftsByMode>>({});
  const [selectedMode, setSelectedMode] = useState<CermatTestMode>('training');
  const [selectedSubject, setSelectedSubject] = useState<SubjectFilter>('all');
  const [selectedTerm, setSelectedTerm] = useState<string>('all');
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(true);
  const [isPaywallOpen, setIsPaywallOpen] = useState<boolean>(false);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const refreshDrafts = useCallback(
    (catalog: CermatTest[], uid?: string | null) => {
      const next: Record<string, CermatTestDraftsByMode> = {};
      for (const test of catalog) {
        next[test.id] = getActiveDraftsByMode(test.id, uid);
      }
      setDraftsByTest(next);
    },
    []
  );

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    async function loadCatalogAndScores() {
      setLoadingCatalog(true);
      try {
        const [catalog, scores] = await Promise.all([
          loadUserTestCatalog(user?.uid, { hasPaidAccess: hasTestsAccess }),
          hasTestsAccess
            ? loadBestScoresByTest(user?.uid)
            : Promise.resolve<Record<string, CermatTestBestScore>>({}),
        ]);
        if (cancelled) return;
        setTests(catalog);
        setBestScores(scores);
        if (hasTestsAccess) {
          refreshDrafts(catalog, user?.uid);
        } else {
          setDraftsByTest({});
        }
      } catch (err) {
        console.warn('Nepodařilo se načíst přehled přijímačkových testů:', err);
        if (!cancelled) {
          const fallbackCatalog = hasTestsAccess
            ? CERMAT_TESTS
            : CERMAT_TESTS.filter((t) => t.isPublic && !t.isHidden && !t.isLinkOnly).map((t) => ({
                ...t,
                questions: [],
                parentContexts: [],
                questionCount: t.questions.length || t.officialQuestionCount,
                locked: true,
              }));
          setTests(fallbackCatalog);
          setBestScores({});
          if (hasTestsAccess) {
            refreshDrafts(fallbackCatalog, user?.uid);
          } else {
            setDraftsByTest({});
          }
        }
      } finally {
        if (!cancelled) {
          setLoadingCatalog(false);
        }
      }
    }

    void loadCatalogAndScores();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user?.uid, hasTestsAccess, reloadTick, refreshDrafts]);

  const availableTerms = useMemo(() => {
    const termSet = new Set<string>();
    for (const test of tests) {
      if (test.termLabel) {
        termSet.add(test.termLabel);
      }
    }
    return Array.from(termSet).sort((a, b) => b.localeCompare(a, 'cs'));
  }, [tests]);

  const filteredTests = useMemo(() => {
    return tests.filter((test) => {
      if (selectedSubject !== 'all' && test.subject !== selectedSubject) {
        return false;
      }
      if (selectedTerm !== 'all' && test.termLabel !== selectedTerm) {
        return false;
      }
      return true;
    });
  }, [tests, selectedSubject, selectedTerm]);

  const maTests = useMemo(
    () => filteredTests.filter((test) => test.subject === 'ma'),
    [filteredTests]
  );

  const cjTests = useMemo(
    () => filteredTests.filter((test) => test.subject === 'cj'),
    [filteredTests]
  );

  const completedCount = useMemo(
    () => tests.filter((t) => Boolean(bestScores[t.id])).length,
    [tests, bestScores]
  );

  const activeDraftsCount = useMemo(
    () =>
      tests.filter((t) =>
        Boolean(draftsByTest[t.id]?.training || draftsByTest[t.id]?.exam)
      ).length,
    [tests, draftsByTest]
  );

  const handleStartTest = useCallback(
    (test: CermatTest, mode: CermatTestMode, options?: { fresh?: boolean }) => {
      if (!hasTestsAccess || test.locked) {
        setIsPaywallOpen(true);
        return;
      }
      navigate(`/testy/${test.id}?mode=${mode}${options?.fresh ? '&fresh=1' : ''}`);
    },
    [hasTestsAccess, navigate]
  );

  const handleUnlockRequest = useCallback(() => {
    setIsPaywallOpen(true);
  }, []);

  const handleViewResult = useCallback(
    (test: CermatTest, attemptId: string) => {
      navigate(`/testy/${test.id}/vysledek?attemptId=${encodeURIComponent(attemptId)}`);
    },
    [navigate]
  );

  const showPlaceholders = selectedTerm === 'all';
  const showMaShelf =
    selectedSubject === 'ma' ||
    (selectedSubject === 'all' && (selectedTerm === 'all' || maTests.length > 0));
  const showCjShelf =
    selectedSubject === 'cj' ||
    (selectedSubject === 'all' && (selectedTerm === 'all' || cjTests.length > 0));

  const isLoading = authLoading || loadingCatalog;

  return (
    <div className="space-y-6 md:space-y-8">
      {/* Header */}
      <header className="text-center space-y-3 sm:space-y-4 max-w-3xl mx-auto">
        <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-playful text-gray-700 tracking-tight leading-tight">
          Přijímačkové testy
        </h1>
        <p className="text-sm sm:text-base md:text-lg text-gray-500 font-medium leading-relaxed max-w-2xl mx-auto">
          Vyzkoušej si autentické didaktické testy z češtiny a matematiky. Zvol{' '}
          <strong className="text-[#1E1B18]">Režim zkoušky</strong> s ostrým časovým limitem a vyhodnocením po
          odevzdání, nebo <strong className="text-[#1E1B18]">Tréninkový režim</strong> bez časového limitu s
          okamžitou kontrolou a postupem řešení u každé úlohy.
        </p>

        {/* Quick stats pills */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <div className="bg-white rounded-2xl border border-gray-200/80 px-4 py-2.5 shadow-2xs flex items-center gap-2.5 text-left">
            <div className="w-9 h-9 rounded-xl bg-[#EEF2FF] flex items-center justify-center">
              <SurveyBlueIcon size={20} />
            </div>
            <div>
              <div className="text-[11px] font-bold text-gray-500 uppercase tracking-wide">Dostupné testy</div>
              <div className="text-base font-black text-[#1E1B18] leading-tight">
                {isLoading ? '–' : tests.length}
              </div>
            </div>
          </div>

          {hasTestsAccess ? (
            <div className="bg-white rounded-2xl border border-gray-200/80 px-4 py-2.5 shadow-2xs flex items-center gap-2.5 text-left">
              <div className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center">
                <StarYellowIcon size={20} />
              </div>
              <div>
                <div className="text-[11px] font-bold text-gray-500 uppercase tracking-wide">Dokončeno</div>
                <div className="text-base font-black text-[#1E1B18] leading-tight">
                  {isLoading ? '–' : `${completedCount} / ${tests.length}`}
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleUnlockRequest}
              className="bg-gradient-to-r from-[#F5C400] to-amber-400 hover:from-[#e5b800] hover:to-amber-500 rounded-2xl border border-[#D9AE00]/60 px-4 py-2.5 shadow-xs hover:shadow-md flex items-center gap-2.5 text-left transition-all cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-white/70 flex items-center justify-center text-[#1E1B18]">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="w-4 h-4"
                >
                  <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </div>
              <div>
                <div className="text-[11px] font-extrabold text-[#1E1B18]/75 uppercase tracking-wide">
                  ProEducator Premium
                </div>
                <div className="text-sm font-black text-[#1E1B18] leading-tight">
                  Odemknout všechny testy
                </div>
              </div>
            </button>
          )}

          {hasTestsAccess && !isLoading && activeDraftsCount > 0 && (
            <div className="bg-amber-50 rounded-2xl border border-amber-200 px-4 py-2.5 shadow-2xs flex items-center gap-2.5 text-left">
              <div className="w-9 h-9 rounded-xl bg-[#F5C400]/30 flex items-center justify-center">
                <StreakYellowIcon size={20} />
              </div>
              <div>
                <div className="text-[11px] font-bold text-amber-800/80 uppercase tracking-wide">Rozpracováno</div>
                <div className="text-base font-black text-amber-950 leading-tight">{activeDraftsCount}</div>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Mode Selector Strip (CTA cards styled to match Practice.tsx subject cards) */}
      <div
        role="group"
        aria-label="Výběr režimu testu"
        className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4"
      >
        <button
          type="button"
          aria-pressed={selectedMode === 'training'}
          onClick={() => setSelectedMode('training')}
          className={cn(
            'group cursor-pointer rounded-2xl sm:rounded-3xl p-4 sm:p-5 border text-left transition-all duration-300 md:hover:-translate-y-0.5 relative overflow-hidden flex items-center gap-3.5 sm:gap-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500',
            selectedMode === 'training'
              ? 'border-transparent bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg sm:shadow-xl shadow-teal-900/15 ring-2 sm:ring-4 ring-emerald-500/25 ring-offset-1 sm:ring-offset-2'
              : 'bg-white border-gray-200/80 hover:border-emerald-500 shadow-sm hover:shadow-xl'
          )}
        >
          <div
            className={cn(
              'w-11 h-11 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 shadow-sm transition-transform duration-300 group-hover:scale-105',
              selectedMode === 'training'
                ? 'bg-white/20 text-white'
                : 'bg-gray-100 text-gray-700'
            )}
          >
            {selectedMode === 'training' ? (
              <BookWhiteIcon className="w-6 h-6 sm:w-8 sm:h-8" />
            ) : (
              <BookCyanIcon className="w-6 h-6 sm:w-8 sm:h-8" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span
                className={cn(
                  'text-base sm:text-xl font-sans font-black tracking-tight transition-colors duration-300',
                  selectedMode === 'training'
                    ? 'text-white'
                    : 'text-[#1E1B18] group-hover:text-emerald-600'
                )}
              >
                Tréninkový režim
              </span>
              {selectedMode === 'training' && (
                <span className="inline-flex text-[11px] font-black uppercase tracking-wider bg-white/25 px-2.5 py-1 rounded-full text-white shrink-0">
                  Vybráno
                </span>
              )}
            </div>
            <p
              className={cn(
                'text-xs sm:text-sm font-medium mt-1 leading-snug',
                selectedMode === 'training' ? 'text-white/95' : 'text-gray-500'
              )}
            >
              Bez časového tlaku. Každou úlohu si můžeš kdykoli zkontrolovat tlačítkem{' '}
              <strong className={selectedMode === 'training' ? 'text-white font-extrabold' : 'text-[#1E1B18]'}>
                Zkontrolovat
              </strong>{' '}
              a hned si projít postup řešení.
            </p>
          </div>
        </button>

        <button
          type="button"
          aria-pressed={selectedMode === 'exam'}
          onClick={() => setSelectedMode('exam')}
          className={cn(
            'group cursor-pointer rounded-2xl sm:rounded-3xl p-4 sm:p-5 border text-left transition-all duration-300 md:hover:-translate-y-0.5 relative overflow-hidden flex items-center gap-3.5 sm:gap-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500',
            selectedMode === 'exam'
              ? 'border-transparent bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-lg sm:shadow-xl shadow-orange-900/15 ring-2 sm:ring-4 ring-amber-500/25 ring-offset-1 sm:ring-offset-2'
              : 'bg-white border-gray-200/80 hover:border-amber-500 shadow-sm hover:shadow-xl'
          )}
        >
          <div
            className={cn(
              'w-11 h-11 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 shadow-sm transition-transform duration-300 group-hover:scale-105',
              selectedMode === 'exam'
                ? 'bg-white/20 text-white'
                : 'bg-amber-50 text-amber-600'
            )}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="w-6 h-6 sm:w-7 sm:h-7"
            >
              <line x1="10" x2="14" y1="2" y2="2" />
              <line x1="12" x2="15" y1="14" y2="11" />
              <circle cx="12" cy="14" r="8" />
            </svg>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span
                className={cn(
                  'text-base sm:text-xl font-sans font-black tracking-tight transition-colors duration-300',
                  selectedMode === 'exam'
                    ? 'text-white'
                    : 'text-[#1E1B18] group-hover:text-amber-600'
                )}
              >
                Režim zkoušky
              </span>
              {selectedMode === 'exam' && (
                <span className="inline-flex text-[11px] font-black uppercase tracking-wider bg-white/25 px-2.5 py-1 rounded-full text-white shrink-0">
                  Vybráno
                </span>
              )}
            </div>
            <p
              className={cn(
                'text-xs sm:text-sm font-medium mt-1 leading-snug',
                selectedMode === 'exam' ? 'text-white/95' : 'text-gray-500'
              )}
            >
              Skutečný odpočet času (60 min ČJ / 70 min MA), automatické průběžné ukládání a kompletní výsledková
              listina po odevzdání.
            </p>
          </div>
        </button>
      </div>

      {/* Filter Bar */}
      <section
        aria-label="Filtrování testů"
        className="bg-white rounded-[1.5rem] border border-gray-200/80 p-3.5 sm:p-4 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-3.5"
      >
        {/* Subject Tabs */}
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filtr podle předmětu">
          {(
            [
              { key: 'all', label: 'Všechny předměty' },
              { key: 'cj', label: 'Český jazyk' },
              { key: 'ma', label: 'Matematika' },
            ] as const
          ).map((tab) => {
            const isActive = selectedSubject === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedSubject(tab.key)}
                className={cn(
                  'px-4 py-2 rounded-xl text-sm font-extrabold transition-all cursor-pointer select-none',
                  isActive
                    ? 'bg-[#F5C400] text-[#1E1B18] border-b-2 border-[#C29B00] shadow-xs'
                    : 'bg-[#FAF6EE] text-gray-600 hover:bg-gray-100 hover:text-[#1E1B18]'
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Term / Year selector */}
        <div className="flex items-center gap-2.5">
          <label
            htmlFor="cermat-term-filter"
            className="text-xs font-extrabold text-gray-500 uppercase tracking-wide flex items-center gap-1.5 shrink-0"
          >
            <CalendarBlueIcon size={14} />
            <span>Termín</span>
          </label>
          <select
            id="cermat-term-filter"
            value={selectedTerm}
            onChange={(e) => setSelectedTerm(e.target.value)}
            className="min-h-[40px] flex-1 md:flex-initial md:min-w-[230px] rounded-xl border border-gray-200 bg-[#FAF6EE]/70 px-3 py-2 text-sm font-bold text-[#1E1B18] focus:outline-none focus:ring-2 focus:ring-[#2B44B8]/30 focus:border-[#2B44B8] cursor-pointer"
          >
            <option value="all">Všechny termíny</option>
            {availableTerms.map((term) => (
              <option key={term} value={term}>
                {term}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Tests Bookshelves / Loading Skeleton / Empty State */}
      {isLoading ? (
        <section aria-label="Načítání přijímačkových testů" className="space-y-8">
          <CermatTestShelfSkeleton subject="ma" />
          <CermatTestShelfSkeleton subject="cj" />
        </section>
      ) : filteredTests.length === 0 ? (
        <div className="bg-white rounded-[1.75rem] border border-gray-200/80 p-10 text-center space-y-4 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-[#FAF6EE] flex items-center justify-center mx-auto">
            <SurveyBlueIcon size={30} />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-black text-[#1E1B18]">
              {tests.length === 0
                ? 'Zatím zde nejsou žádné publikované testy'
                : 'Žádný test neodpovídá zvolenému filtru'}
            </h2>
            <p className="text-sm text-gray-500 font-medium">
              {tests.length === 0
                ? 'Nové přijímačkové testy budou brzy přidány.'
                : 'Zkus změnit předmět nebo zobrazit všechny dostupné termíny.'}
            </p>
          </div>
          {tests.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedSubject('all');
                setSelectedTerm('all');
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F5C400] hover:bg-[#e5b800] text-[#1E1B18] font-black text-sm shadow-xs transition-all cursor-pointer"
            >
              Zobrazit všechny testy
            </button>
          )}
        </div>
      ) : (
        <section aria-label="Seznam přijímačkových testů" className="space-y-8">
          {showMaShelf && (
            <CermatTestShelf
              subject="ma"
              tests={maTests}
              selectedMode={selectedMode}
              bestScores={bestScores}
              draftsByTest={draftsByTest}
              showPlaceholders={showPlaceholders}
              isLocked={!hasTestsAccess}
              onStart={handleStartTest}
              onUnlock={handleUnlockRequest}
              onViewResult={handleViewResult}
            />
          )}
          {showCjShelf && (
            <CermatTestShelf
              subject="cj"
              tests={cjTests}
              selectedMode={selectedMode}
              bestScores={bestScores}
              draftsByTest={draftsByTest}
              showPlaceholders={showPlaceholders}
              isLocked={!hasTestsAccess}
              onStart={handleStartTest}
              onUnlock={handleUnlockRequest}
              onViewResult={handleViewResult}
            />
          )}
        </section>
      )}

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
