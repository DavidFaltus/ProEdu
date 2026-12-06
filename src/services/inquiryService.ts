import {
  collection,
  addDoc,
  doc,
  updateDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  runTransaction,
  Timestamp,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

export const MAX_INQUIRY_COMMENT_LENGTH = 2000;
export const MAX_INQUIRY_MESSAGES = 50;

export interface InquiryMessage {
  id: string;
  senderId: string;
  senderRole: 'student' | 'teacher';
  senderName: string;
  text: string;
  createdAt: Timestamp;
}

export interface InquiryInput {
  studentId: string;
  studentName?: string;
  questionId?: string;
  questionText?: string;
  topic?: string;
  subtopicId?: string;
  topicId?: string;
  subjectId?: string;
  comment: string;
  senderRole?: 'student' | 'teacher';
  messages?: InquiryMessage[];
  schemaVersion?: number;
  isReadByTeacher?: boolean;
  lastMessageAt?: Timestamp;
  lastMessageBy?: string;
  lastMessageSenderRole?: 'student' | 'teacher';
}

export interface ValidatedInquiry {
  studentId: string;
  studentName: string;
  questionId: string;
  questionText: string;
  topic: string;
  subtopicId?: string;
  topicId?: string;
  subjectId?: string;
  comment: string;
  status: 'pending' | 'answered';
  isReadByStudent: boolean;
  senderRole?: 'student' | 'teacher';
  messages?: InquiryMessage[];
  schemaVersion?: number;
  isReadByTeacher?: boolean;
  lastMessageAt?: Timestamp;
  lastMessageBy?: string;
  lastMessageSenderRole?: 'student' | 'teacher';
}

export interface QuestionInquiry extends ValidatedInquiry {
  id: string;
  createdAt: any;
  updatedAt?: any;
  reply?: string;
  repliedAt?: any;
  repliedBy?: string;
  repliedByName?: string;
}

function createMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function toMillisSafe(value: any): number {
  if (!value) return 0;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (typeof value.toMillis === 'function') {
    const ms = value.toMillis();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value.toDate === 'function') {
    const d = value.toDate();
    return d instanceof Date && !Number.isNaN(d.getTime()) ? d.getTime() : 0;
  }
  if (typeof value.seconds === 'number') {
    const nanos = typeof value.nanoseconds === 'number' ? value.nanoseconds : 0;
    return value.seconds * 1000 + Math.floor(nanos / 1_000_000);
  }
  if (typeof value._seconds === 'number') {
    const nanos = typeof value._nanoseconds === 'number' ? value._nanoseconds : 0;
    return value._seconds * 1000 + Math.floor(nanos / 1_000_000);
  }
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? 0 : ms;
  }
  return 0;
}

export function getInquiryLastActivityTime(inquiry: QuestionInquiry): number {
  return (
    toMillisSafe(inquiry.lastMessageAt) ||
    toMillisSafe(inquiry.repliedAt) ||
    toMillisSafe(inquiry.createdAt)
  );
}

export function getInquiryThread(inquiry: QuestionInquiry): InquiryMessage[] {
  const thread: InquiryMessage[] = [
    {
      id: 'initial',
      senderId: inquiry.studentId,
      senderRole: inquiry.senderRole || 'student',
      senderName: inquiry.studentName || 'Student',
      text: inquiry.comment,
      createdAt: inquiry.createdAt,
    },
  ];

  if (inquiry.schemaVersion !== 2 && inquiry.reply && inquiry.reply.trim()) {
    thread.push({
      id: 'legacy-reply',
      senderId: inquiry.repliedBy || 'teacher',
      senderRole: 'teacher',
      senderName: inquiry.repliedByName || 'Učitel',
      text: inquiry.reply,
      createdAt: inquiry.repliedAt || inquiry.updatedAt || inquiry.createdAt,
    });
  }

  if (Array.isArray(inquiry.messages) && inquiry.messages.length > 0) {
    thread.push(...inquiry.messages);
  }

  return thread;
}

export function validateInquiryPayload(input: InquiryInput): ValidatedInquiry {
  const studentId = String(input.studentId || '').trim();
  if (!studentId) {
    throw new Error('Chybí studentId.');
  }

  const comment = String(input.comment || '').trim();
  if (!comment) {
    throw new Error('Chybí text dotazu.');
  }

  const studentName =
    String(input.studentName || '').trim() || (input.senderRole === 'teacher' ? 'Učitel' : 'Student');
  const questionId = String(input.questionId || '').trim() || 'general';
  const rawQuestionText = String(input.questionText || '').trim();
  const questionText = rawQuestionText ? rawQuestionText.slice(0, 5000) : 'Bez textu zadání';
  const topic = String(input.topic || '').trim() || 'Procvičování';
  const senderRole = input.senderRole === 'teacher' ? 'teacher' : 'student';

  const subtopicId = String(input.subtopicId || '').trim().slice(0, 128);
  const topicId = String(input.topicId || '').trim().slice(0, 128);
  const subjectId = String(input.subjectId || '').trim().slice(0, 128);

  const validated: ValidatedInquiry = {
    studentId: studentId.slice(0, 128),
    studentName: studentName.slice(0, 128),
    questionId: questionId.slice(0, 128),
    questionText,
    topic: topic.slice(0, 128),
    comment: comment.slice(0, MAX_INQUIRY_COMMENT_LENGTH),
    status: 'pending',
    isReadByStudent: true,
    senderRole,
  };

  if (subtopicId) validated.subtopicId = subtopicId;
  if (topicId) validated.topicId = topicId;
  if (subjectId) validated.subjectId = subjectId;

  return validated;
}

export async function submitInquiry(input: InquiryInput): Promise<{ id: string }> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) {
    throw new Error('Pro odeslání dotazu se musíte přihlásit.');
  }
  const validated = validateInquiryPayload(input);
  if (validated.senderRole !== 'teacher' && validated.studentId !== currentUid) {
    throw new Error('Neoprávněné studentId v dotazu.');
  }

  const now = Timestamp.now();
  const docRef = await addDoc(collection(db, 'questionInquiries'), {
    ...validated,
    status: 'pending',
    isReadByStudent: true,
    schemaVersion: 2,
    messages: [],
    isReadByTeacher: false,
    lastMessageAt: now,
    lastMessageBy: validated.studentId,
    lastMessageSenderRole: 'student',
    createdAt: now,
  });

  return { id: docRef.id };
}

export async function getStudentInquiries(studentId: string, maxLimit: number = 50): Promise<QuestionInquiry[]> {
  try {
    const safeLimit = Math.min(200, Math.max(10, maxLimit));
    const q = query(collection(db, 'questionInquiries'), where('studentId', '==', studentId), limit(safeLimit));
    const snap = await getDocs(q);
    const items: QuestionInquiry[] = [];
    snap.forEach((docSnap) => {
      items.push({ id: docSnap.id, ...(docSnap.data() as any) });
    });
    // Sort in memory by latest activity descending (supports both v2 and legacy docs)
    items.sort((a, b) => getInquiryLastActivityTime(b) - getInquiryLastActivityTime(a));
    return items;
  } catch (err) {
    console.error('Failed to get student inquiries:', err);
    return [];
  }
}

export async function markInquiryAsRead(inquiryId: string): Promise<void> {
  const ref = doc(db, 'questionInquiries', inquiryId);
  await updateDoc(ref, {
    isReadByStudent: true,
  });
}

export async function getAllInquiries(fallbackStudentId?: string, maxLimit: number = 100): Promise<QuestionInquiry[]> {
  try {
    const safeLimit = Math.min(300, Math.max(20, maxLimit));
    // Keep Firestore orderBy('createdAt', 'desc') so legacy docs without lastMessageAt are never dropped
    const snap = await getDocs(
      query(collection(db, 'questionInquiries'), orderBy('createdAt', 'desc'), limit(safeLimit))
    ).catch(() => getDocs(query(collection(db, 'questionInquiries'), limit(safeLimit))));
    const items: QuestionInquiry[] = [];
    snap.forEach((docSnap) => {
      items.push({ id: docSnap.id, ...(docSnap.data() as any) });
    });
    items.sort((a, b) => getInquiryLastActivityTime(b) - getInquiryLastActivityTime(a));
    return items;
  } catch (err) {
    console.warn('getAllInquiries warning (attempting fallback to user inquiries):', err);
    if (fallbackStudentId) {
      return getStudentInquiries(fallbackStudentId);
    }
    return [];
  }
}

export async function appendStudentReply(
  inquiryId: string,
  text: string,
  studentUid: string,
  studentName: string
): Promise<InquiryMessage> {
  const trimmed = String(text || '').trim();
  if (!trimmed) {
    throw new Error('Zpráva nesmí být prázdná.');
  }
  if (trimmed.length > MAX_INQUIRY_COMMENT_LENGTH) {
    throw new Error(`Zpráva může mít maximálně ${MAX_INQUIRY_COMMENT_LENGTH} znaků.`);
  }

  const cleanUid = String(studentUid || '').trim().slice(0, 128);
  if (!cleanUid) {
    throw new Error('Chybí studentId.');
  }
  const cleanName = (String(studentName || '').trim() || 'Student').slice(0, 128);

  const ref = doc(db, 'questionInquiries', inquiryId);
  return runTransaction(db, async (transaction) => {
    const snap = await transaction.get(ref);
    if (!snap.exists()) {
      throw new Error('Dotaz nebyl nalezen.');
    }
    const data = snap.data() || {};
    const existingMessages: InquiryMessage[] = Array.isArray(data.messages) ? [...data.messages] : [];
    if (existingMessages.length >= MAX_INQUIRY_MESSAGES) {
      throw new Error(`Tento dotaz dosáhl maximálního počtu ${MAX_INQUIRY_MESSAGES} zpráv.`);
    }

    const now = Timestamp.now();
    const newMessage: InquiryMessage = {
      id: createMessageId(),
      senderId: cleanUid,
      senderRole: 'student',
      senderName: cleanName,
      text: trimmed,
      createdAt: now,
    };

    transaction.update(ref, {
      messages: [...existingMessages, newMessage],
      status: 'pending',
      isReadByStudent: true,
      isReadByTeacher: false,
      lastMessageAt: now,
      lastMessageBy: cleanUid,
      lastMessageSenderRole: 'student',
      updatedAt: now,
    });

    return newMessage;
  });
}

export async function replyToInquiry(
  inquiryId: string,
  replyText: string,
  teacherUid: string,
  teacherName: string
): Promise<InquiryMessage> {
  const trimmed = String(replyText || '').trim();
  if (!trimmed) {
    throw new Error('Odpověď nesmí být prázdná.');
  }
  if (trimmed.length > MAX_INQUIRY_COMMENT_LENGTH) {
    throw new Error(`Odpověď může mít maximálně ${MAX_INQUIRY_COMMENT_LENGTH} znaků.`);
  }

  const cleanTeacherId = String(teacherUid || '').trim().slice(0, 128);
  const cleanTeacherName = (String(teacherName || '').trim() || 'Učitel').slice(0, 128);

  const ref = doc(db, 'questionInquiries', inquiryId);
  return runTransaction(db, async (transaction) => {
    const snap = await transaction.get(ref);
    if (!snap.exists()) {
      throw new Error('Dotaz nebyl nalezen.');
    }
    const data = snap.data() || {};
    const existingMessages: InquiryMessage[] = Array.isArray(data.messages) ? [...data.messages] : [];
    const now = Timestamp.now();

    if (data.schemaVersion !== 2 && typeof data.reply === 'string' && data.reply.trim()) {
      const legacyMessage: InquiryMessage = {
        id: 'legacy-reply',
        senderId: String(data.repliedBy || cleanTeacherId || 'teacher').slice(0, 128),
        senderRole: 'teacher',
        senderName: String(data.repliedByName || 'Učitel').slice(0, 128),
        text: data.reply.trim().slice(0, MAX_INQUIRY_COMMENT_LENGTH),
        createdAt: data.repliedAt || data.updatedAt || data.createdAt || now,
      };
      existingMessages.unshift(legacyMessage);
    }

    if (existingMessages.length >= MAX_INQUIRY_MESSAGES) {
      throw new Error(`Tento dotaz dosáhl maximálního počtu ${MAX_INQUIRY_MESSAGES} zpráv.`);
    }

    const newMessage: InquiryMessage = {
      id: createMessageId(),
      senderId: cleanTeacherId || 'teacher',
      senderRole: 'teacher',
      senderName: cleanTeacherName,
      text: trimmed,
      createdAt: now,
    };

    transaction.update(ref, {
      messages: [...existingMessages, newMessage],
      schemaVersion: 2,
      reply: trimmed,
      repliedAt: now,
      repliedBy: cleanTeacherId,
      repliedByName: cleanTeacherName,
      status: 'answered',
      isReadByStudent: false,
      isReadByTeacher: true,
      lastMessageAt: now,
      lastMessageBy: cleanTeacherId || 'teacher',
      lastMessageSenderRole: 'teacher',
      updatedAt: now,
    });

    return newMessage;
  });
}

export interface EditTeacherReplyPayload {
  messages?: InquiryMessage[];
  schemaVersion?: number;
  reply: string;
  repliedBy: string;
  repliedByName: string;
  updatedAt: Timestamp;
}

export function buildEditLastTeacherReplyUpdate(
  data: Record<string, any>,
  trimmed: string,
  cleanTeacherId: string,
  cleanTeacherName: string,
  now: Timestamp
): EditTeacherReplyPayload {
  const existingMessages: InquiryMessage[] = Array.isArray(data.messages) ? [...data.messages] : [];
  const hasLegacyReply =
    data.schemaVersion !== 2 && typeof data.reply === 'string' && Boolean(data.reply.trim());

  // Legacy doc already at MAX_INQUIRY_MESSAGES (50): avoid unshifting to 51 (which violates Firestore rules)
  if (hasLegacyReply && existingMessages.length >= MAX_INQUIRY_MESSAGES) {
    let lastTeacherIdx = -1;
    for (let i = existingMessages.length - 1; i >= 0; i--) {
      if (existingMessages[i]?.senderRole === 'teacher') {
        lastTeacherIdx = i;
        break;
      }
    }

    if (lastTeacherIdx === -1) {
      // Update legacy reply fields in place without exceeding MAX_INQUIRY_MESSAGES
      return {
        reply: trimmed,
        repliedBy: cleanTeacherId,
        repliedByName: cleanTeacherName,
        updatedAt: now,
      };
    }

    const existing = existingMessages[lastTeacherIdx];
    existingMessages[lastTeacherIdx] = {
      id: existing.id || createMessageId(),
      senderId: existing.senderId || cleanTeacherId || 'teacher',
      senderRole: 'teacher',
      senderName: cleanTeacherName || existing.senderName || 'Učitel',
      text: trimmed,
      createdAt: existing.createdAt || now,
    };

    return {
      messages: existingMessages,
      reply: trimmed,
      repliedBy: cleanTeacherId,
      repliedByName: cleanTeacherName,
      updatedAt: now,
    };
  }

  const messages: InquiryMessage[] = [...existingMessages];
  if (hasLegacyReply) {
    messages.unshift({
      id: 'legacy-reply',
      senderId: String(data.repliedBy || cleanTeacherId || 'teacher').slice(0, 128),
      senderRole: 'teacher',
      senderName: String(data.repliedByName || cleanTeacherName || 'Učitel').slice(0, 128),
      text: data.reply.trim().slice(0, MAX_INQUIRY_COMMENT_LENGTH),
      createdAt: data.repliedAt || data.updatedAt || data.createdAt || now,
    });
  }

  let lastTeacherIdx = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.senderRole === 'teacher') {
      lastTeacherIdx = i;
      break;
    }
  }

  if (lastTeacherIdx === -1) {
    throw new Error('V dotazu zatím není žádná odpověď učitele k úpravě.');
  }

  const existing = messages[lastTeacherIdx];
  messages[lastTeacherIdx] = {
    id: existing.id || createMessageId(),
    senderId: existing.senderId || cleanTeacherId || 'teacher',
    senderRole: 'teacher',
    senderName: cleanTeacherName || existing.senderName || 'Učitel',
    text: trimmed,
    createdAt: existing.createdAt || now,
  };

  return {
    messages,
    schemaVersion: 2,
    reply: trimmed,
    repliedBy: cleanTeacherId,
    repliedByName: cleanTeacherName,
    updatedAt: now,
  };
}

export async function editLastTeacherReply(
  inquiryId: string,
  newText: string,
  teacherUid: string,
  teacherName: string
): Promise<void> {
  const trimmed = String(newText || '').trim();
  if (!trimmed) {
    throw new Error('Odpověď nesmí být prázdná.');
  }
  if (trimmed.length > MAX_INQUIRY_COMMENT_LENGTH) {
    throw new Error(`Odpověď může mít maximálně ${MAX_INQUIRY_COMMENT_LENGTH} znaků.`);
  }

  const cleanTeacherId = String(teacherUid || '').trim().slice(0, 128);
  const cleanTeacherName = (String(teacherName || '').trim() || 'Učitel').slice(0, 128);

  const ref = doc(db, 'questionInquiries', inquiryId);
  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(ref);
    if (!snap.exists()) {
      throw new Error('Dotaz nebyl nalezen.');
    }
    const data = snap.data() || {};
    const now = Timestamp.now();
    const updatePayload = buildEditLastTeacherReplyUpdate(
      data,
      trimmed,
      cleanTeacherId,
      cleanTeacherName,
      now
    );

    transaction.update(ref, updatePayload as Record<string, any>);
  });
}
