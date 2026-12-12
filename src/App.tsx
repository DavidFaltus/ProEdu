import * as React from 'react';
import { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { TimerProvider } from './context/TimerContext';
import { SidebarProvider, useSidebar } from './context/SidebarContext';
import { Toaster } from './components/ui/sonner';
import StudentSidebar from './components/StudentSidebar';
import AuthModal from './components/AuthModal';
import FloatingTimer from './components/FloatingTimer';
import BugReportButton from './components/common/BugReportButton';
import LiveLessonNotificationWatcher from './components/LiveLessonNotificationWatcher';
import ErrorBoundary from './components/ErrorBoundary';
import { Menu, X, LayoutDashboard, Bell, Lock, LogIn, ShieldCheck, ChevronRight } from 'lucide-react';
import { BrainPinkIcon, MaterialYellowIcon, BookCyanIcon, CapIcon, StarYellowIcon, JokerBlueIcon, SurveyBlueIcon } from './components/common/CustomIcon';
import { useNotifications } from './hooks/useNotifications';
import NotificationPopover from './components/NotificationPopover';
import { cn } from './lib/utils';
import { trackPageView, trackSectionClick } from './services/analyticsService';

import RouteSkeleton from './components/common/RouteSkeleton';

// Lazy-loaded Pages (Code-splitting for near-instant initial page loads)
const Login = React.lazy(() => import('./pages/Login'));
const ResetPassword = React.lazy(() => import('./pages/ResetPassword'));
const StudentDashboard = React.lazy(() => import('./pages/StudentDashboard'));
const TeacherDashboard = React.lazy(() => import('./pages/TeacherDashboard'));
const TestTaker = React.lazy(() => import('./pages/TestTaker'));
const TestReview = React.lazy(() => import('./pages/TestReview'));
const LearningSheets = React.lazy(() => import('./pages/LearningSheets'));
const Statistics = React.lazy(() => import('./pages/Statistics'));
const Practice = React.lazy(() => import('./pages/Practice'));
const Contact = React.lazy(() => import('./pages/Contact'));
const Courses = React.lazy(() => import('./pages/Courses'));
const CourseDetail = React.lazy(() => import('./pages/CourseDetail'));
const Garden = React.lazy(() => import('./pages/Garden'));
const TodoPage = React.lazy(() => import('./pages/TodoPage'));
const Settings = React.lazy(() => import('./pages/Settings'));
const StudyView = React.lazy(() => import('./pages/StudyView'));
const PracticeSession = React.lazy(() => import('./pages/PracticeSession'));
const CermatTestsHub = React.lazy(() => import('./pages/CermatTestsHub'));
const CermatTestRunner = React.lazy(() => import('./pages/CermatTestRunner'));
const CermatTestResult = React.lazy(() => import('./pages/CermatTestResult'));
const Terms = React.lazy(() => import('./pages/Terms'));
const PrivacyPolicy = React.lazy(() => import('./pages/PrivacyPolicy'));
const ShippingAndPayment = React.lazy(() => import('./pages/ShippingAndPayment'));
const RecurringPayments = React.lazy(() => import('./pages/RecurringPayments'));
const PaymentResult = React.lazy(() => import('./pages/PaymentResult'));

import Footer from './components/common/Footer';
import DevMonetizationToolbar from './components/common/DevMonetizationToolbar';
import { sanitizeSafeUrl } from './utils/svgUtils';

function PrivateRoute({ children, role }: { children: React.ReactNode; role?: 'student' | 'teacher' }) {
  const { user, profile, loading, isTeacher } = useAuth();

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[100dvh] gap-4 bg-[#FAF6EE]">
        <div className="w-12 h-12 border-4 border-[#1E1B18] border-t-transparent rounded-full animate-spin" />
        <p className="text-[#1E1B18] font-bold text-sm">Načítání...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (role && !profile) {
    return (
      <div className="flex flex-col items-center justify-center h-[100dvh] gap-4 bg-[#FAF6EE]">
        <div className="w-12 h-12 border-4 border-[#F5C400] border-t-transparent rounded-full animate-spin" />
        <p className="text-[#1E1B18] font-bold text-sm">Načítání profilu...</p>
      </div>
    );
  }

  if (role) {
    if (role === 'teacher' && !isTeacher) {
      return <Navigate to="/" replace />;
    }
    if (role === 'student' && isTeacher) {
      return <Navigate to="/teacher" replace />;
    }
  }

  return <>{children}</>;
}

function DashboardRedirect() {
  const { user, profile, loading, isTeacher } = useAuth();

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[100dvh] gap-4 bg-[#FAF6EE]">
        <div className="w-12 h-12 border-4 border-[#1E1B18] border-t-transparent rounded-full animate-spin" />
        <p className="text-[#1E1B18] font-bold text-sm">Přesměrování...</p>
      </div>
    );
  }

  if (!user || !profile) {
    return <Navigate to="/" replace />;
  }

  if (isTeacher) {
    return <Navigate to="/teacher" replace />;
  }

  return <Navigate to="/" replace />;
}

function AppContent() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isCollapsed: isSidebarCollapsed, setIsCollapsed: setSidebarCollapsed } = useSidebar();
  const location = useLocation();
  const { user, profile, loading, isPremium, isTeacher, jokers, openAuthModal } = useAuth();
  const { notifications, unreadCount, markAllAsRead } = useNotifications();
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const notificationBtnRef = React.useRef<HTMLButtonElement>(null);

  // Automatické měření zobrazení stránek při každé změně v React Routeru
  React.useEffect(() => {
    trackPageView(location.pathname + location.search);
  }, [location.pathname, location.search]);

  const handleToggleNotifications = async () => {
    const nextState = !isNotificationsOpen;
    setIsNotificationsOpen(nextState);
    if (nextState) {
      await markAllAsRead();
    }
  };

  const navItems = [
    {
      label: 'Domů',
      path: '/',
      icon: LayoutDashboard,
      active: location.pathname === '/' || location.pathname === '/student' || location.pathname === '/dashboard'
    },
    {
      label: 'Procvičování',
      path: '/practice',
      icon: BrainPinkIcon,
      active: location.pathname.startsWith('/practice')
    },
    {
      label: 'Testy',
      path: '/testy',
      icon: SurveyBlueIcon,
      active: location.pathname.startsWith('/testy')
    },
    {
      label: 'Materiály',
      path: '/learning',
      icon: location.pathname.startsWith('/learning') ? BookCyanIcon : MaterialYellowIcon,
      active: location.pathname.startsWith('/learning'),
      locked: !isPremium
    },
    {
      label: 'Statistiky',
      path: '/statistics',
      icon: StarYellowIcon,
      active: location.pathname.startsWith('/statistics') || location.pathname.startsWith('/statistiky'),
      locked: !isPremium
    },
    {
      label: 'Kurzy',
      path: '/courses',
      icon: CapIcon,
      active: location.pathname.startsWith('/courses')
    },
    ...(isTeacher ? [{
      label: 'Admin',
      path: '/teacher',
      icon: ShieldCheck,
      active: location.pathname.startsWith('/teacher')
    }] : [])
  ];

  return (
    <div className="min-h-[100dvh] bg-[#FAF6EE] text-[#1E1B18] font-sans flex flex-col md:flex-row overflow-hidden">
      {/* Desktop Sidebar (collapsible to 0px) */}
      {!isSidebarCollapsed && (
        <div className="hidden md:block shrink-0">
          <StudentSidebar onCollapse={() => setSidebarCollapsed(true)} />
        </div>
      )}

      {/* Floating Reopen Arrow when Desktop Sidebar is Hidden */}
      {isSidebarCollapsed && (
        <button
          type="button"
          onClick={() => setSidebarCollapsed(false)}
          title="Zobrazit boční menu"
          aria-label="Zobrazit boční menu"
          className="hidden md:inline-flex items-center justify-center fixed left-3 top-4 z-40 w-9 h-9 rounded-xl bg-white/95 hover:bg-[#F5C400] text-gray-600 hover:text-[#1E1B18] border border-gray-200/90 hover:border-[#C29B00] shadow-md backdrop-blur-sm transition-all cursor-pointer"
        >
          <ChevronRight size={18} />
        </button>
      )}

      {/* Mobile Top Bar */}
      <div className="md:hidden flex items-center justify-between px-3.5 sm:px-5 py-2.5 bg-white/95 backdrop-blur-md border-b border-gray-100 sticky top-0 z-40 h-14">
        <Link to="/" className="flex items-center gap-1.5 shrink-0">
          <img 
            src={`${import.meta.env.BASE_URL}photo/proeducator-logo.svg`} 
            alt="ProEducator" 
            className="h-9 sm:h-10 w-auto object-contain"
            referrerPolicy="no-referrer"
          />
        </Link>

        {/* Action icons right: Jokers, Notifications, Avatar / Login, Hamburger */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {user && profile ? (
            <>
              {!isPremium && (
                <div 
                  className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FAF7F0] border border-gray-200/70 text-[11px] font-bold text-gray-800"
                  title="Zbývající žolíky na dnešek"
                >
                  <JokerBlueIcon size={14} />
                  <span className="font-mono font-black">{jokers}</span>
                </div>
              )}

              {/* Mobile Notification Button */}
              <button
                ref={notificationBtnRef}
                onClick={handleToggleNotifications}
                className={cn(
                  "min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-all relative cursor-pointer",
                  isNotificationsOpen
                    ? "bg-[#F5C400] text-[#1E1B18]"
                    : unreadCount > 0 
                      ? "text-red-500 bg-red-50" 
                      : "text-gray-500 hover:bg-gray-100"
                )}
                aria-label="Upozornění"
              >
                <Bell size={18} />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 bg-red-500 text-white font-black text-[9px] w-4 h-4 rounded-full flex items-center justify-center animate-pulse">
                    {unreadCount}
                  </span>
                )}
              </button>

              {/* Notification Popover */}
              <NotificationPopover
                isOpen={isNotificationsOpen}
                onClose={() => setIsNotificationsOpen(false)}
                notifications={notifications}
                unreadCount={unreadCount}
                onMarkAllAsRead={markAllAsRead}
                triggerRef={notificationBtnRef}
              />

              {/* Mobile User Avatar */}
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl cursor-pointer"
                title={profile?.name || 'Profil'}
                aria-label={profile?.name || 'Profil'}
              >
                <span
                  className="w-8 h-8 rounded-full overflow-hidden border-2 border-[#F5C400] flex items-center justify-center text-sm shadow-xs"
                  style={{ backgroundColor: profile?.avatarBgColor || '#FEF3C7' }}
                >
                  {profile?.avatarEmoji ? (
                    <span>{profile.avatarEmoji}</span>
                  ) : sanitizeSafeUrl(profile?.photoURL) ? (
                    <img src={sanitizeSafeUrl(profile?.photoURL)!} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <CapIcon size={18} />
                  )}
                </span>
              </button>
            </>
          ) : loading ? (
            <div className="w-8 h-8 rounded-full bg-gray-200/70 animate-pulse border border-gray-200" />
          ) : (
            <button
              onClick={openAuthModal}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1E1B18] text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs"
            >
              <LogIn size={14} />
              <span>Přihlásit</span>
            </button>
          )}

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
            aria-label="Menu"
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer (Left or Full Slide-in) */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div 
            className="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl z-10 animate-in slide-in-from-left duration-200">
            <StudentSidebar 
              onNavigate={() => setMobileMenuOpen(false)} 
              className="w-full h-full border-r-0"
            />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-grow flex flex-col h-[calc(100dvh-56px)] md:h-[100dvh] overflow-y-auto relative overscroll-y-contain">
        <div
          className={cn(
            'flex-grow p-3.5 sm:p-5 md:p-8 lg:p-10 w-full mx-auto pb-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] md:pb-24 transition-[max-width,padding] duration-200',
            isSidebarCollapsed ? 'max-w-none md:pl-16 lg:pl-16' : 'max-w-[1600px]'
          )}
        >
          <React.Suspense fallback={<RouteSkeleton />}>
            <Routes>
              {/* Hlavní stránka = Nástěnka studenta */}
              <Route path="/" element={<StudentDashboard />} />
              <Route path="/student" element={<Navigate to="/" replace />} />
              <Route path="/student/dashboard" element={<StudentDashboard />} />
              <Route path="/dashboard" element={<DashboardRedirect />} />

              {/* Procvičování & Materiály & Výuka */}
              <Route path="/practice" element={<Practice />} />
              <Route path="/practice/session/:subtopicId" element={<PracticeSession />} />
              <Route path="/testy" element={<CermatTestsHub />} />
              <Route path="/testy/:testId" element={<CermatTestRunner />} />
              <Route path="/testy/:testId/vysledek" element={<CermatTestResult />} />
              <Route path="/learning" element={<LearningSheets />} />
              <Route path="/statistics" element={<Statistics />} />
              <Route path="/statistiky" element={<Navigate to="/statistics" replace />} />
              <Route path="/courses" element={<Courses />} />
              <Route path="/courses/:id" element={<CourseDetail />} />
              <Route path="/garden" element={<PrivateRoute role="student"><Garden /></PrivateRoute>} />
              <Route path="/todo" element={<PrivateRoute role="student"><TodoPage /></PrivateRoute>} />
              <Route path="/study/:subtopicId" element={<StudyView />} />
              <Route
                path="/test/:testId"
                element={
                  <PrivateRoute role="student">
                    <TestTaker />
                  </PrivateRoute>
                }
              />
              <Route
                path="/review/:testId"
                element={
                  <PrivateRoute role="student">
                    <TestReview />
                  </PrivateRoute>
                }
              />

              {/* Administrace pro učitele */}
              <Route
                path="/teacher"
                element={
                  <PrivateRoute role="teacher">
                    <TeacherDashboard />
                  </PrivateRoute>
                }
              />

              {/* Nastavení, Kontakt a Přihlášení */}
              <Route
                path="/settings"
                element={
                  <PrivateRoute>
                    <Settings />
                  </PrivateRoute>
                }
              />
              <Route path="/contact" element={<Contact />} />
              <Route path="/login" element={<Login />} />
              <Route path="/reset-password" element={<ResetPassword />} />

              {/* Návratové stránky z platební brány Comgate */}
              <Route path="/payment/success" element={<PaymentResult routeStatus="success" />} />
              <Route path="/payment/cancelled" element={<PaymentResult routeStatus="cancelled" />} />
              <Route path="/payment/pending" element={<PaymentResult routeStatus="pending" />} />

              {/* Právní dokumenty */}
              <Route path="/terms" element={<Terms />} />
              <Route path="/podminky" element={<Terms />} />
              <Route path="/doprava-a-platba" element={<ShippingAndPayment />} />
              <Route path="/pravidla-opakovanych-plateb" element={<RecurringPayments />} />
              <Route path="/opakovane-platby" element={<RecurringPayments />} />
              <Route path="/gdpr" element={<PrivacyPolicy />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />

              {/* 404 stránka s noindex (zabraňuje chybě Soft 404 v Google Search Console) */}
              <Route
                path="*"
                element={
                  <div className="max-w-xl mx-auto py-20 px-4 text-center space-y-5">
                    <div className="text-6xl font-playful text-[#B80053]">404</div>
                    <h1 className="text-2xl sm:text-3xl font-playful text-gray-800 tracking-tight">
                      Stránka nebyla nalezena
                    </h1>
                    <p className="text-sm text-gray-500 font-medium">
                      Odkaz, který jste otevřeli, neexistuje nebo byl přesunut.
                    </p>
                    <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                      <Link
                        to="/"
                        className="px-5 py-2.5 rounded-xl bg-[#F5C400] hover:bg-[#e0b300] text-[#1E1B18] font-black text-sm shadow-xs transition-all"
                      >
                        Přejít na hlavní stránku
                      </Link>
                      <Link
                        to="/practice"
                        className="px-5 py-2.5 rounded-xl bg-white hover:bg-gray-50 text-gray-700 font-bold text-sm border border-gray-200 shadow-2xs transition-all"
                      >
                        Procvičování
                      </Link>
                    </div>
                  </div>
                }
              />
            </Routes>
          </React.Suspense>
        </div>

        {!location.pathname.startsWith('/practice/session') && !/^\/testy\/[^/]+$/.test(location.pathname) && (
          <div className="pb-[calc(env(safe-area-inset-bottom,0px)+4.5rem)] md:pb-0">
            <Footer />
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200/80 px-1 py-1 pb-[calc(env(safe-area-inset-bottom,0px)+0.35rem)] flex items-center justify-around shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              to={item.path}
              onClick={() => trackSectionClick(`mobile_nav_${item.label}`, item.path)}
              className={cn(
                "flex-1 min-w-0 self-stretch flex flex-col items-center justify-start py-1 px-0.5 rounded-2xl transition-all relative select-none",
                item.active 
                  ? "text-[#1E1B18] font-black" 
                  : "text-gray-500 hover:text-gray-900 font-bold"
              )}
            >
              <div className={cn(
                "p-1.5 rounded-xl transition-all",
                item.active ? "bg-[#F5C400] text-[#1E1B18] shadow-xs" : ""
              )}>
                <Icon size={19} />
              </div>
              <span className="text-[8.5px] min-[410px]:text-[9.5px] tracking-[-0.02em] leading-[1.15] text-center mt-0.5 max-w-full line-clamp-2">
                {item.label}
              </span>
              {item.locked && (
                <Lock size={10} className="absolute top-1 right-1.5 text-amber-700" />
              )}
            </Link>
          );
        })}
      </nav>

      <FloatingTimer />
      <BugReportButton />
      <LiveLessonNotificationWatcher />
      {import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEV_TOOLBAR === 'true' && <DevMonetizationToolbar />}
      <AuthModal />
      <Toaster />
    </div>
  );
}

export default function App() {
  const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || undefined;

  return (
    <ErrorBoundary>
      <AuthProvider>
        <TimerProvider>
          <SidebarProvider>
            <Router basename={basename}>
              <AppContent />
            </Router>
          </SidebarProvider>
        </TimerProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
