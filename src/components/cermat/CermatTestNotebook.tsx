import React, { useMemo } from 'react';
import { cn } from '../../lib/utils';
import type {
  CermatTestBestScore,
  CermatTestDraftsByMode,
} from '../../services/cermatTestService';
import type { CermatTest, CermatTestMode, CermatUserAttempt } from '../../types/cermat';
import { isQuestionAnswered } from '../../utils/cermatEvaluator';

const PUNCH_HOLE_COUNT = 8;
const PUNCH_HOLE_INDICES = Array.from({ length: PUNCH_HOLE_COUNT }, (_, idx) => idx);

/**
 * Formats seconds as `MM:SS` (clamped at 0 for non-finite or negative values).
 */
export function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Extracts a clean term subtitle by stripping a leading `${year} – ` / `${year} - ` prefix.
 * E.g. `"2026 – 1. řádný termín"` -> `"1. řádný termín"`.
 */
export function formatTermSubtitle(termLabel: string, year: number): string {
  const trimmed = (termLabel ?? '').trim();
  if (!trimmed) return '';
  const escapedYear = String(year).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const stripped = trimmed.replace(new RegExp(`^${escapedYear}\\s*[–—\\-:]\\s*`), '').trim();
  return stripped || trimmed;
}

function getContinueModeLabel(mode: CermatTestMode): string {
  return mode === 'training' ? 'Pokračovat v tréninku' : 'Pokračovat ve zkoušce';
}

function getStartModeLabel(mode: CermatTestMode): string {
  return mode === 'training' ? 'Zahájit trénink' : 'Zahájit zkoušku';
}

export interface CermatTestNotebookProps {
  test: CermatTest;
  selectedMode: CermatTestMode;
  bestScore?: CermatTestBestScore;
  drafts?: CermatTestDraftsByMode;
  /** Deprecated single-draft fallback kept for backwards compatibility. */
  draft?: CermatUserAttempt | null;
  locked?: boolean;
  onStart: (test: CermatTest, mode: CermatTestMode, options?: { fresh?: boolean }) => void;
  onUnlock?: (test: CermatTest) => void;
  onViewResult: (test: CermatTest, attemptId: string) => void;
}

export function CermatTestNotebook({
  test,
  selectedMode,
  bestScore,
  drafts,
  draft,
  locked = false,
  onStart,
  onUnlock,
  onViewResult,
}: CermatTestNotebookProps) {
  const isMath = test.subject === 'ma';
  const isLocked = Boolean(locked || test.locked);

  const trainingDraft = isLocked
    ? null
    : drafts?.training ?? (draft?.mode === 'training' ? draft : null);
  const examDraft = isLocked
    ? null
    : drafts?.exam ?? (draft?.mode === 'exam' ? draft : null);

  const otherMode: CermatTestMode = selectedMode === 'training' ? 'exam' : 'training';
  const currentModeDraft = selectedMode === 'training' ? trainingDraft : examDraft;
  const otherModeDraft = selectedMode === 'training' ? examDraft : trainingDraft;
  const hasAnyDraft = Boolean(currentModeDraft || otherModeDraft);
  const displayedDraft = currentModeDraft ?? otherModeDraft;

  const resolvedDraftAnsweredCount = useMemo(() => {
    if (!displayedDraft) return 0;
    return test.questions.filter((q) =>
      isQuestionAnswered(q, displayedDraft.answers[q.id])
    ).length;
  }, [displayedDraft, test.questions]);

  const subjectUpperLabel = isMath ? 'MATEMATIKA' : 'ČESKÝ JAZYK';
  const termSubtitle = formatTermSubtitle(test.termLabel, test.year);

  const cornerBadgeLabel = isLocked
    ? 'PREMIUM'
    : hasAnyDraft
      ? 'ROZPRACOVÁNO'
      : bestScore
        ? bestScore.resultsHidden
          ? 'ODEVZDÁNO'
          : 'SPLNĚNO'
        : null;

  const primaryCtaLabel = isLocked
    ? 'Odemknout'
    : currentModeDraft
      ? getContinueModeLabel(selectedMode)
      : getStartModeLabel(selectedMode);

  const secondaryCtaLabel =
    !isLocked && otherModeDraft ? getContinueModeLabel(otherMode) : null;

  const showRestartButton = !isLocked && Boolean(currentModeDraft);

  const handlePrimaryStart = () => {
    if (isLocked) {
      onUnlock?.(test);
      return;
    }
    onStart(test, selectedMode);
  };

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handlePrimaryStart();
    }
  };

  const totalQuestionCount = test.questions.length || test.officialQuestionCount;

  return (
    <article
      tabIndex={0}
      role="group"
      aria-label={`${isMath ? 'Matematika' : 'Český jazyk'} ${test.year}${termSubtitle ? `, ${termSubtitle}` : ''} – ${primaryCtaLabel}`}
      onClick={handlePrimaryStart}
      onKeyDown={handleCardKeyDown}
      className={cn(
        'group relative flex h-[312px] sm:h-[322px] w-full select-none cursor-pointer',
        'rounded-r-2xl rounded-l-[10px]',
        'transition-all duration-200 ease-out hover:-translate-y-1.5',
        'shadow-[0_6px_14px_-4px_rgba(30,27,24,0.24),inset_0_1px_0_rgba(255,255,255,0.22)]',
        'hover:shadow-[0_12px_22px_-6px_rgba(30,27,24,0.28),inset_0_1px_0_rgba(255,255,255,0.26)]',
        'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#F5C400] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF6EE]',
        isMath
          ? 'bg-gradient-to-br from-[#3C58EE] via-[#3550E5] to-[#2941CA]'
          : 'bg-gradient-to-br from-[#EE4A86] via-[#E63D7A] to-[#CE2B67]'
      )}
    >
      {/* Overlapping top-right status pill */}
      {cornerBadgeLabel && (
        <span
          className={cn(
            'pointer-events-none absolute -top-2.5 right-2.5 z-20 rotate-2',
            'rounded-full bg-[#F5C400] px-2.5 py-0.5',
            'text-[10px] font-black uppercase tracking-wide text-[#1E1B18]',
            'shadow-sm border border-[#D9AE00]/45 whitespace-nowrap'
          )}
        >
          {cornerBadgeLabel}
        </span>
      )}

      {/* Top-right restart icon button (only when current selected mode has an active draft) */}
      {showRestartButton && (
        <div className="group/restart absolute top-[18px] right-2 z-30">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onStart(test, selectedMode, { fresh: true });
            }}
            aria-label="Začít znovu"
            className={cn(
              'w-[26px] h-[26px] rounded-full inline-flex items-center justify-center',
              'bg-white/20 hover:bg-white/32 active:scale-95 text-white',
              'border border-white/35 shadow-2xs transition-all cursor-pointer',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C400]'
            )}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="w-3.5 h-3.5"
            >
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>
          <span
            role="tooltip"
            className={cn(
              'pointer-events-none absolute top-full right-0 mt-1.5 z-40',
              'rounded-lg bg-[#1E1B18] px-2.5 py-1 text-[11px] font-bold text-white whitespace-nowrap shadow-md',
              'opacity-0 translate-y-0.5 transition-all duration-150',
              'group-hover/restart:opacity-100 group-hover/restart:translate-y-0',
              'group-focus-within/restart:opacity-100 group-focus-within/restart:translate-y-0'
            )}
          >
            Začít znovu
          </span>
        </div>
      )}

      {/* Left punch-hole spine with vertical dashed divider */}
      <div
        aria-hidden="true"
        className="w-[24px] sm:w-[26px] shrink-0 border-r border-dashed border-white/35 flex flex-col items-center justify-between py-4"
      >
        {PUNCH_HOLE_INDICES.map((holeIdx) => (
          <span
            key={holeIdx}
            className="w-2.5 h-2.5 rounded-full bg-[#FAF6EE] shadow-[inset_0_1.5px_2px_rgba(30,27,24,0.26)]"
          />
        ))}
      </div>

      {/* Main notebook cover */}
      <div className="flex-1 min-w-0 flex flex-col items-center text-center px-3 2xl:px-3.5 pt-4 pb-3.5">
        {/* White subject & term label sticker */}
        <div
          className={cn(
            'bg-white rounded-xl px-3 py-1.5 shadow-2xs self-center mx-auto text-center',
            showRestartButton ? 'max-w-[calc(100%-36px)]' : 'max-w-full'
          )}
        >
          <div
            className={cn(
              'text-[11px] font-black uppercase tracking-wide leading-tight',
              isMath ? 'text-[#3550E5]' : 'text-[#E63D7A]'
            )}
          >
            {subjectUpperLabel}
          </div>
          {termSubtitle && (
            <div className="text-[11px] font-semibold text-gray-600 leading-tight mt-0.5 truncate">
              {termSubtitle}
            </div>
          )}
        </div>

        {/* Prominent playful year */}
        <div
          className={cn(
            'font-playful text-[2.65rem] sm:text-[2.95rem] leading-none text-white tracking-tight drop-shadow-[0_1px_1px_rgba(0,0,0,0.1)] text-center',
            secondaryCtaLabel ? 'mt-3 mb-1.5' : 'mt-4 mb-2'
          )}
        >
          {test.year}
        </div>

        {/* Compact official test metadata */}
        <p className="text-xs font-semibold text-white/90 tracking-tight leading-snug text-center">
          {test.officialQuestionCount} úloh · {test.maxPoints} b. · {test.timeLimitMinutes} min
        </p>

        {/* Consistent status zone above CTA buttons */}
        <div
          className={cn(
            'mt-auto w-full flex flex-col items-center justify-end text-center',
            secondaryCtaLabel ? 'pt-2 mb-2' : 'pt-3 mb-2.5 min-h-[38px]'
          )}
        >
          {isLocked ? (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-black/15 px-3 py-1 text-[11.5px] font-bold text-white/95">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="w-3.5 h-3.5 shrink-0"
              >
                <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <span>Pouze s Premium</span>
            </div>
          ) : displayedDraft ? (
            <p className="text-[11.5px] font-bold text-white/95 leading-snug text-center">
              Rozpracováno ({resolvedDraftAnsweredCount} z {totalQuestionCount})
            </p>
          ) : bestScore ? (
            bestScore.resultsHidden ? (
              <p className="text-[11.5px] font-bold text-white/95 leading-snug text-center">
                Odevzdáno · {bestScore.attemptsCount}×
              </p>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onViewResult(test, bestScore.lastAttemptId);
                }}
                className="text-[11.5px] font-bold text-white/95 hover:text-white hover:underline text-center cursor-pointer leading-snug transition-colors"
              >
                Nejlepší skóre {bestScore.bestScore} / {bestScore.maxScore} b.{' '}
                <span className="whitespace-nowrap">· {bestScore.attemptsCount}×&nbsp;→</span>
              </button>
            )
          ) : (
            <p className="text-xs font-semibold text-white/80 leading-snug text-center">
              Zatím nezkoušeno
            </p>
          )}
        </div>

        {/* Bottom CTA button stack */}
        <div className="w-full space-y-1.5">
          {secondaryCtaLabel && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onStart(test, otherMode);
              }}
              className="w-full py-1.5 px-2.5 rounded-xl bg-white/18 hover:bg-white/28 active:scale-[0.99] text-white border border-white/30 font-extrabold text-[12px] whitespace-nowrap transition-all cursor-pointer"
            >
              {secondaryCtaLabel}
            </button>
          )}

          {/* Bottom yellow primary CTA button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handlePrimaryStart();
            }}
            className="w-full py-2.5 px-2.5 rounded-xl bg-[#F5C400] hover:bg-[#e5b800] active:scale-[0.99] text-[#1E1B18] font-extrabold text-[13px] sm:text-[13.5px] whitespace-nowrap shadow-xs transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            {isLocked && (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="w-3.5 h-3.5 shrink-0"
              >
                <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            )}
            <span>{primaryCtaLabel}</span>
          </button>
        </div>
      </div>
    </article>
  );
}

export interface CermatTestPlaceholderNotebookProps {
  year: number;
}

export function CermatTestPlaceholderNotebook({ year }: CermatTestPlaceholderNotebookProps) {
  return (
    <div
      aria-disabled="true"
      className={cn(
        'flex h-[312px] sm:h-[322px] w-full flex-col items-center justify-center gap-1.5 select-none',
        'rounded-2xl border-2 border-dashed border-[#CBBBA0] bg-[#F3ECE0]/65 px-4 text-center'
      )}
    >
      <span className="font-playful text-4xl sm:text-[2.65rem] leading-none text-[#A89880] tracking-tight">
        {year}
      </span>
      <span className="text-xs font-bold text-[#A89880]">Připravujeme</span>
    </div>
  );
}
