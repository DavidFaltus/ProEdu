import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isGuestDemoSubtopic } from '../src/services/practiceService.ts';

const ROOT = process.cwd();

function readUtf8(relPath: string): string {
  return fs.readFileSync(path.resolve(ROOT, relPath), 'utf8').replace(/\r\n/g, '\n');
}

test('isGuestDemoSubtopic allows demo subtopics across both Matematika and Čeština and blocks others', () => {
  const catalog = {
    firstDemoSubtopicId: 'math-demo-1',
    demoSubtopicIds: ['math-demo-1', 'czech-demo-1'],
  };

  assert.equal(isGuestDemoSubtopic('math-demo-1', catalog), true);
  assert.equal(isGuestDemoSubtopic('czech-demo-1', catalog), true);
  assert.equal(isGuestDemoSubtopic('czech-locked-2', catalog), false);
  assert.equal(isGuestDemoSubtopic('math-locked-2', catalog), false);
  assert.equal(isGuestDemoSubtopic('', catalog), false);
  assert.equal(isGuestDemoSubtopic(null, catalog), false);
  assert.equal(isGuestDemoSubtopic('math-demo-1', null), false);

  // Backward compatibility when only firstDemoSubtopicId is present
  assert.equal(isGuestDemoSubtopic('math-demo-1', { firstDemoSubtopicId: 'math-demo-1' }), true);
  assert.equal(isGuestDemoSubtopic('czech-demo-1', { firstDemoSubtopicId: 'math-demo-1' }), false);
});

test('PracticeSession, Practice, and StudentDashboard use demoSubtopicIds (not only firstDemoSubtopicId)', () => {
  const practiceSessionSrc = readUtf8('src/pages/PracticeSession.tsx');
  const practiceSrc = readUtf8('src/pages/Practice.tsx');
  const dashboardSrc = readUtf8('src/pages/StudentDashboard.tsx');

  assert.ok(
    practiceSessionSrc.includes('!isGuestDemoSubtopic(subtopicId, catalog)'),
    'PracticeSession must authorize guests using isGuestDemoSubtopic(subtopicId, catalog)'
  );
  assert.ok(
    !practiceSessionSrc.includes('subtopicId !== catalog.firstDemoSubtopicId'),
    'PracticeSession must not restrict guests to firstDemoSubtopicId only'
  );

  assert.ok(
    practiceSrc.includes('isGuestDemoSubtopic(') && practiceSrc.includes('demoSubtopicIds'),
    'Practice page must use backend demoSubtopicIds via isGuestDemoSubtopic'
  );

  assert.ok(
    dashboardSrc.includes('isGuestDemoSubtopic(') && dashboardSrc.includes('demoSubtopicIds'),
    'StudentDashboard must unlock guest demo subtopics from demoSubtopicIds'
  );
});

test('Backend practice endpoints compute and enforce demoSubtopicIds for both Matematika and Čeština', () => {
  const serverSrc = readUtf8('server/index.js');

  assert.ok(
    serverSrc.includes("for (const targetSubj of ['Matematika', 'Čeština'])"),
    'Backend catalog must compute demo subtopics for both Matematika and Čeština'
  );
  assert.ok(
    serverSrc.includes('demoSubtopicIds: Array.from(catalog.demoSubtopicIds)'),
    'GET /api/practice/catalog must return demoSubtopicIds'
  );

  const demoCheckMatches = serverSrc.match(/catalog\.demoSubtopicIds\.has\(subtopicId\)/g) || [];
  assert.ok(
    demoCheckMatches.length >= 3,
    `Expected demoSubtopicIds.has(subtopicId) in questions, check-answer, and reveal-solution (found ${demoCheckMatches.length})`
  );
});
