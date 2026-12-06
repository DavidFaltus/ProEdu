import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '../../lib/utils';
import type {
  CermatTestBestScore,
  CermatTestDraftsByMode,
} from '../../services/cermatTestService';
import type { CermatSubject, CermatTest, CermatTestMode } from '../../types/cermat';
import { CermatTestNotebook, CermatTestPlaceholderNotebook } from './CermatTestNotebook';

const PLACEHOLDER_CANDIDATE_YEARS = [2025, 2024, 2023, 2022] as const;
const MIN_SHELF_SLOTS = 5;

const CARD_SLOT_CLASS =
  'w-[218px] sm:w-[228px] xl:w-[calc((100%-64px)/5)] xl:min-w-[190px] shrink-0';

function getShelfSubjectMeta(subject: CermatSubject) {
  if (subject === 'ma') {
    return {
      title: 'Matematika',
      titleColorClass: 'text-[#3550E5]',
      skeletonTintClass: 'bg-[#3550E5]/12 border-[#3550E5]/20',
    };
  }
  return {
    title: 'Český jazyk',
    titleColorClass: 'text-[#E63D7A]',
    skeletonTintClass: 'bg-[#E63D7A]/12 border-[#E63D7A]/20',
  };
}

/**
 * Formats an accurate Czech shelf status summary.
 * - If any drafts exist: `1 rozpracovaný` / `2 rozpracované` / `5 rozpracovaných`
 * - Otherwise completed out of available tests with proper Czech declension.
 */
function formatShelfStatusSummary(
  totalTests: number,
  completedTests: number,
  draftTests: number
): string {
  if (draftTests > 0) {
    if (draftTests === 1) return '1 rozpracovaný';
    if (draftTests >= 2 && draftTests <= 4) return `${draftTests} rozpracované`;
    return `${draftTests} rozpracovaných`;
  }

  if (totalTests === 0) {
    return '0 dostupných testů';
  }

  const preposition =
    totalTests === 2 || totalTests === 3 || totalTests === 4 || totalTests === 7 ? 'ze' : 'z';
  const testGenitive = totalTests === 1 ? 'testu' : 'testů';
  const doneAdjective =
    completedTests === 1
      ? 'hotový'
      : completedTests >= 2 && completedTests <= 4
        ? 'hotové'
        : 'hotových';

  return `${completedTests} ${preposition} ${totalTests} ${testGenitive} ${doneAdjective}`;
}

function WoodenShelfPlank() {
  return (
    <div
      aria-hidden="true"
      className="relative z-0 h-3.5 sm:h-4 w-full rounded-md overflow-hidden shadow-[0_6px_14px_-3px_rgba(92,66,34,0.24)]"
      style={{
        background:
          'linear-gradient(180deg, #EEDDC1 0%, #E5CEAA 18%, #CFAF80 68%, #B99562 100%)',
      }}
    >
      <div className="h-[2px] w-full bg-white/40" />
      <div className="absolute inset-x-0 bottom-0 h-[2px] bg-[#8E6A3A]/35" />
    </div>
  );
}

export interface CermatTestShelfProps {
  subject: CermatSubject;
  tests: CermatTest[];
  selectedMode: CermatTestMode;
  bestScores: Record<string, CermatTestBestScore>;
  draftsByTest: Record<string, CermatTestDraftsByMode>;
  showPlaceholders: boolean;
  isLocked?: boolean;
  onStart: (test: CermatTest, mode: CermatTestMode, options?: { fresh?: boolean }) => void;
  onUnlock?: (test: CermatTest) => void;
  onViewResult: (test: CermatTest, attemptId: string) => void;
}

export function CermatTestShelf({
  subject,
  tests,
  selectedMode,
  bestScores,
  draftsByTest,
  showPlaceholders,
  isLocked = false,
  onStart,
  onUnlock,
  onViewResult,
}: CermatTestShelfProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const meta = getShelfSubjectMeta(subject);

  const sortedTests = useMemo(
    () =>
      [...tests].sort(
        (a, b) => b.year - a.year || a.termLabel.localeCompare(b.termLabel, 'cs')
      ),
    [tests]
  );

  const placeholderYears = useMemo(() => {
    if (!showPlaceholders || sortedTests.length >= MIN_SHELF_SLOTS) {
      return [];
    }
    const existingYears = new Set(sortedTests.map((t) => t.year));
    const needed = MIN_SHELF_SLOTS - sortedTests.length;
    return PLACEHOLDER_CANDIDATE_YEARS.filter((year) => !existingYears.has(year)).slice(
      0,
      needed
    );
  }, [showPlaceholders, sortedTests]);

  const statusSummary = useMemo(() => {
    if (isLocked) {
      const count = sortedTests.length;
      if (count === 0) return '0 dostupných testů';
      if (count === 1) return '1 test v Premium';
      if (count >= 2 && count <= 4) return `${count} testy v Premium`;
      return `${count} testů v Premium`;
    }
    const completedCount = sortedTests.filter((t) => Boolean(bestScores[t.id])).length;
    const draftCount = sortedTests.filter((t) =>
      Boolean(draftsByTest[t.id]?.training || draftsByTest[t.id]?.exam)
    ).length;
    return formatShelfStatusSummary(sortedTests.length, completedCount, draftCount);
  }, [isLocked, sortedTests, bestScores, draftsByTest]);

  const updateScrollButtons = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(maxScroll - el.scrollLeft > 2);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    const el = scrollRef.current;
    if (!el) return;

    const handleScroll = () => updateScrollButtons();
    el.addEventListener('scroll', handleScroll, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => updateScrollButtons());
      resizeObserver.observe(el);
    }
    window.addEventListener('resize', handleScroll);

    return () => {
      el.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      resizeObserver?.disconnect();
    };
  }, [updateScrollButtons, sortedTests.length, placeholderYears.length]);

  const scrollShelfBy = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = Math.max(240, Math.round(el.clientWidth * 0.72));
    el.scrollBy({
      left: direction * distance,
      behavior: 'smooth',
    });
  };

  return (
    <section aria-label={`Police sešitů – ${meta.title}`} className="space-y-1">
      {/* Shelf header row */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
          <h2
            className={cn(
              'font-playful text-2xl sm:text-3xl tracking-tight leading-tight',
              meta.titleColorClass
            )}
          >
            {meta.title}
          </h2>
          <span className="text-xs sm:text-sm font-medium text-[#5c554e]">
            {statusSummary}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => scrollShelfBy(-1)}
            disabled={!canScrollLeft}
            aria-label={`Posunout sešity předmětu ${meta.title} doleva`}
            className={cn(
              'w-9 h-9 rounded-full bg-white border border-gray-300/90 flex items-center justify-center shadow-2xs transition-all',
              canScrollLeft
                ? 'text-[#1E1B18] hover:bg-gray-50 hover:border-gray-400 cursor-pointer'
                : 'text-gray-300 opacity-55 cursor-not-allowed'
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
              className="w-4 h-4"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => scrollShelfBy(1)}
            disabled={!canScrollRight}
            aria-label={`Posunout sešity předmětu ${meta.title} doprava`}
            className={cn(
              'w-9 h-9 rounded-full bg-white border border-gray-300/90 flex items-center justify-center shadow-2xs transition-all',
              canScrollRight
                ? 'text-[#1E1B18] hover:bg-gray-50 hover:border-gray-400 cursor-pointer'
                : 'text-gray-300 opacity-55 cursor-not-allowed'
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
              className="w-4 h-4"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </div>
      </div>

      {/* Notebooks resting on the wooden plank */}
      <div className="relative">
        <div
          ref={scrollRef}
          className={cn(
            'relative z-10 flex items-end gap-4 overflow-x-auto pt-6 pb-0 px-0.5',
            '[&::-webkit-scrollbar]:hidden [scrollbar-width:none]'
          )}
        >
          {sortedTests.map((test) => {
            const drafts = draftsByTest[test.id];

            return (
              <div key={test.id} className={CARD_SLOT_CLASS}>
                <CermatTestNotebook
                  test={test}
                  selectedMode={selectedMode}
                  bestScore={isLocked ? undefined : bestScores[test.id]}
                  drafts={isLocked ? undefined : drafts}
                  locked={isLocked || Boolean(test.locked)}
                  onStart={onStart}
                  onUnlock={onUnlock}
                  onViewResult={onViewResult}
                />
              </div>
            );
          })}

          {placeholderYears.map((year) => (
            <div key={`placeholder-${subject}-${year}`} className={CARD_SLOT_CLASS}>
              <CermatTestPlaceholderNotebook year={year} />
            </div>
          ))}
        </div>

        <WoodenShelfPlank />
      </div>
    </section>
  );
}

export interface CermatTestShelfSkeletonProps {
  subject: CermatSubject;
}

export function CermatTestShelfSkeleton({ subject }: CermatTestShelfSkeletonProps) {
  const meta = getShelfSubjectMeta(subject);

  return (
    <section aria-label={`Načítání police – ${meta.title}`} className="space-y-1">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2
            className={cn(
              'font-playful text-2xl sm:text-3xl tracking-tight leading-tight',
              meta.titleColorClass
            )}
          >
            {meta.title}
          </h2>
          <div className="h-4 w-28 rounded-md bg-gray-200/90 animate-pulse" />
        </div>

        <div className="flex items-center gap-2 shrink-0" aria-hidden="true">
          <div className="w-9 h-9 rounded-full bg-white/80 border border-gray-200" />
          <div className="w-9 h-9 rounded-full bg-white/80 border border-gray-200" />
        </div>
      </div>

      <div className="relative">
        <div
          className={cn(
            'relative z-10 flex items-end gap-4 overflow-x-auto pt-6 pb-0 px-0.5',
            '[&::-webkit-scrollbar]:hidden [scrollbar-width:none]'
          )}
        >
          {[0, 1, 2, 3, 4].map((slotIdx) => (
            <div key={slotIdx} className={CARD_SLOT_CLASS}>
              <div
                className={cn(
                  'h-[312px] sm:h-[322px] w-full rounded-r-2xl rounded-l-[10px] border animate-pulse flex overflow-hidden',
                  slotIdx < 2
                    ? meta.skeletonTintClass
                    : 'bg-[#F3ECE0]/70 border-2 border-dashed border-[#D8CBB5]'
                )}
              >
                {slotIdx < 2 && (
                  <>
                    <div className="w-[26px] shrink-0 border-r border-dashed border-white/40" />
                    <div className="flex-1 p-3.5 flex flex-col items-center gap-3">
                      <div className="h-10 w-3/4 rounded-xl bg-white/75" />
                      <div className="h-10 w-24 rounded-lg bg-white/50 mt-2" />
                      <div className="h-3.5 w-3/4 rounded bg-white/40" />
                      <div className="mt-auto w-full flex flex-col items-center space-y-2.5">
                        <div className="h-3.5 w-2/3 rounded bg-white/40" />
                        <div className="h-10 w-full rounded-xl bg-[#F5C400]/55" />
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        <WoodenShelfPlank />
      </div>
    </section>
  );
}
