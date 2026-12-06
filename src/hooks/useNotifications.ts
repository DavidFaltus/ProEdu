import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { collection, query, where, onSnapshot, Timestamp, limit } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { safeToDate } from '../lib/utils';
import { subscribeToStudentLiveLessons, subscribeToTeacherLiveLessons, subscribeToStudentTodos } from '../services/liveLessonService';
import { markInquiryAsRead } from '../services/inquiryService';
import { fetchPracticeCatalog, fetchMaterialsCatalog } from '../services/practiceService';
import { LiveLesson } from '../types';

export type NotificationType = 
  | 'practice'
  | 'todo' 
  | 'test' 
  | 'test_review' 
  | 'inquiry_answer' 
  | 'inquiry_new' 
  | 'sheet' 
  | 'lesson' 
  | 'test_submitted';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  description: string;
  timestamp: Date;
  isNew: boolean;
  link?: string;
  meetUrl?: string;
  tagText: string;
}

const getLastViewedStorageKey = (userId?: string): string | null =>
  userId ? `proedu_last_viewed_activity_${userId}` : null;

const getSafeExternalUrl = (url?: string | null): string | undefined => {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
};

const formatNotificationPreviewText = (rawText?: string | null, maxLen: number = 90): string => {
  const collapsed = String(rawText || '')
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, inner) => `$${String(inner).trim()}$`)
    .replace(/\s+/g, ' ')
    .trim();
  if (!collapsed) return '';
  if (collapsed.length <= maxLen) return collapsed;

  // Avoid slicing through an inline $...$ LaTeX expression
  const mathRegex = /\$[^$]+?\$/g;
  let match: RegExpExecArray | null;
  let cutIndex = maxLen;
  while ((match = mathRegex.exec(collapsed)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (start < cutIndex && end > cutIndex) {
      cutIndex = end <= maxLen + 35 ? end : start > 0 ? start : maxLen;
      break;
    }
  }

  const trimmed = collapsed.slice(0, cutIndex).trimEnd();
  return trimmed.length < collapsed.length ? `${trimmed}...` : trimmed;
};

export function useNotifications() {
  const {
    user,
    profile,
    isTeacher,
    isCourseUser,
    isPremium,
    enrolledCourseIds,
    updateProfileData,
  } = useAuth();
  const [todosList, setTodosList] = useState<any[]>([]);
  const [testsList, setTestsList] = useState<any[]>([]);
  const [sheetsList, setSheetsList] = useState<any[]>([]);
  const [practiceList, setPracticeList] = useState<any[]>([]);
  const [inquiriesList, setInquiriesList] = useState<any[]>([]);
  const [lessonsList, setLessonsList] = useState<LiveLesson[]>([]);
  const [loading, setLoading] = useState(true);

  const isFree = !isTeacher && !isPremium;
  const uid = profile?.uid;

  // Optimistic last viewed date scoped strictly to current uid
  const [optimisticLastViewed, setOptimisticLastViewed] = useState<Date | null>(null);

  useEffect(() => {
    const key = getLastViewedStorageKey(uid);
    if (!key) {
      setOptimisticLastViewed(null);
      return;
    }
    try {
      const stored = localStorage.getItem(key);
      if (stored) {
        const parsed = new Date(stored);
        setOptimisticLastViewed(!Number.isNaN(parsed.getTime()) ? parsed : null);
      } else {
        setOptimisticLastViewed(null);
      }
    } catch {
      setOptimisticLastViewed(null);
    }
  }, [uid]);

  // Registration timestamp of user - baseline before which no notification should be displayed
  const userCreatedAt = useMemo(() => {
    return profile?.createdAt ? safeToDate(profile.createdAt) || new Date() : new Date();
  }, [profile?.createdAt]);

  // Store lastViewed timestamp to compare against (takes the latest of profile or optimistic, defaults to registration date)
  const lastViewed = useMemo(() => {
    const profileDate = profile?.lastViewedActivityAt 
      ? safeToDate(profile.lastViewedActivityAt) || userCreatedAt 
      : userCreatedAt;
    if (optimisticLastViewed && optimisticLastViewed.getTime() > profileDate.getTime()) {
      return optimisticLastViewed;
    }
    return profileDate;
  }, [profile?.lastViewedActivityAt, optimisticLastViewed, userCreatedAt]);

  // Realtime listeners based on role
  useEffect(() => {
    if (!uid) {
      setTodosList([]);
      setTestsList([]);
      setSheetsList([]);
      setPracticeList([]);
      setInquiriesList([]);
      setLessonsList([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubs: (() => void)[] = [];

    // Helper: fetch only recent items, not older than 30 days and not older than registration
    const minTimestampDate = new Date(Math.max(userCreatedAt.getTime() - 60000, Date.now() - 30 * 24 * 60 * 60 * 1000));
    const minTimestampMs = minTimestampDate.getTime();

    if (isTeacher) {
      // Teacher Notifications (bounded to latest 25 items)
      // 1. Pending student inquiries waiting for answer
      try {
        const qInquiries = query(
          collection(db, 'questionInquiries'),
          where('status', '==', 'pending'),
          limit(25)
        );
        const unsubInquiries = onSnapshot(
          qInquiries,
          (snap) => {
            const items = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setInquiriesList(items);
          },
          (err) => console.warn('Error listening to teacher inquiries notifications:', err)
        );
        unsubs.push(unsubInquiries);
      } catch (err) {
        console.warn('Failed to subscribe to teacher inquiries notifications', err);
      }

      // 2. Submitted tests waiting for review
      try {
        const qTests = query(
          collection(db, 'assignedTests'),
          where('status', '==', 'submitted'),
          limit(25)
        );
        const unsubTests = onSnapshot(
          qTests,
          (snap) => {
            const items = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setTestsList(items);
          },
          (err) => console.warn('Error listening to teacher submitted tests:', err)
        );
        unsubs.push(unsubTests);
      } catch (err) {
        console.warn('Failed to subscribe to teacher tests notifications', err);
      }

      // 3. Teacher live lessons
      try {
        const unsubLessons = subscribeToTeacherLiveLessons(
          uid,
          (lessons) => {
            setLessonsList(lessons.filter(l => l.status === 'live' || l.status === 'scheduled'));
          },
          (err) => console.warn('Error listening to teacher live lessons:', err)
        );
        unsubs.push(unsubLessons);
      } catch (err) {
        console.warn('Failed to subscribe to teacher live lessons', err);
      }

    } else {
      // STUDENT NOTIFICATIONS
      let isCancelledCatalog = false;
      unsubs.push(() => {
        isCancelledCatalog = true;
      });

      // 1. New practice subtopics - fetched via sanitized backend catalog API (never direct Firestore read)
      fetchPracticeCatalog()
        .then((catalog) => {
          if (isCancelledCatalog) return;
          const recentSubtopics = (catalog.subtopics || [])
            .filter((item: any) => {
              const created = safeToDate(item.createdAt);
              return Boolean(created && created.getTime() >= minTimestampMs);
            })
            .sort((a: any, b: any) => {
              const ta = safeToDate(a.createdAt)?.getTime() || 0;
              const tb = safeToDate(b.createdAt)?.getTime() || 0;
              return tb - ta;
            })
            .slice(0, 15);
          setPracticeList(recentSubtopics);
        })
        .catch((err) => console.warn('Error fetching practice subtopics notifications:', err));

      // 1b. Student Todos / Assigned Practice from Teacher (for ALL students including Free)
      try {
        const unsubTodos = subscribeToStudentTodos(
          uid,
          (allTodos) => {
            const items = allTodos.filter(
              (item: any) => item.addedBy && item.addedBy !== uid && !item.completed
            );
            setTodosList(items);
          },
          (err) => console.warn('Error listening to notifications (todos):', err)
        );
        unsubs.push(unsubTodos);
      } catch (err) {
        console.warn('Failed to subscribe to todos notifications', err);
      }

      // If FREE, do NOT subscribe to anything else (no materials, inquiries, tests, live lessons)
      if (!isFree) {
        // PRO & COURSE STUDENTS:

        // 2. Learning sheets - fetched via backend materials catalog API (never direct Firestore read)
        fetchMaterialsCatalog()
          .then(({ materials }) => {
            if (isCancelledCatalog) return;
            const recentSheets = (materials || [])
              .filter((item: any) => {
                if (item.hiddenFromLibrary) return false;
                if (item.status && item.status !== 'ready') return false;
                const created = safeToDate(item.createdAt);
                return Boolean(created && created.getTime() >= minTimestampMs);
              })
              .sort((a: any, b: any) => {
                const ta = safeToDate(a.createdAt)?.getTime() || 0;
                const tb = safeToDate(b.createdAt)?.getTime() || 0;
                return tb - ta;
              })
              .slice(0, 15);
            setSheetsList(recentSheets);
          })
          .catch((err) => console.warn('Error fetching learning sheets notifications:', err));

        // 3. Student Inquiries (answered, bounded)
        try {
          const qInquiries = query(
            collection(db, 'questionInquiries'),
            where('studentId', '==', uid),
            limit(20)
          );
          const unsubInquiries = onSnapshot(
            qInquiries,
            (snap) => {
              const items = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
              setInquiriesList(items);
            },
            (err) => console.warn('Error listening to notifications (questionInquiries):', err)
          );
          unsubs.push(unsubInquiries);
        } catch (err) {
          console.warn('Failed to subscribe to student inquiries notifications', err);
        }

        // 5. Student Assigned Tests (safe API fetch for pending + realtime listener for submitted/graded)
        try {
          let isCancelledTests = false;
          let apiPendingTests: any[] = [];
          let realtimeCompletedTests: any[] = [];
          const mergeTests = () => {
            if (isCancelledTests) return;
            const byId = new Map<string, any>();
            apiPendingTests.forEach((t) => { if (t?.id) byId.set(t.id, t); });
            realtimeCompletedTests.forEach((t) => { if (t?.id) byId.set(t.id, t); });
            setTestsList(Array.from(byId.values()));
          };

          if (user) {
            user.getIdToken()
              .then((token) => fetch('/api/assigned-tests', { headers: { Authorization: `Bearer ${token}` } }))
              .then((res) => (res.ok ? res.json() : null))
              .then((data) => {
                if (Array.isArray(data?.tests)) {
                  apiPendingTests = data.tests;
                  mergeTests();
                }
              })
              .catch(() => {});
          }

          const qTests = query(
            collection(db, 'assignedTests'),
            where('studentId', '==', uid),
            where('status', 'in', ['submitted', 'graded']),
            limit(20)
          );
          const unsubTests = onSnapshot(
            qTests,
            (snap) => {
              realtimeCompletedTests = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
              mergeTests();
            },
            (err) => console.warn('Error listening to notifications (assignedTests):', err)
          );
          unsubs.push(() => {
            isCancelledTests = true;
            unsubTests();
          });
        } catch (err) {
          console.warn('Failed to subscribe to tests notifications', err);
        }

        // 6. Live lessons
        try {
          const unsubLessons = subscribeToStudentLiveLessons(
            uid,
            (lessons) => {
              setLessonsList(lessons.filter(l => l.status === 'live' || l.status === 'scheduled'));
            },
            (err) => console.warn('Error listening to notifications (liveLessons):', err),
            enrolledCourseIds
          );
          unsubs.push(unsubLessons);
        } catch (err) {
          console.warn('Failed to subscribe to student live lessons notifications', err);
        }
      }
    }

    setLoading(false);

    return () => {
      unsubs.forEach(unsub => unsub());
    };
  }, [uid, isTeacher, isFree, isCourseUser, enrolledCourseIds, userCreatedAt]);

  // Aggregate into standardized notification objects
  const notifications = useMemo<AppNotification[]>(() => {
    const list: AppNotification[] = [];

    if (!isTeacher) {
      // Student notifications:

      // 1. New Practice Subtopics (for Free, Pro, and Course)
      practiceList.forEach(subtopic => {
        const time = safeToDate(subtopic.createdAt) || new Date(0);
        // Strict check: only items created after user registration
        if (time.getTime() >= userCreatedAt.getTime()) {
          list.push({
            id: `practice-${subtopic.id}`,
            type: 'practice',
            title: subtopic.title ? `Nové procvičování: ${subtopic.title}` : 'Nové procvičování',
            description: subtopic.subjectId 
              ? `${subtopic.subjectId} • K dispozici v sekci Procvičování` 
              : 'Nové cvičení k procvičení látky',
            timestamp: time,
            isNew: time > lastViewed,
            link: `/practice/session/${subtopic.id}`,
            tagText: 'Nové cvičení',
          });
        }
      });

      // 1b. Teacher-assigned Practice & Todos (for ALL students including Free)
      const practicePlansMap = new Map<string, any[]>();
      const regularTodos: any[] = [];

      todosList.forEach(todo => {
        if (todo.type === 'practice') {
          const groupKey = todo.planId || `single-${todo.id}`;
          const existing = practicePlansMap.get(groupKey) || [];
          existing.push(todo);
          practicePlansMap.set(groupKey, existing);
        } else {
          regularTodos.push(todo);
        }
      });

      practicePlansMap.forEach((group, groupKey) => {
        if (group.length === 1) {
          const todo = group[0];
          const time = safeToDate(todo.createdAt) || new Date(0);
          const dueStr = safeToDate(todo.dueDate)?.toLocaleDateString('cs-CZ') || '';
          list.push({
            id: `todo-practice-${todo.id}`,
            type: 'practice',
            title: todo.title || 'Přiřazené procvičování od učitele',
            description: dueStr
              ? `Zadáno do kalendáře • Termín: ${dueStr}`
              : 'Učitel ti přiřadil cvičení do kalendáře',
            timestamp: time,
            isNew: time > lastViewed,
            link: todo.referenceId ? `/practice/session/${todo.referenceId}` : '/',
            tagText: 'Zadáno učitelem',
          });
        } else if (group.length > 1) {
          // Seskupená notifikace pro hromadně přiřazené téma / více cvičení od učitele
          const latestTime = group.reduce((maxDate, item) => {
            const d = safeToDate(item.createdAt) || new Date(0);
            return d > maxDate ? d : maxDate;
          }, new Date(0));

          const cleanTitles = group
            .slice(0, 2)
            .map((t: any) => (t.title || '').replace(/^Procvičování:\s*/i, ''))
            .filter(Boolean);
          const extraCount = group.length - cleanTitles.length;

          list.push({
            id: `todo-plan-${groupKey}`,
            type: 'practice',
            title: `Přiřazeno ${group.length} cvičení do kalendáře`,
            description:
              cleanTitles.length > 0
                ? `${cleanTitles.join(', ')}${extraCount > 0 ? ` a další (${extraCount})` : ''}`
                : 'Učitel ti naplánoval nová procvičování v kalendáři',
            timestamp: latestTime,
            isNew: latestTime > lastViewed,
            link: '/',
            tagText: 'Zadáno učitelem',
          });
        }
      });

      // If FREE, no other notifications
      if (!isFree) {
        // 2. Learning sheets (Pro & Course)
        sheetsList.forEach(sheet => {
          if (sheet.hiddenFromLibrary) return;
          const time = safeToDate(sheet.createdAt) || new Date(0);
          if (time.getTime() >= userCreatedAt.getTime()) {
            list.push({
              id: `sheet-${sheet.id}`,
              type: 'sheet',
              title: sheet.title || 'Nový studijní materiál',
              description: sheet.subject ? `${sheet.subject} • K dispozici v sekci Materiály` : 'Nový studijní materiál k procvičování',
              timestamp: time,
              isNew: time > lastViewed,
              link: '/learning',
              tagText: 'Materiál',
            });
          }
        });

        // 3. Regular Todos (Course-tagged for course students, standard for Pro)
        regularTodos.forEach(todo => {
          const time = safeToDate(todo.createdAt) || new Date(0);
          const isCourseTodo = isCourseUser && (
            (typeof todo.type === 'string' && todo.type.startsWith('course_')) || 
            (todo.courseId && enrolledCourseIds.includes(todo.courseId))
          );
          list.push({
            id: `todo-${todo.id}`,
            type: 'todo',
            title: todo.title || (isCourseTodo ? 'Úkol ke kurzu' : 'Nový úkol od učitele'),
            description: todo.dueDate 
              ? `Termín do: ${safeToDate(todo.dueDate)?.toLocaleDateString('cs-CZ') || ''}` 
              : (isCourseTodo ? 'Nový úkol z tvého kurzu' : 'Nový zadaný úkol v To-Do seznamu'),
            timestamp: time,
            isNew: time > lastViewed,
            link: '/',
            tagText: isCourseTodo ? 'Úkol ke kurzu' : 'Úkol',
          });
        });

        // 4. Tests (Pending & Graded)
        testsList.forEach(test => {
          const isCourseTest = isCourseUser && Boolean(test.courseId && enrolledCourseIds.includes(test.courseId));
          if (test.status === 'pending' || test.status === 'assigned' || test.status === 'in_progress') {
            const time = safeToDate(test.assignedAt) || safeToDate(test.createdAt) || new Date(0);
            list.push({
              id: `test-pending-${test.id}`,
              type: 'test',
              title: test.testTitle || test.title || (isCourseTest ? 'Test ke kurzu' : 'Přiřazený test'),
              description: isCourseTest ? 'Test z tvého kurzu čeká na tvé vypracování' : 'Nový test čeká na tvé vypracování',
              timestamp: time,
              isNew: time > lastViewed,
              link: `/test/${test.id}`,
              tagText: isCourseTest ? 'Test ke kurzu' : 'Test k vyřešení',
            });
          } else if (test.status === 'graded') {
            const time = safeToDate(test.gradedAt) || safeToDate(test.submittedAt) || new Date(0);
            list.push({
              id: `test-graded-${test.id}`,
              type: 'test_review',
              title: test.testTitle || test.title || (isCourseTest ? 'Vyhodnocený test z kurzu' : 'Vyhodnocený test'),
              description: test.grade 
                ? `Výsledek: známka ${test.grade}` 
                : (test.feedback ? `Hodnocení: ${test.feedback.slice(0, 50)}...` : 'Test byl opraven učitelem'),
              timestamp: time,
              isNew: time > lastViewed,
              link: `/review/${test.id}`,
              tagText: isCourseTest ? 'Hodnocení kurzu' : 'Hodnocení testu',
            });
          }
        });

        // 5. Answered inquiries
        inquiriesList.forEach(inquiry => {
          if (inquiry.status === 'answered') {
            const time =
              safeToDate(inquiry.lastMessageAt) ||
              safeToDate(inquiry.repliedAt) ||
              safeToDate(inquiry.createdAt) ||
              new Date(0);
            const isUnread = !inquiry.isReadByStudent && time > lastViewed;
            const messages = Array.isArray(inquiry.messages) ? inquiry.messages : [];
            const latestTeacherMsg = [...messages].reverse().find((m: any) => m?.senderRole === 'teacher');
            const latestReplyText = latestTeacherMsg?.text || inquiry.reply || '';
            const preview = formatNotificationPreviewText(latestReplyText, 90);
            list.push({
              id: `inquiry-${inquiry.id}`,
              type: 'inquiry_answer',
              title: `Odpověď na: ${inquiry.topic || 'Dotaz k učivu'}`,
              description: preview ? `"${preview}"` : 'Učitel odpověděl na tvůj dotaz',
              timestamp: time,
              isNew: isUnread,
              link: '/',
              tagText: 'Odpověď na dotaz',
            });
          }
        });

        // 6. Live lessons
        lessonsList.forEach(lesson => {
          const createdTime = safeToDate(lesson.createdAt) || safeToDate(lesson.scheduledAt) || new Date(0);
          const scheduledTime = safeToDate(lesson.scheduledAt);
          const isLive = lesson.status === 'live';
          const isCourseLesson = isCourseUser && (
            lesson.targetAudience === 'individual' || 
            Boolean(lesson.studentIds?.includes(uid))
          );
          list.push({
            id: `lesson-${lesson.id}`,
            type: 'lesson',
            title: lesson.title || (isCourseLesson ? 'Online lekce kurzu' : 'Online hodina'),
            description: isLive 
              ? `Lektor ${lesson.teacherName} čeká v hovoru Google Meet` 
              : `Plánováno: ${scheduledTime ? scheduledTime.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }) : ''} (${lesson.teacherName})`,
            timestamp: createdTime,
            isNew: createdTime > lastViewed,
            link: '/',
            meetUrl: getSafeExternalUrl(lesson.meetUrl),
            tagText: isLive ? 'Právě probíhá' : (isCourseLesson ? 'Lekce kurzu' : 'Online lekce'),
          });
        });
      }

    } else {
      // Teacher notifications:
      // a) Student inquiries pending answer
      inquiriesList.forEach(inquiry => {
        const time = safeToDate(inquiry.lastMessageAt) || safeToDate(inquiry.createdAt) || new Date(0);
        const messages = Array.isArray(inquiry.messages) ? inquiry.messages : [];
        const hasFollowUp = messages.length > 0;
        const latestStudentMsg = [...messages].reverse().find((m: any) => m?.senderRole === 'student');
        const latestStudentText = latestStudentMsg?.text || inquiry.comment || '';
        const preview = formatNotificationPreviewText(latestStudentText, 90);
        list.push({
          id: `teacher-inquiry-${inquiry.id}`,
          type: 'inquiry_new',
          title: `${inquiry.studentName || 'Žák'}: ${inquiry.topic || 'Dotaz k učivu'}`,
          description: preview ? `"${preview}"` : 'Žák poslal dotaz',
          timestamp: time,
          isNew: time > lastViewed,
          link: '/teacher?tab=inquiries',
          tagText: hasFollowUp ? 'Nová odpověď v dotazu' : 'Nový dotaz od studenta',
        });
      });

      // b) Submitted tests waiting for grading
      testsList.forEach(test => {
        const time = safeToDate(test.submittedAt) || safeToDate(test.assignedAt) || new Date(0);
        list.push({
          id: `teacher-test-${test.id}`,
          type: 'test_submitted',
          title: `${test.testTitle || 'Odevzdaný test'}`,
          description: 'Žák odevzdal test, který čeká na tvé hodnocení',
          timestamp: time,
          isNew: time > lastViewed,
          link: '/teacher',
          tagText: 'K vyhodnocení',
        });
      });

      // c) Upcoming / live lessons
      lessonsList.forEach(lesson => {
        const createdTime = safeToDate(lesson.createdAt) || safeToDate(lesson.scheduledAt) || new Date(0);
        const scheduledTime = safeToDate(lesson.scheduledAt);
        const isLive = lesson.status === 'live';
        list.push({
          id: `teacher-lesson-${lesson.id}`,
          type: 'lesson',
          title: lesson.title || 'Online lekce',
          description: isLive 
            ? 'Tvá online lekce právě probíhá' 
            : `Plánováno na ${scheduledTime ? scheduledTime.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }) : ''}`,
          timestamp: createdTime,
          isNew: createdTime > lastViewed,
          link: '/teacher?tab=lessons',
          meetUrl: getSafeExternalUrl(lesson.meetUrl),
          tagText: isLive ? 'Právě probíhá' : 'Plánovaná lekce',
        });
      });
    }

    // Sort descending by timestamp (newest first)
    list.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    return list;
  }, [isTeacher, isFree, isCourseUser, practiceList, todosList, testsList, sheetsList, inquiriesList, lessonsList, lastViewed, userCreatedAt, enrolledCourseIds, uid]);

  // Unread badge count
  const unreadCount = useMemo(() => {
    return notifications.filter(n => n.isNew).length;
  }, [notifications]);

  // Ref to access current unreadCount without re-creating markAllAsRead callback
  const unreadCountRef = useRef(0);
  unreadCountRef.current = unreadCount;

  // Mark all as read by updating optimistic state immediately and persisting to Firestore
  const markAllAsRead = useCallback(async () => {
    if (unreadCountRef.current === 0) return;

    const now = new Date();
    setOptimisticLastViewed(now);
    const storageKey = getLastViewedStorageKey(uid);
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, now.toISOString());
      } catch {}
    }

    // Mark any unread inquiries as read for student
    if (!isTeacher && uid && !isFree) {
      inquiriesList.forEach(inq => {
        if (inq.status === 'answered' && inq.isReadByStudent === false) {
          markInquiryAsRead(inq.id).catch(err => console.warn('Failed to mark inquiry as read:', err));
        }
      });
    }

    if (uid) {
      try {
        await updateProfileData({
          lastViewedActivityAt: Timestamp.fromDate(now)
        });
      } catch (err) {
        console.error('Failed to update lastViewedActivityAt:', err);
      }
    }
  }, [uid, isTeacher, isFree, inquiriesList, updateProfileData]);

  return {
    notifications,
    unreadCount,
    loading,
    markAllAsRead,
  };
}