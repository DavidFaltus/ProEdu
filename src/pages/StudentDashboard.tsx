import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { format } from 'date-fns';
import { cs } from 'date-fns/locale';
import { cn, safeToDate } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { ArrowRight, Play, RotateCcw, Lock, Calendar, Sparkles, CheckCircle2 } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogFooter } from '../components/ui/dialog';
import UnifiedPaywallModal from '../components/common/UnifiedPaywallModal';
import DailyLimitExhaustedModal from '../components/common/DailyLimitExhaustedModal';
import PracticeScheduleModal from '../components/PracticeScheduleModal';
import { PREMIUM_BENEFITS } from '../constants/premiumBenefits';
import CustomIcon, { 
  StarPinkIcon, 
  BulbYellowIcon, 
  BookCyanIcon, 
  BrainPinkIcon, 
  CorrectCyanIcon, 
  CustomIconName 
} from '../components/common/CustomIcon';
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { getGuestState } from '../services/jokerService';
import QuickCalendar from '../components/QuickCalendar';
import { getStudentInquiries, getAllInquiries, markInquiryAsRead, QuestionInquiry } from '../services/inquiryService';
import StudentInquiriesSection from '../components/StudentInquiriesSection';
import StudentLiveLessonsSection from '../components/StudentLiveLessonsSection';
import JokerZoneSection from '../components/JokerZoneSection';
import TeacherInquiriesOverview from '../components/admin/TeacherInquiriesOverview';
import TeacherLessonsOverview from '../components/admin/TeacherLessonsOverview';
import { subscribeToStudentLiveLessons, subscribeToTeacherLiveLessons, subscribeToStudentTodos } from '../services/liveLessonService';
import { LiveLesson, PracticeSubtopic } from '../types';
import { getJoinedLessonIds, markLessonAsJoined } from '../lib/liveLessonUtils';
import { 
  syncLiveLessonToInAppCalendar, 
  syncLiveLessonToGoogleCalendar, 
  getGoogleAccessToken, 
  getGoogleCalendarWebUrl 
} from '../services/calendarService';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot, limit } from 'firebase/firestore';
import { toast } from 'sonner';
import { getPersonalizedRecommendations, RecommendedPracticeItem } from '../services/recommendationService';
import { fetchPracticeCatalog, isGuestDemoSubtopic } from '../services/practiceService';
import {
  trackSectionClick,
  trackPurchase,
  trackCheckoutCancelled
} from '../services/analyticsService';
import { toCzechVocative } from '../utils/czechVocative';
import { verifyComgatePayment } from '../services/orderService';

const getSafeExternalUrl = (rawUrl?: string | null): string | null => {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl, window.location.origin);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
};

const MOTIVATIONAL_QUOTES = [
  { text: "Učení je jediná věc, kterou se mysl nikdy nevyčerpá, nikdy se jí nebojí a nikdy nelituje.", author: "Leonardo da Vinci" },
  { text: "Úspěch je součet malých snah opakovaných den co den.", author: "Robert Collier" },
  { text: "Kořeny vzdělání jsou hořké, ale ovoce je sladké.", author: "Aristoteles" },
  { text: "Trpělivost je hořká, ale její plody jsou sladké.", author: "Jean-Jacques Rousseau" },
  { text: "Vzdělání není plněním nádoby, ale zažehnutím ohně.", author: "Sokrates" },
  { text: "Dělej to nejlepší, co můžeš, dokud nevíš víc. Až budeš vědět víc, dělej to lépe.", author: "Maya Angelou" },
  { text: "Vaše dnešní úsilí určuje vaše zítřejší úspěchy. Každý krok se počítá.", author: "ProEdu" }
];

const GUEST_HEADLINES = [
  {
    title: "Tak jdeme na to!",
    subtitle: "Vyzkoušej si interaktivní procvičování a posuň své znalosti na další úroveň."
  },
  {
    title: "Registruj se už dnes",
    subtitle: "Získej přístup k testům, studijním materiálům a sleduj svůj pokrok."
  }
];

const STUDENT_HEADLINE_TEMPLATES = [
  (name: string) => `Ahoj ${name}, jde se na to!`,
  (name: string) => `Vítej zpět, ${name}! Dnes to zvládneme na jedničku.`,
  (name: string) => `Rádi tě tu vidíme, ${name}! Čas na novou výzvu.`,
  (name: string) => `Do toho, ${name}, dnes je skvělý den na procvičování!`,
  (name: string) => `Ahoj ${name}, hurá do učení!`,
  (name: string) => `Krásný den, ${name}! Pojďme na to šlápnout.`,
  (name: string) => `Skvělá práce, že jsi tady, ${name}! Čas se posunout dál.`,
  (name: string) => `Ahoj ${name}, ukaž, co v tobě je!`,
  (name: string) => `Vítej, ${name}! Každý krok se počítá.`,
  (name: string) => `Ahoj ${name}, pojďme pokořit další téma!`,
  (name: string) => `Rádi tě vidíme v akci, ${name}! Jde se trénovat.`,
  (name: string) => `Do toho, ${name}! Mozkové závity na start!`
];

const TEACHER_HEADLINE_TEMPLATES = [
  (name: string) => `Ahoj ${name}, vítej ve svém přehledu!`,
  (name: string) => `Krásný den, ${name}! Co máme dnes v plánu?`,
  (name: string) => `Vítej zpět, ${name}! Pojďme na přípravu výuky.`,
  (name: string) => `Ahoj ${name}, tvůj pracovní prostor je připraven.`
];

export default function StudentDashboard() {
  const { user, profile, loading: authLoading, refreshProfile, isPremium, isCourseUser, isTeacher, enrolledCourseIds, jokers, openAuthModal } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isPaymentSuccessModalOpen, setIsPaymentSuccessModalOpen] = useState(false);
  const [isDailyLimitModalOpen, setIsDailyLimitModalOpen] = useState(false);
  const handledPaymentReturnRef = useRef<string | null>(null);

  // Kontrola vyčerpání limitu žolíků i videí pro dnešní den
  const isGuest = !user;
  const hasPaidOrTeacherAccess = isPremium || isCourseUser || isTeacher;
  const videosWatchedToday = isGuest ? getGuestState().videosWatched : (profile?.dailyVideosWatched || 0);
  const isVideoLimitReached = videosWatchedToday >= 3;
  const isOutOfJokersAndVideos = !hasPaidOrTeacherAccess && jokers <= 0 && isVideoLimitReached;

  // Zpracování návratu po redirectu z vyčerpaného procvičování
  useEffect(() => {
    if (location.state?.showDailyLimitModal) {
      setIsDailyLimitModalOpen(true);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, navigate, location.pathname]);

  // Zpracování návratu z platební brány Comgate (včetně serverového ověření stavu platby)
  useEffect(() => {
    const paymentStatus = searchParams.get('payment');
    const orderId = searchParams.get('orderId') || '';
    if (!paymentStatus) return;
    if (authLoading) return;

    const returnKey = `${paymentStatus}:${orderId}`;
    if (handledPaymentReturnRef.current === returnKey) return;
    handledPaymentReturnRef.current = returnKey;

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('payment');
    nextParams.delete('orderId');
    setSearchParams(nextParams, { replace: true });

    if (paymentStatus === 'cancelled') {
      if (orderId && user) {
        verifyComgatePayment(orderId, { markCancelledIfPending: true })
          .then(async (res) => {
            if (res.status === 'paid') {
              trackPurchase({ orderId, planId: 'premium-monthly', amount: 99, currency: 'CZK' });
              await user.getIdToken(true).catch(() => {});
              await refreshProfile();
              setIsPaymentSuccessModalOpen(true);
              toast.success('Platba proběhla úspěšně! Balíček Premium byl aktivován.');
            } else {
              trackCheckoutCancelled({ orderId, source: 'gateway_return' });
              toast.error('Objednávka byla zrušena.');
            }
          })
          .catch(() => {
            trackCheckoutCancelled({ orderId, source: 'gateway_return' });
            toast.error('Objednávka byla zrušena.');
          });
      } else {
        trackCheckoutCancelled({ orderId, source: 'gateway_return' });
        toast.error('Objednávka byla zrušena.');
      }
      return;
    }

    if (paymentStatus === 'success' || paymentStatus === 'pending') {
      if (orderId && user) {
        verifyComgatePayment(orderId)
          .then(async (res) => {
            if (res.status === 'paid') {
              trackPurchase({ orderId, planId: 'premium-monthly', amount: 99, currency: 'CZK' });
              await user.getIdToken(true).catch(() => {});
              await refreshProfile();
              setIsPaymentSuccessModalOpen(true);
              toast.success('Platba proběhla úspěšně! Balíček Premium byl aktivován.');
            } else if (res.status === 'cancelled') {
              trackCheckoutCancelled({ orderId, source: 'gateway_return' });
              toast.error('Objednávka byla zrušena.');
            } else {
              toast.info('Platba se zpracovává. Jakmile brána potvrdí úhradu, předplatné se automaticky aktivuje.');
            }
          })
          .catch((err) => {
            console.warn('[Comgate Return Verify]:', err);
            if (paymentStatus === 'success') {
              refreshProfile().catch(() => {});
              toast.info('Čekáme na potvrzení platby z brány Comgate. Zkuste stránku za chvíli obnovit.');
            }
          });
      } else if (paymentStatus === 'success') {
        refreshProfile().catch(() => {});
        setIsPaymentSuccessModalOpen(true);
        toast.success('Platba proběhla úspěšně! Balíček Premium byl aktivován.');
      } else {
        toast.info('Platba se zpracovává. Jakmile brána potvrdí úhradu, předplatné se automaticky aktivuje.');
      }
    }
  }, [searchParams, setSearchParams, authLoading, user, refreshProfile]);

  // Sekce pro lektora a hodiny jsou povoleny pouze pro platící uživatele (Premium/Kurz) a učitele.
  // Pro odhlášené a Free uživatele se tyto sekce NIKDY nezobrazují na hlavní straně.
  const isLoggedInFreeUser = Boolean(user && !hasPaidOrTeacherAccess);
  const isFreeOrGuest = !user || !hasPaidOrTeacherAccess;
  const canViewTutorAndLessons = !isFreeOrGuest;

  const [isPaywallOpen, setIsPaywallOpen] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [scheduleInitialSubtopics, setScheduleInitialSubtopics] = useState<PracticeSubtopic[]>([]);
  const [scheduleInitialSubject, setScheduleInitialSubject] = useState<'Matematika' | 'Čeština'>('Matematika');
  const [inquiries, setInquiries] = useState<QuestionInquiry[]>([]);
  const [loadingInquiries, setLoadingInquiries] = useState(false);
  const [liveLessons, setLiveLessons] = useState<LiveLesson[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(true);
  const [joinedLessonIds, setJoinedLessonIds] = useState<string[]>(() => getJoinedLessonIds());
  const [todos, setTodos] = useState<any[]>([]);
  const [syncingLessonId, setSyncingLessonId] = useState<string | null>(null);
  const [firstDemoSubtopicId, setFirstDemoSubtopicId] = useState<string | null>(null);
  const [demoSubtopicIds, setDemoSubtopicIds] = useState<string[]>([]);

  // Personalized practice recommendations
  const [recommendedItems, setRecommendedItems] = useState<RecommendedPracticeItem[]>([]);
  const [loadingRecommendations, setLoadingRecommendations] = useState(true);

  useEffect(() => {
    let isMounted = true;
    async function loadRecommendations() {
      setLoadingRecommendations(true);
      try {
        const [items, catalog] = await Promise.all([
          getPersonalizedRecommendations(user?.uid, profile?.focusAreas || []),
          !user?.uid ? fetchPracticeCatalog().catch(() => null) : Promise.resolve(null),
        ]);
        if (isMounted) {
          setRecommendedItems(items);
          setFirstDemoSubtopicId(catalog?.firstDemoSubtopicId ?? null);
          setDemoSubtopicIds(Array.isArray(catalog?.demoSubtopicIds) ? catalog.demoSubtopicIds : []);
        }
      } catch (err) {
        console.error('Failed to load personalized recommendations:', err);
      } finally {
        if (isMounted) {
          setLoadingRecommendations(false);
        }
      }
    }
    loadRecommendations();
    return () => {
      isMounted = false;
    };
  }, [user?.uid, profile?.focusAreas]);

  // Subscribe to student's todos in Firestore (shared multiplexed listener)
  useEffect(() => {
    if (!user?.uid) return;
    return subscribeToStudentTodos(
      user.uid,
      (items) => setTodos(items),
      (err) => console.error('Error fetching student todos:', err)
    );
  }, [user?.uid]);

  useEffect(() => {
    const handleJoinedEvent = (e: Event) => {
      const customEvt = e as CustomEvent<{ lessonId: string }>;
      if (customEvt.detail?.lessonId) {
        setJoinedLessonIds(prev => 
          prev.includes(customEvt.detail.lessonId) ? prev : [...prev, customEvt.detail.lessonId]
        );
      }
    };

    window.addEventListener('proedu-lesson-joined', handleJoinedEvent);
    return () => window.removeEventListener('proedu-lesson-joined', handleJoinedEvent);
  }, []);

  const handleJoinLesson = (lesson: LiveLesson) => {
    const safeMeetUrl = getSafeExternalUrl(lesson.meetUrl);
    if (!safeMeetUrl) {
      toast.error('Neplatný odkaz na Google Meet lekci.');
      return;
    }
    markLessonAsJoined(lesson.id);
    setJoinedLessonIds(prev => prev.includes(lesson.id) ? prev : [...prev, lesson.id]);
    window.open(safeMeetUrl, '_blank', 'noopener,noreferrer');
    toast.success(`Google Meet pro lekci "${lesson.title}" byl otevřen v novém okně.`);
  };

  const handleSyncLessonToCalendars = async (lesson: LiveLesson) => {
    if (!user?.uid) {
      toast.error('Pro synchronizaci do kalendáře musíte být přihlášeni.');
      return;
    }

    setSyncingLessonId(lesson.id);
    try {
      // 1. Synchronize to in-app calendar (Firestore todos collection)
      await syncLiveLessonToInAppCalendar(user.uid, lesson);

      // 2. Synchronize to Google Calendar
      try {
        const token = await getGoogleAccessToken();
        await syncLiveLessonToGoogleCalendar(token, lesson);
        toast.success(`Lekce "${lesson.title}" byla úspěšně přidána do Google Kalendáře i do vašeho kalendáře v aplikaci!`);
      } catch (googleErr: any) {
        console.warn('Direct Google Calendar OAuth failed, opening Web URL fallback:', googleErr);
        // Fallback: open prefilled Google Calendar web URL
        const safeCalendarUrl = getSafeExternalUrl(getGoogleCalendarWebUrl(lesson));
        if (safeCalendarUrl) {
          window.open(safeCalendarUrl, '_blank', 'noopener,noreferrer');
        }
        toast.success(`Lekce byla uložena do kalendáře v aplikaci a otevřena v Google Kalendáři pro uložení.`);
      }
    } catch (err: any) {
      console.error('Failed to sync lesson to calendar:', err);
      toast.error(err.message || 'Nepodařilo se synchronizovat lekci do kalendáře.');
    } finally {
      setSyncingLessonId(null);
    }
  };

  useEffect(() => {
    if (!user?.uid || !canViewTutorAndLessons) {
      setLiveLessons([]);
      setLoadingLessons(false);
      return;
    }

    setLoadingLessons(true);
    const unsubscribe = isTeacher
      ? subscribeToTeacherLiveLessons(
          user.uid,
          (lessons) => {
            setLiveLessons(lessons);
            setLoadingLessons(false);
          },
          (err) => {
            console.error('Failed to load teacher live lessons:', err);
            setLoadingLessons(false);
          }
        )
      : subscribeToStudentLiveLessons(
          user.uid,
          (lessons) => {
            setLiveLessons(lessons);
            setLoadingLessons(false);
          },
          (err) => {
            console.error('Failed to load student live lessons:', err);
            setLoadingLessons(false);
          },
          enrolledCourseIds
        );

    return () => unsubscribe();
  }, [user?.uid, isTeacher, canViewTutorAndLessons, enrolledCourseIds]);

  const loadInquiries = useCallback(async () => {
    if (!user?.uid || !canViewTutorAndLessons) {
      setInquiries([]);
      setLoadingInquiries(false);
      return;
    }
    setLoadingInquiries(true);
    try {
      const data = isTeacher
        ? await getAllInquiries(user.uid)
        : await getStudentInquiries(user.uid);
      setInquiries(data);
    } catch (err) {
      console.error('Failed to load inquiries:', err);
    } finally {
      setLoadingInquiries(false);
    }
  }, [user?.uid, isTeacher, canViewTutorAndLessons]);

  useEffect(() => {
    loadInquiries();
  }, [loadInquiries]);

  const handleMarkAsRead = async (inquiryId: string) => {
    try {
      await markInquiryAsRead(inquiryId);
      setInquiries(prev => prev.map(inq => inq.id === inquiryId ? { ...inq, isReadByStudent: true } : inq));
      toast.success('Odpověď označena jako přečtená');
    } catch (err) {
      console.error('Failed to mark inquiry as read:', err);
      toast.error('Nepodařilo se označit odpověď jako přečtenou');
    }
  };

  const formatDate = (val: any) => {
    if (!val) return '';
    try {
      const date = val.toDate ? val.toDate() : new Date(val.seconds ? val.seconds * 1000 : val);
      return date.toLocaleDateString('cs-CZ', {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return '';
    }
  };


  // Stabilní index náhodného nadpisu zvolený pouze jednou při načtení komponenty
  const [headlineIndex] = useState(() => Math.floor(Math.random() * 100));

  const quote = useMemo(() => {
    const today = new Date().getDate();
    return MOTIVATIONAL_QUOTES[today % MOTIVATIONAL_QUOTES.length];
  }, []);

  const headerContent = useMemo(() => {
    if (!user && !profile) {
      const chosen = GUEST_HEADLINES[headlineIndex % GUEST_HEADLINES.length];
      return {
        title: chosen.title,
        subtitle: chosen.subtitle
      };
    }

    const fallbackVocative = isTeacher ? 'učiteli' : 'studente';
    const rawName = profile?.name ? profile.name.trim().split(/\s+/)[0] : fallbackVocative;
    const vocativeName = toCzechVocative(rawName, fallbackVocative);

    if (isTeacher) {
      const template = TEACHER_HEADLINE_TEMPLATES[headlineIndex % TEACHER_HEADLINE_TEMPLATES.length];
      return {
        title: template(vocativeName),
        subtitle: 'Vítej ve svém pracovním prostoru ProEdu. Co máme dnes v plánu?'
      };
    }

    const template = STUDENT_HEADLINE_TEMPLATES[headlineIndex % STUDENT_HEADLINE_TEMPLATES.length];
    return {
      title: template(vocativeName),
      subtitle: 'Vítej ve své studijní zóně ProEdu. Co si dnes procvičíme?'
    };
  }, [user, profile?.name, isTeacher, headlineIndex]);

  return (
    <div className="space-y-6 md:space-y-10">
      {/* HEADER SECTION: Greeting on Left, Motivational Quote on Top Right */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
        <div className="space-y-1 sm:space-y-1.5">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-playful text-gray-700 tracking-tight leading-tight">
            {headerContent.title}
          </h1>
          <p className="text-gray-500 font-medium text-xs sm:text-sm md:text-base">
            {headerContent.subtitle}
          </p>
        </div>

        {/* Motivational Quote in Top Right Corner (replacing streak) */}
        <div className="bg-white/95 backdrop-blur-sm p-3.5 sm:p-5 rounded-2xl sm:rounded-[2rem] shadow-sm border border-gray-100 w-full lg:max-w-md shrink-0 flex items-start gap-3 sm:gap-3.5 self-start lg:self-center">
          <BulbYellowIcon size={30} className="shrink-0 mt-0.5" />
          <div className="space-y-0.5 sm:space-y-1 min-w-0">
            <p className="font-sans italic text-xs sm:text-sm text-[#1E1B18] leading-snug">
              "{quote.text}"
            </p>
            <p className="text-[10px] sm:text-[11px] font-bold text-gray-400 uppercase tracking-wider">
              — {quote.author}
            </p>
          </div>
        </div>
      </header>

      {/* MAIN DASHBOARD SECTIONS: Mobile = Doporučená procvičování -> Herní zóna žolíků -> Kalendář; Desktop (md+) unchanged */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 xl:gap-x-5 xl:gap-y-8 items-stretch">
        {/* JOKER BONUS & STREAK ZONE (Na desktopu pro přihlášené Free nahoře, pro hosty dole; na mobilu vždy pod Doporučenými procvičováními) */}
        <JokerZoneSection
          className={cn(
            "min-w-0 order-2 xl:col-span-2",
            isLoggedInFreeUser ? "md:order-1" : "md:order-4"
          )}
        />

        {/* Left Column on Desktop / Bottom on Mobile: Kalendář */}
        <div className="order-3 md:order-2 w-full h-full flex flex-col">
          <QuickCalendar 
            todos={todos} 
            liveLessons={liveLessons} 
            onJoinLesson={handleJoinLesson}
            onOpenScheduleModal={() => {
              setScheduleInitialSubtopics([]);
              setIsScheduleModalOpen(true);
            }}
          />
        </div>

        {/* Right Column on Desktop / Top on Mobile: Doporučená procvičování */}
        <Card className="order-1 md:order-3 rounded-[1.75rem] border-none shadow-md bg-white p-4 sm:p-5 flex flex-col justify-start relative overflow-hidden h-full">
          <div className="absolute top-0 right-0 w-36 h-36 bg-gradient-to-br from-amber-100/40 via-yellow-50/20 to-transparent rounded-full blur-2xl -mr-12 -mt-12 pointer-events-none" />

          <div className="flex flex-col justify-start h-full space-y-4">
            <div>
              {/* Card Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-3.5 pb-2.5 border-b border-gray-100 gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shadow-inner shrink-0">
                    <StarPinkIcon size={18} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-sans font-black text-lg sm:text-xl text-[#1E1B18] truncate">Doporučená procvičování</h3>
                    <p className="text-gray-400 text-[11px] font-semibold truncate">
                      {user ? 'Přizpůsobeno podle tvých dosavadních výsledků a cílů' : 'Témata pro nejlepší výsledky u zkoušek'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      trackSectionClick('dashboard_stats_btn', '/statistics');
                      navigate('/statistics');
                    }}
                    className="rounded-xl border-amber-200 hover:border-amber-300 bg-amber-50/70 hover:bg-amber-100/80 text-amber-900 font-bold text-xs h-8 px-3 flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <StarPinkIcon size={13} />
                    <span>Statistiky</span>
                    {!hasPaidOrTeacherAccess && <Lock size={11} className="text-amber-700" />}
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      trackSectionClick('dashboard_catalog_btn', '/practice');
                      navigate('/practice');
                    }}
                    className="rounded-xl border-gray-200 hover:border-gray-300 hover:bg-gray-50 text-gray-800 font-bold text-xs h-8 px-3 flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <span>Katalog témat</span>
                    <ArrowRight size={12} />
                  </Button>
                </div>
              </div>

              {/* List of Recommended Topics (3 items) */}
              {loadingRecommendations ? (
                <div className="space-y-2.5">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="p-3 rounded-xl bg-[#FAF7F0] border border-gray-200/50 flex items-center justify-between gap-3 animate-pulse"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-gray-200 shrink-0" />
                        <div className="space-y-1.5">
                          <div className="h-2.5 w-24 bg-gray-200 rounded" />
                          <div className="h-3.5 w-40 bg-gray-300 rounded" />
                        </div>
                      </div>
                      <div className="h-8 w-20 bg-gray-200 rounded-xl shrink-0" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {recommendedItems.slice(0, 3).map((item, index) => {
                    const hasBackendDemoCatalog = demoSubtopicIds.length > 0 || Boolean(firstDemoSubtopicId);
                    const isLockedForGuest = !user && (
                      hasBackendDemoCatalog
                        ? !isGuestDemoSubtopic(item.subtopicId, { firstDemoSubtopicId, demoSubtopicIds })
                        : index > 0
                    );
                    const isStudyLocked = !hasPaidOrTeacherAccess;

                    const badgeStyles = {
                      warning: 'bg-rose-100 text-rose-800 border-rose-200',
                      accent: 'bg-purple-100 text-purple-800 border-purple-200',
                      info: 'bg-blue-100 text-blue-800 border-blue-200',
                      success: 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    }[item.badge.variant];

                    const badgeIcon = {
                      warning: <RotateCcw size={9} />,
                      accent: <BrainPinkIcon size={11} />,
                      info: <StarPinkIcon size={11} />,
                      success: <CorrectCyanIcon size={11} />
                    }[item.badge.variant];

                    const handleCardClick = () => {
                      if (isLockedForGuest) {
                        openAuthModal();
                        toast.info('Toto cvičení je dostupné po bezplatné registraci. Zaregistruj se a získej 10 žolíků na každý den!');
                        return;
                      }
                      if (isOutOfJokersAndVideos) {
                        setIsDailyLimitModalOpen(true);
                        return;
                      }
                      trackSectionClick('dashboard_recommended_card', `/practice/session/${item.subtopicId}`, {
                        subtopicId: item.subtopicId,
                        title: item.title,
                        subject: item.subject
                      });
                      navigate(`/practice/session/${item.subtopicId}`);
                    };

                    const handleStudyClick = (e: React.MouseEvent) => {
                      e.stopPropagation();
                      trackSectionClick('dashboard_recommended_study', `/study/${item.subtopicId}`, {
                        subtopicId: item.subtopicId,
                        title: item.title,
                        subject: item.subject,
                        isLocked: isStudyLocked
                      });
                      if (isStudyLocked) {
                        if (!user) {
                          openAuthModal();
                          toast.info('Studium a teorie je dostupné pro předplatitele ProEdu Premium. Přihlaste se prosím.');
                        } else {
                          setIsPaywallOpen(true);
                        }
                        return;
                      }
                      navigate(`/study/${item.subtopicId}`);
                    };

                    const handlePracticeBtnClick = (e: React.MouseEvent) => {
                      e.stopPropagation();
                      if (isLockedForGuest) {
                        openAuthModal();
                        toast.info('Toto cvičení je dostupné po bezplatné registraci. Zaregistruj se a získej 10 žolíků na každý den!');
                        return;
                      }
                      if (isOutOfJokersAndVideos) {
                        setIsDailyLimitModalOpen(true);
                        return;
                      }
                      trackSectionClick('dashboard_recommended_practice_btn', `/practice/session/${item.subtopicId}`, {
                        subtopicId: item.subtopicId,
                        title: item.title,
                        subject: item.subject
                      });
                      navigate(`/practice/session/${item.subtopicId}`);
                    };

                    return (
                      <div
                        key={item.subtopicId}
                        onClick={handleCardClick}
                        className={cn(
                          "group p-3 sm:p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer",
                          isLockedForGuest
                            ? "bg-[#FAF7F0]/60 border-gray-200/50 opacity-85 hover:opacity-100"
                            : "bg-[#FAF7F0] hover:bg-white border-gray-200/60 hover:border-gray-300 hover:shadow-sm"
                        )}
                      >
                        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                          <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 shadow-xs transition-transform group-hover:scale-105 mt-0.5 sm:mt-0", item.bg)}>
                            <CustomIcon name={(item.icon as CustomIconName) || 'mozek'} size={22} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={cn("text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded", item.tagClass)}>
                                {item.subject}
                              </span>
                              {!user && !isLockedForGuest ? (
                                <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                  Vyzkoušet zdarma
                                </span>
                              ) : isLockedForGuest ? (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border border-amber-200 flex items-center gap-1 bg-amber-100 text-amber-900">
                                  <Lock size={10} />
                                  Vyžaduje registraci
                                </span>
                              ) : (
                                <span className={cn("text-[9px] font-bold px-1.5 py-0.5 rounded border flex items-center gap-1", badgeStyles)}>
                                  {badgeIcon}
                                  {item.badge.text}
                                </span>
                              )}
                            </div>
                            <h4 className="font-bold text-gray-800 text-xs sm:text-sm mt-0.5 group-hover:text-black leading-snug line-clamp-1 sm:line-clamp-2">
                              {item.title}
                            </h4>
                            <p className="text-[11px] font-medium text-gray-400 truncate max-w-xs sm:max-w-sm">
                              {item.reasonText}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0 w-full sm:w-auto pt-2 sm:pt-0 border-t border-gray-200/40 sm:border-0 justify-end">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={(e) => {
                              e.stopPropagation();
                              const mappedSub: PracticeSubtopic = {
                                id: item.subtopicId,
                                title: item.title,
                                topicId: '',
                                subjectId: item.subject,
                              };
                              setScheduleInitialSubject(item.subject);
                              setScheduleInitialSubtopics([mappedSub]);
                              setIsScheduleModalOpen(true);
                            }}
                            title="Přidat procvičování do kalendáře"
                            className="rounded-xl font-bold text-xs h-10 sm:h-9 px-2.5 flex items-center justify-center gap-1 cursor-pointer bg-white border-gray-200 hover:border-brand-blue text-gray-700 shrink-0"
                          >
                            <Calendar size={13} className="text-brand-blue" />
                            {!hasPaidOrTeacherAccess && (
                              <span className="text-[8px] font-black uppercase text-amber-700 bg-amber-100 px-1 py-0.2 rounded">
                                PRO
                              </span>
                            )}
                          </Button>

                          {item.hasStudyMaterial && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={handleStudyClick}
                              title={isStudyLocked ? "Studium vyžaduje ProEdu Premium" : "Prostudovat látku"}
                              className={cn(
                                "flex-1 sm:flex-none rounded-xl font-bold text-xs h-10 sm:h-9 px-3 flex items-center justify-center gap-1.5 cursor-pointer bg-white min-w-[110px]",
                                isStudyLocked 
                                  ? "border-amber-300 hover:border-amber-400 text-amber-900" 
                                  : "border-gray-200 hover:border-black text-gray-700"
                              )}
                            >
                              {isStudyLocked ? (
                                <Lock size={12} className="text-amber-500" />
                              ) : (
                                <BookCyanIcon size={15} />
                              )}
                              <span>Studovat</span>
                              {isStudyLocked && (
                                <span className="text-[9px] font-black uppercase text-amber-700 bg-amber-100 px-1 py-0.5 rounded ml-0.5">
                                  PRO
                                </span>
                              )}
                            </Button>
                          )}

                          <Button
                            size="sm"
                            onClick={handlePracticeBtnClick}
                            className="flex-1 sm:flex-none rounded-xl bg-[#B9D8FC] hover:bg-[#A3CCFA] text-[#0F2942] font-black text-xs px-4 h-10 sm:h-9 flex items-center justify-center gap-1.5 transition-transform group-hover:scale-105 cursor-pointer shadow-2xs border border-blue-200/80 min-w-[110px]"
                          >
                            {isLockedForGuest ? (
                              <Lock size={12} className="text-[#0F2942]" />
                            ) : (
                              <Play size={11} className="fill-[#0F2942] text-[#0F2942]" />
                            )}
                            <span>{isLockedForGuest ? 'Odemknout' : 'Procvičit'}</span>
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* DYNAMIC GRID: Dotazy (Left) & Naplánovaná hodina (Right) */}
      {(() => {
        // Skrýt sekce "Odpověď od lektora" a "Naplánovaná hodina" pro nepřihlášené a Free uživatele
        if (!canViewTutorAndLessons) return null;

        // Pro učitele/admina zobrazovat sekci dotazů vždy (včetně prázdného stavu); pro studenta jen pokud má dotazy
        const hasInquiries = isTeacher 
          ? !loadingInquiries 
          : (!loadingInquiries && inquiries && inquiries.length > 0);

        const activeLessons = isTeacher
          ? liveLessons.filter(l => l.status === 'live' || l.status === 'scheduled')
          : liveLessons;
        const hasLessons = !loadingLessons && activeLessons && activeLessons.length > 0;

        if (!hasInquiries && !hasLessons) return null;

        const bothExist = hasInquiries && hasLessons;

        return (
          <div className={cn(
            bothExist 
              ? "grid grid-cols-1 xl:grid-cols-2 gap-8 items-start" 
              : "w-full"
          )}>
            {hasInquiries && (
              isTeacher ? (
                <TeacherInquiriesOverview
                  inquiries={inquiries}
                  onRefresh={loadInquiries}
                  onNavigateToTab={(tab) => navigate(`/teacher?tab=${tab}`)}
                />
              ) : (
                <StudentInquiriesSection
                  inquiries={inquiries}
                  onMarkAsRead={handleMarkAsRead}
                  onRefresh={loadInquiries}
                  formatDate={formatDate}
                />
              )
            )}

            {hasLessons && (
              isTeacher ? (
                <TeacherLessonsOverview
                  lessons={liveLessons}
                  onNavigateToTab={(tab) => navigate(`/teacher?tab=${tab}`)}
                />
              ) : (
                <StudentLiveLessonsSection
                  liveLessons={liveLessons}
                  todos={todos}
                  joinedLessonIds={joinedLessonIds}
                  syncingLessonId={syncingLessonId}
                  onJoinLesson={handleJoinLesson}
                  onSyncLesson={handleSyncLessonToCalendars}
                />
              )
            )}
          </div>
        );
      })()}

      {/* Paywall modal for non-premium study access */}
      <UnifiedPaywallModal
        isOpen={isPaywallOpen}
        onClose={() => setIsPaywallOpen(false)}
        type="premium"
      />

      {/* Modal pro naplánování procvičování do kalendáře */}
      <PracticeScheduleModal
        isOpen={isScheduleModalOpen}
        onClose={() => setIsScheduleModalOpen(false)}
        initialSubject={scheduleInitialSubject}
        initialSubtopics={scheduleInitialSubtopics}
        existingTodos={todos}
      />

      {/* Modal při vyčerpání všech denních žolíků a videí */}
      <DailyLimitExhaustedModal
        isOpen={isDailyLimitModalOpen}
        onClose={() => setIsDailyLimitModalOpen(false)}
        onOpenPaywall={() => {
          setIsDailyLimitModalOpen(false);
          setIsPaywallOpen(true);
        }}
        isGuest={isGuest}
        onOpenAuthModal={() => {
          setIsDailyLimitModalOpen(false);
          openAuthModal();
        }}
        primaryButtonText="Rozumím"
      />

      {/* Oslavný dialog po úspěšném návratu z platební brány Comgate */}
      <Dialog open={isPaymentSuccessModalOpen} onOpenChange={setIsPaymentSuccessModalOpen}>
        <DialogContent className="max-w-md max-h-[90dvh] overflow-y-auto p-5 sm:p-8 rounded-3xl text-center space-y-5 bg-white border border-amber-200 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto shadow-inner border border-emerald-100">
            <Sparkles size={32} className="text-amber-500 animate-pulse" />
          </div>

          <div className="space-y-2">
            <DialogTitle className="text-2xl font-black text-gray-800 tracking-tight">
              Vítej v ProEdu Premium! 🎉
            </DialogTitle>
            <DialogDescription className="text-sm text-gray-600 leading-relaxed">
              Tvá platba proběhla úspěšně a předplatné bylo aktivováno. Nyní máš plně odemčené všechny výhody balíčku ProEdu Premium:
            </DialogDescription>
          </div>

          <div className="p-4 rounded-2xl bg-[#FAF7F0] border border-amber-200/80 text-left text-xs space-y-2.5 text-gray-700">
            <div className="flex items-center gap-2 font-bold text-gray-900 pb-2 border-b border-amber-200/60">
              <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
              <span>Aktivní balíček: ProEdu Premium (99 Kč / měsíc)</span>
            </div>
            <ul className="space-y-1.5">
              {PREMIUM_BENEFITS.map((benefit) => (
                <li key={benefit.id} className="flex items-start gap-2 font-semibold text-gray-700">
                  <CheckCircle2
                    size={14}
                    className={`shrink-0 mt-0.5 ${benefit.highlighted ? 'text-amber-700' : 'text-emerald-600'}`}
                  />
                  <span>{benefit.label}</span>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-gray-500 pt-1 border-t border-amber-200/60">
              Potvrzení o platbě a daňový doklad jsme odeslali na tvůj e-mail. Předplatné můžeš kdykoliv spravovat v Nastavení profilu.
            </p>
          </div>

          <DialogFooter className="pt-2 sm:justify-center">
            <Button
              onClick={() => setIsPaymentSuccessModalOpen(false)}
              className="w-full sm:w-auto h-12 px-8 rounded-2xl bg-[#1E1B18] text-white font-bold hover:bg-black cursor-pointer shadow-md"
            >
              Pustit se do procvičování 🚀
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
