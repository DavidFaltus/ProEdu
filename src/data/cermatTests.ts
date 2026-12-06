import type { CermatSubject, CermatTest } from '../types/cermat';
import { CERMAT_TEST_CJ_2026_1 } from './cermatTestsCj';
import { CERMAT_TEST_MA_2025_1, CERMAT_TEST_MA_2026_1 } from './cermatTestsMa';

export { CERMAT_TEST_CJ_2026_1, CERMAT_TEST_MA_2025_1, CERMAT_TEST_MA_2026_1 };

/**
 * Static catalog of CERMAT-style 9th-grade didactic tests (ČJ & MA).
 * Works offline, for guest users, and on live hosting without Firestore seeding.
 */
export const CERMAT_TESTS: CermatTest[] = [
  CERMAT_TEST_CJ_2026_1,
  CERMAT_TEST_MA_2026_1,
  CERMAT_TEST_MA_2025_1,
];

/** Looks up a CERMAT test by its `id` or `slug`. */
export function getCermatTestById(testId: string): CermatTest | undefined {
  if (!testId) return undefined;
  const normalized = testId.trim();
  return CERMAT_TESTS.find((t) => t.id === normalized || t.slug === normalized);
}

/** Filters CERMAT tests by subject (`'cj'` | `'ma'`), or returns all tests if omitted. */
export function getCermatTestsBySubject(subject?: CermatSubject): CermatTest[] {
  if (!subject) return [...CERMAT_TESTS];
  return CERMAT_TESTS.filter((t) => t.subject === subject);
}

/** Returns unique term labels available across the catalog (sorted newest first). */
export function getAvailableCermatTerms(): string[] {
  const seen = new Set<string>();
  const sorted = [...CERMAT_TESTS].sort((a, b) => b.year - a.year || a.termLabel.localeCompare(b.termLabel, 'cs'));
  for (const test of sorted) {
    if (test.termLabel) {
      seen.add(test.termLabel);
    }
  }
  return Array.from(seen);
}
