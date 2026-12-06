import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_INQUIRY_COMMENT_LENGTH,
  MAX_INQUIRY_MESSAGES,
  validateInquiryPayload,
  getInquiryThread,
  getInquiryLastActivityTime,
  buildEditLastTeacherReplyUpdate,
  type QuestionInquiry,
} from '../src/services/inquiryService';

test('validateInquiryPayload validates correct payload', () => {
  const input = {
    studentId: 'student_123',
    studentName: 'Jan Novák',
    questionId: 'q1',
    questionText: 'Kolik je 2 + 2?',
    topic: 'Počítání a čísla',
    comment: 'Nerozumím postupu',
  };

  const validated = validateInquiryPayload(input);
  assert.equal(validated.studentId, 'student_123');
  assert.equal(validated.studentName, 'Jan Novák');
  assert.equal(validated.comment, 'Nerozumím postupu');
  assert.equal(validated.status, 'pending');
});

test('validateInquiryPayload trims fields and applies safe defaults for optional/empty values', () => {
  const input = {
    studentId: 'student_123',
    studentName: '',
    questionId: '',
    questionText: undefined,
    topic: '',
    comment: '   Prosím o radu   ',
  };

  const validated = validateInquiryPayload(input);
  assert.equal(validated.studentName, 'Student');
  assert.equal(validated.questionId, 'general');
  assert.equal(validated.questionText, 'Bez textu zadání');
  assert.equal(validated.topic, 'Procvičování');
  assert.equal(validated.comment, 'Prosím o radu');
});

test('validateInquiryPayload throws when comment or studentId is missing', () => {
  assert.throws(() => {
    validateInquiryPayload({ studentId: '', comment: 'hello' } as any);
  }, /studentId/);

  assert.throws(() => {
    validateInquiryPayload({ studentId: 's1', comment: '   ' } as any);
  }, /Chybí text dotazu/);
});

test('inquiry constants and optional metadata (subtopicId, topicId, subjectId) trimming/capping', () => {
  assert.equal(MAX_INQUIRY_COMMENT_LENGTH, 2000);
  assert.equal(MAX_INQUIRY_MESSAGES, 50);

  const withMeta = validateInquiryPayload({
    studentId: 's1',
    comment: 'Dotaz k rovnici $2x = 6$',
    subtopicId: `  ${'s'.repeat(160)}  `,
    topicId: '  topic_alg  ',
    subjectId: '  Matematika  ',
  });
  assert.equal(withMeta.subtopicId?.length, 128);
  assert.equal(withMeta.topicId, 'topic_alg');
  assert.equal(withMeta.subjectId, 'Matematika');

  const withoutMeta = validateInquiryPayload({
    studentId: 's1',
    comment: 'Dotaz bez metadat',
    subtopicId: '   ',
    topicId: '',
    subjectId: undefined,
  });
  assert.equal('subtopicId' in withoutMeta, false);
  assert.equal('topicId' in withoutMeta, false);
  assert.equal('subjectId' in withoutMeta, false);
});

test('getInquiryThread normalizes legacy, legacy+followup, and v2 multi-turn threads', () => {
  const t1 = { seconds: 1000, nanoseconds: 0 } as any;
  const t2 = { seconds: 2000, nanoseconds: 0 } as any;
  const t3 = { seconds: 3000, nanoseconds: 0 } as any;
  const t4 = { seconds: 4000, nanoseconds: 0 } as any;

  // 1. Legacy pending inquiry (no reply, no messages)
  const legacyPending: QuestionInquiry = {
    id: 'inq_1',
    studentId: 's1',
    studentName: 'Petr',
    questionId: 'q1',
    questionText: '2 + 2?',
    topic: 'Aritmetika',
    comment: 'Jak se to počítá?',
    status: 'pending',
    isReadByStudent: false,
    createdAt: t1,
  };
  const pendingThread = getInquiryThread(legacyPending);
  assert.equal(pendingThread.length, 1);
  assert.equal(pendingThread[0].id, 'initial');
  assert.equal(pendingThread[0].senderRole, 'student');
  assert.equal(pendingThread[0].text, 'Jak se to počítá?');

  // 2. Legacy answered inquiry with student follow-up appended before teacher migration
  const legacyWithFollowUp: QuestionInquiry = {
    ...legacyPending,
    status: 'pending',
    reply: 'Sečti dvě dvojky.',
    repliedAt: t2,
    repliedBy: 'teacher_1',
    repliedByName: 'Mgr. Novák',
    messages: [
      {
        id: 'm_follow_1',
        senderId: 's1',
        senderRole: 'student',
        senderName: 'Petr',
        text: 'Díky, a co $\\frac{1}{2} + \\frac{1}{2}$?',
        createdAt: t3,
      },
    ],
  };
  const legacyThread = getInquiryThread(legacyWithFollowUp);
  assert.equal(legacyThread.length, 3);
  assert.equal(legacyThread[0].id, 'initial');
  assert.equal(legacyThread[1].id, 'legacy-reply');
  assert.equal(legacyThread[1].senderId, 'teacher_1');
  assert.equal(legacyThread[1].senderRole, 'teacher');
  assert.equal(legacyThread[1].senderName, 'Mgr. Novák');
  assert.equal(legacyThread[1].text, 'Sečti dvě dvojky.');
  assert.equal(legacyThread[1].createdAt, t2);
  assert.equal(legacyThread[2].id, 'm_follow_1');
  assert.equal(legacyThread[2].senderRole, 'student');

  // 3. v2 multi-turn inquiry (must NOT duplicate inquiry.reply as legacy-reply)
  const v2Inquiry: QuestionInquiry = {
    ...legacyPending,
    schemaVersion: 2,
    status: 'answered',
    reply: 'To je přesně $1$.',
    repliedAt: t4,
    repliedBy: 'teacher_1',
    repliedByName: 'Mgr. Novák',
    messages: [
      {
        id: 'm1',
        senderId: 'teacher_1',
        senderRole: 'teacher',
        senderName: 'Mgr. Novák',
        text: 'Sečti dvě dvojky.',
        createdAt: t2,
      },
      {
        id: 'm2',
        senderId: 's1',
        senderRole: 'student',
        senderName: 'Petr',
        text: 'A kolik je polovina plus polovina?',
        createdAt: t3,
      },
      {
        id: 'm3',
        senderId: 'teacher_1',
        senderRole: 'teacher',
        senderName: 'Mgr. Novák',
        text: 'To je přesně $1$.',
        createdAt: t4,
      },
    ],
  };
  const v2Thread = getInquiryThread(v2Inquiry);
  assert.equal(v2Thread.length, 4);
  assert.deepEqual(
    v2Thread.map((m) => m.id),
    ['initial', 'm1', 'm2', 'm3']
  );
});

test('getInquiryLastActivityTime prioritizes lastMessageAt > repliedAt > createdAt and handles all date shapes', () => {
  const base: QuestionInquiry = {
    id: 'inq_time',
    studentId: 's1',
    studentName: 'Anna',
    questionId: 'q1',
    questionText: 'x?',
    topic: 'Algebra',
    comment: 'Pomoc',
    status: 'pending',
    isReadByStudent: true,
    createdAt: { toMillis: () => 100000 },
  };

  assert.equal(getInquiryLastActivityTime(base), 100000);

  const withRepliedDate: QuestionInquiry = {
    ...base,
    repliedAt: new Date(200000),
  };
  assert.equal(getInquiryLastActivityTime(withRepliedDate), 200000);

  const withLastMessageSeconds: QuestionInquiry = {
    ...withRepliedDate,
    lastMessageAt: { seconds: 300, nanoseconds: 500_000_000 } as any,
  };
  assert.equal(getInquiryLastActivityTime(withLastMessageSeconds), 300500);

  const withIsoString: QuestionInquiry = {
    ...base,
    createdAt: '2026-11-25T12:00:00.000Z',
  };
  assert.equal(getInquiryLastActivityTime(withIsoString), Date.parse('2026-11-25T12:00:00.000Z'));

  const withInvalid: QuestionInquiry = {
    ...base,
    createdAt: 'not-a-date',
  };
  assert.equal(getInquiryLastActivityTime(withInvalid), 0);
});

test('buildEditLastTeacherReplyUpdate guards legacy docs at MAX_INQUIRY_MESSAGES (50) without overflowing', () => {
  const now = { seconds: 5000, nanoseconds: 0 } as any;
  const fiftyStudentMsgs = Array.from({ length: MAX_INQUIRY_MESSAGES }, (_, i) => ({
    id: `s_${i}`,
    senderId: 'student_1',
    senderRole: 'student' as const,
    senderName: 'Student',
    text: `Dotaz ${i + 1}`,
    createdAt: now,
  }));

  // Legacy doc with 50 student messages + legacy reply: edits legacy reply in place without exceeding 50 messages
  const legacyAtCapUpdate = buildEditLastTeacherReplyUpdate(
    {
      reply: 'Původní odpověď',
      repliedBy: 'teacher_1',
      repliedByName: 'Mgr. Novák',
      repliedAt: now,
      messages: fiftyStudentMsgs,
    },
    'Upravená původní odpověď',
    'teacher_1',
    'Mgr. Novák',
    now
  );
  assert.equal(legacyAtCapUpdate.reply, 'Upravená původní odpověď');
  assert.equal(legacyAtCapUpdate.messages, undefined);
  assert.equal(legacyAtCapUpdate.schemaVersion, undefined);

  // Legacy doc with < 50 messages migrates cleanly to schemaVersion: 2
  const legacyUnderCapUpdate = buildEditLastTeacherReplyUpdate(
    {
      reply: 'Původní odpověď',
      repliedBy: 'teacher_1',
      repliedByName: 'Mgr. Novák',
      repliedAt: now,
      messages: [fiftyStudentMsgs[0]],
    },
    'Upravená odpověď',
    'teacher_1',
    'Mgr. Novák',
    now
  );
  assert.equal(legacyUnderCapUpdate.schemaVersion, 2);
  assert.equal(legacyUnderCapUpdate.messages?.length, 2);
  assert.equal(legacyUnderCapUpdate.messages?.[0].id, 'legacy-reply');
  assert.equal(legacyUnderCapUpdate.messages?.[0].text, 'Upravená odpověď');
  assert.equal(legacyUnderCapUpdate.reply, 'Upravená odpověď');

  // v2 doc at 50 messages edits last teacher message in place while keeping length === 50
  const v2AtCapMessages = [
    ...fiftyStudentMsgs.slice(0, 49),
    {
      id: 't_last',
      senderId: 'teacher_1',
      senderRole: 'teacher' as const,
      senderName: 'Mgr. Novák',
      text: 'Stará poslední odpověď',
      createdAt: now,
    },
  ];
  const v2AtCapUpdate = buildEditLastTeacherReplyUpdate(
    {
      schemaVersion: 2,
      reply: 'Stará poslední odpověď',
      messages: v2AtCapMessages,
    },
    'Nová poslední odpověď',
    'teacher_1',
    'Mgr. Novák',
    now
  );
  assert.equal(v2AtCapUpdate.schemaVersion, 2);
  assert.equal(v2AtCapUpdate.messages?.length, 50);
  assert.equal(v2AtCapUpdate.messages?.[49].text, 'Nová poslední odpověď');
  assert.equal(v2AtCapUpdate.reply, 'Nová poslední odpověď');

  // Throws when there is no teacher reply at all
  assert.throws(() => {
    buildEditLastTeacherReplyUpdate({ schemaVersion: 2, messages: [fiftyStudentMsgs[0]] }, 'Text', 't1', 'Učitel', now);
  }, /žádná odpověď učitele/);
});
