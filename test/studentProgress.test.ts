import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePracticeSubject,
  parseTestAttempt,
  parseActivePracticeSession,
  buildStudentProgressMetrics
} from '../src/services/studentProgressService';
import { PracticeSubtopic } from '../src/types';

function makeSubtopicMap(items: PracticeSubtopic[]): Map<string, PracticeSubtopic> {
  const map = new Map<string, PracticeSubtopic>();
  for (const item of items) {
    map.set(item.id, item);
  }
  return map;
}

test('normalizePracticeSubject normalizes Czech and Math variants case-insensitively', () => {
  // Czech variants
  assert.equal(normalizePracticeSubject('Čeština'), 'Čeština');
  assert.equal(normalizePracticeSubject('Český jazyk'), 'Čeština');
  assert.equal(normalizePracticeSubject('cestina'), 'Čeština');
  assert.equal(normalizePracticeSubject('CESTINA'), 'Čeština');
  assert.equal(normalizePracticeSubject('čj'), 'Čeština');
  assert.equal(normalizePracticeSubject('CJ'), 'Čeština');
  assert.equal(normalizePracticeSubject('ČJL'), 'Čeština');

  // Math variants
  assert.equal(normalizePracticeSubject('Matematika'), 'Matematika');
  assert.equal(normalizePracticeSubject('matematika'), 'Matematika');
  assert.equal(normalizePracticeSubject('MATH'), 'Matematika');
  assert.equal(normalizePracticeSubject('math'), 'Matematika');
  assert.equal(normalizePracticeSubject('mat'), 'Matematika');
  assert.equal(normalizePracticeSubject('MA'), 'Matematika');

  // Fallback to title when raw subject is missing
  assert.equal(normalizePracticeSubject(undefined, 'Matematické rovnice'), 'Matematika');
  assert.equal(normalizePracticeSubject('', 'Vyjmenovaná slova po B'), 'Čeština');
});

test('parseTestAttempt parses standard JSON description doc cleanly', () => {
  const subtopics = makeSubtopicMap([
    {
      id: 'sub_zlomky',
      title: 'Zlomky a desetinná čísla',
      topicId: 'top_cisla',
      subjectId: 'math'
    }
  ]);

  const created = new Date('2026-10-15T14:30:00.000Z');
  const attempt = parseTestAttempt(
    'test_json_1',
    {
      studentId: 'stu_1',
      topic: 'sub_zlomky',
      description: JSON.stringify({
        subtopicId: 'sub_zlomky',
        score: 8,
        totalQuestions: 10,
        percentage: 80,
        subjectId: 'math'
      }),
      createdAt: { toDate: () => created }
    },
    subtopics
  );

  assert.ok(attempt);
  assert.equal(attempt.id, 'test_json_1');
  assert.equal(attempt.studentId, 'stu_1');
  assert.equal(attempt.subtopicId, 'sub_zlomky');
  assert.equal(attempt.subtopicTitle, 'Zlomky a desetinná čísla');
  assert.equal(attempt.subject, 'Matematika');
  assert.equal(attempt.score, 8);
  assert.equal(attempt.totalQuestions, 10);
  assert.equal(attempt.percentage, 80);
  assert.equal(attempt.createdAt.toISOString(), created.toISOString());
});

test('parseTestAttempt reads top-level score/totalQuestions/percentage when description is missing or non-JSON', () => {
  const subtopics = makeSubtopicMap([
    {
      id: 'sub_pravopis',
      title: 'Shoda podmětu s přísudkem',
      topicId: 'top_cj',
      subjectId: 'Český jazyk'
    }
  ]);

  const attempt = parseTestAttempt(
    'test_toplevel_1',
    {
      studentId: 'stu_2',
      topic: 'sub_pravopis',
      description: 'Dokončené procvičování bez JSONu',
      score: 7,
      totalQuestions: 10,
      percentage: 70,
      createdAt: { seconds: 1760000000 }
    },
    subtopics
  );

  assert.ok(attempt);
  assert.equal(attempt.score, 7);
  assert.equal(attempt.totalQuestions, 10);
  assert.equal(attempt.percentage, 70);
  assert.equal(attempt.subject, 'Čeština');
  assert.equal(attempt.subtopicTitle, 'Shoda podmětu s přísudkem');
});

test('parseTestAttempt computes score and percentage from questions array when summary fields are absent', () => {
  const subtopics = makeSubtopicMap([]);
  const attempt = parseTestAttempt(
    'test_questions_only',
    {
      userId: 'stu_legacy_uid',
      subtopicId: 'sub_rovnice',
      subjectId: 'Matematika',
      title: 'Procvičování (75%) Lineární rovnice',
      questions: [
        { id: 'q1', isCorrect: true },
        { id: 'q2', isCorrect: false },
        { id: 'q3', correct: true },
        { id: 'q4', selfScore: 0.5 }
      ],
      completedAt: '2026-11-01T10:00:00.000Z'
    },
    subtopics
  );

  assert.ok(attempt);
  assert.equal(attempt.studentId, 'stu_legacy_uid');
  assert.equal(attempt.score, 2.5);
  assert.equal(attempt.totalQuestions, 4);
  assert.equal(attempt.percentage, 63);
  assert.equal(attempt.subject, 'Matematika');
  assert.equal(attempt.subtopicTitle, 'Lineární rovnice');
  assert.equal(attempt.createdAt.toISOString(), '2026-11-01T10:00:00.000Z');
});

test('parseTestAttempt falls back to userId/createdBy and completedAt/updatedAt', () => {
  const subtopics = makeSubtopicMap([]);

  const attemptByUserId = parseTestAttempt(
    'test_userid',
    {
      userId: 'legacy_student_42',
      topic: 'sub_1',
      subject: 'čj',
      score: 4,
      totalQuestions: 5,
      completedAt: { seconds: 1761000000 }
    },
    subtopics
  );
  assert.ok(attemptByUserId);
  assert.equal(attemptByUserId.studentId, 'legacy_student_42');
  assert.equal(attemptByUserId.subject, 'Čeština');
  assert.equal(attemptByUserId.percentage, 80);
  assert.equal(attemptByUserId.createdAt.getTime(), 1761000000 * 1000);

  const attemptByCreatedBy = parseTestAttempt(
    'test_createdby',
    {
      createdBy: 'creator_99',
      topic: 'sub_2',
      subject: 'matematika',
      score: 0,
      totalQuestions: 5,
      percentage: 0,
      updatedAt: '2026-11-10T08:15:00.000Z'
    },
    subtopics
  );
  assert.ok(attemptByCreatedBy);
  assert.equal(attemptByCreatedBy.studentId, 'creator_99');
  assert.equal(attemptByCreatedBy.subject, 'Matematika');
  assert.equal(attemptByCreatedBy.score, 0);
  assert.equal(attemptByCreatedBy.totalQuestions, 5);
  assert.equal(attemptByCreatedBy.percentage, 0);
  assert.equal(attemptByCreatedBy.createdAt.toISOString(), '2026-11-10T08:15:00.000Z');
});

test('parseActivePracticeSession counts answered and correct items and skips 0-answer sessions', () => {
  const subtopics = makeSubtopicMap([
    {
      id: 'sub_geom',
      title: 'Obsah trojúhelníku',
      topicId: 'top_geom',
      subjectId: 'Matematika'
    }
  ]);

  const updated = new Date('2026-11-20T12:00:00.000Z');
  const active = parseActivePracticeSession(
    'stu_1_sub_geom',
    {
      studentId: 'stu_1',
      subtopicId: 'sub_geom',
      subjectId: 'math',
      totalCount: 12,
      answeredCount: 3,
      answersMap: {
        '0': { userAnswer: '10', isCorrect: true, isSubmitted: true },
        '1': { userAnswer: '12', isCorrect: false, isSubmitted: true },
        '2': { userAnswer: '15', isCorrect: true, isSubmitted: true, selfScore: 0.5 },
        '3': { userAnswer: '', isCorrect: false, isSubmitted: false, solutionRevealed: true }
      },
      updatedAt: { toDate: () => updated }
    },
    subtopics
  );

  assert.ok(active);
  assert.equal(active.id, 'stu_1_sub_geom');
  assert.equal(active.studentId, 'stu_1');
  assert.equal(active.subtopicId, 'sub_geom');
  assert.equal(active.subtopicTitle, 'Obsah trojúhelníku');
  assert.equal(active.subject, 'Matematika');
  assert.equal(active.answeredCount, 3);
  assert.equal(active.correctCount, 1.5);
  assert.equal(active.totalCount, 12);
  assert.equal(active.updatedAt.toISOString(), updated.toISOString());

  // Fallback to answeredCount when answersMap is missing/empty
  const fallbackOnly = parseActivePracticeSession(
    'stu_2_sub_geom',
    {
      studentId: 'stu_2',
      subtopicId: 'sub_geom',
      subjectId: 'Český jazyk',
      answeredCount: 4,
      questionIds: ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'],
      answersMap: {},
      updatedAt: '2026-11-21T09:00:00.000Z'
    },
    subtopics
  );
  assert.ok(fallbackOnly);
  assert.equal(fallbackOnly.answeredCount, 4);
  assert.equal(fallbackOnly.correctCount, 0);
  assert.equal(fallbackOnly.totalCount, 6);
  assert.equal(fallbackOnly.subject, 'Čeština');

  // Empty 0-answer session must be skipped (returns null)
  const emptySession = parseActivePracticeSession(
    'stu_3_sub_geom',
    {
      studentId: 'stu_3',
      subtopicId: 'sub_geom',
      answeredCount: 0,
      totalCount: 10,
      answersMap: {},
      updatedAt: updated
    },
    subtopics
  );
  assert.equal(emptySession, null);

  // Unsubmitted-only answersMap with answeredCount 0 must also be skipped
  const unsubmittedOnly = parseActivePracticeSession(
    'stu_4_sub_geom',
    {
      studentId: 'stu_4',
      subtopicId: 'sub_geom',
      answeredCount: 0,
      totalCount: 10,
      answersMap: {
        '0': { userAnswer: '', isCorrect: false, isSubmitted: false, solutionRevealed: true }
      },
      updatedAt: updated
    },
    subtopics
  );
  assert.equal(unsubmittedOnly, null);
});

test('buildStudentProgressMetrics marks student with only active sessions as active with lastActivityAt', () => {
  const sessionDate = new Date('2026-11-25T15:00:00.000Z');
  const metrics = buildStudentProgressMetrics([], [
    {
      id: 'stu_5_sub_1',
      studentId: 'stu_5',
      subtopicId: 'sub_1',
      subtopicTitle: 'Zlomky',
      subject: 'Matematika',
      answeredCount: 5,
      correctCount: 4,
      totalCount: 10,
      updatedAt: sessionDate
    }
  ]);

  assert.equal(metrics.totalAttempts, 0);
  assert.equal(metrics.inProgressQuestionsCount, 5);
  assert.equal(metrics.isActive, true);
  assert.equal(metrics.lastPracticeAt, null);
  assert.equal(metrics.lastActivityAt?.toISOString(), sessionDate.toISOString());
});
