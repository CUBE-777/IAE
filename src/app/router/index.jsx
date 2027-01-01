import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, Outlet, useLocation } from 'react-router-dom';
import Home from '../../pages/public/Home';
import ProtectedRoute from '../../components/admin/ProtectedRoute';
import RouteError from '../../components/common/RouteError';
import { ROLES_MEMBERS, ROLES_REQUESTS, ROLES_CONTENT_VIEW, ROLES_PROJECTS, ROLES_INTERNAL_FILES_VIEW, ROLES_BUDGET, ROLES_SUPER, ROLES_CERT_REVIEW, ROLES_MEMBER_SYSTEM } from '../../constants/roles';
import { GAMES_BASE_PATH } from '../../features/games/constants/games';
import PageLoader from '../../components/common/PageLoader';
import { useAdminPwa } from '../../hooks/useAdminPwa';

// Code splitting: الصفحة الرئيسية تبقى في الحزمة الأولى (أسرع ظهور)، وباقي الصفحات — خصوصًا
// لوحة الإدارة — تُحمَّل عند الطلب فقط، فلا يحمّل الزائر العادي كود الإدارة وقاموسها.
const AboutClub = lazy(() => import('../../pages/public/AboutClub'));
const Members = lazy(() => import('../../pages/public/Members'));
const Board = lazy(() => import('../../pages/public/Board'));
const Activity = lazy(() => import('../../pages/public/Activity'));
const Invitation = lazy(() => import('../../pages/public/Invitation'));
const PublicAnnouncements = lazy(() => import('../../pages/public/Announcements'));
const AnnouncementDetail = lazy(() => import('../../pages/public/AnnouncementDetail'));
const Projects = lazy(() => import('../../pages/public/Projects'));
const ProjectDetail = lazy(() => import('../../pages/public/ProjectDetail'));
const ThankYou = lazy(() => import('../../pages/public/ThankYou'));
const MembershipFormPage = lazy(() => import('../../pages/public/MembershipFormPage'));
const BoardProfileFormPage = lazy(() => import('../../pages/public/BoardProfileFormPage'));
const MemberLogin = lazy(() => import('../../pages/member/MemberLogin'));
const MemberActivate = lazy(() => import('../../pages/member/MemberActivate'));
const MemberHelp = lazy(() => import('../../pages/member/MemberHelp'));
const MemberLayout = lazy(() => import('../../layouts/MemberLayout'));
const MemberHome = lazy(() => import('../../pages/member/MemberHome'));
const MemberCard = lazy(() => import('../../pages/member/MemberCard'));
const MemberBoardCard = lazy(() => import('../../pages/member/MemberBoardCard'));
const MemberIdCard = lazy(() => import('../../pages/member/MemberIdCard'));
const MemberSecurity = lazy(() => import('../../pages/member/MemberSecurity'));
const MemberAnnouncements = lazy(() => import('../../pages/member/MemberAnnouncements'));
const MemberCertificates = lazy(() => import('../../pages/member/MemberCertificates'));
// وحدة IAE Games (المرحلة 1): مستقلة في src/features/games وتُحمَّل عند الطلب؛ الحارس داخل GamesLayout
const GamesLayout = lazy(() => import('../../features/games/layout/GamesLayout'));
const GamesHome = lazy(() => import('../../features/games/pages/GamesHome'));
const GameDetails = lazy(() => import('../../features/games/pages/GameDetails'));
const ChallengePlay = lazy(() => import('../../features/games/pages/ChallengePlay'));
const LearningPaths = lazy(() => import('../../features/games/pages/LearningPaths'));
const LearningTrack = lazy(() => import('../../features/games/pages/LearningTrack'));
const LearningStage = lazy(() => import('../../features/games/pages/LearningStage'));
const PlayerProfile = lazy(() => import('../../features/games/pages/PlayerProfile'));
const GamesLeaderboard = lazy(() => import('../../features/games/pages/Leaderboard'));
const VerifyCard = lazy(() => import('../../pages/public/VerifyCard'));
const VerifyCertificate = lazy(() => import('../../pages/public/VerifyCertificate'));
const NotFound = lazy(() => import('../../pages/public/NotFound'));
const Login = lazy(() => import('../../pages/admin/Login'));
const Dashboard = lazy(() => import('../../pages/admin/Dashboard'));
const Requests = lazy(() => import('../../pages/admin/Requests'));
const AdminMembers = lazy(() => import('../../pages/admin/Members'));
const MembershipCards = lazy(() => import('../../pages/admin/MembershipCards'));
const PeopleCards = lazy(() => import('../../pages/admin/PeopleCards'));
const AdminBoard = lazy(() => import('../../pages/admin/Board'));
const BoardBadges = lazy(() => import('../../pages/admin/BoardBadges'));
const VerifyBoard = lazy(() => import('../../pages/public/VerifyBoard'));
const Activities = lazy(() => import('../../pages/admin/Activities'));
const AdminProjects = lazy(() => import('../../pages/admin/Projects'));
const InternalFiles = lazy(() => import('../../pages/admin/InternalFiles'));
const Gallery = lazy(() => import('../../pages/admin/Gallery'));
const AdminAnnouncements = lazy(() => import('../../pages/admin/Announcements'));
const Content = lazy(() => import('../../pages/admin/Content'));
const AdminUsers = lazy(() => import('../../pages/admin/AdminUsers'));
const Audit = lazy(() => import('../../pages/admin/Audit'));
const Settings = lazy(() => import('../../pages/admin/Settings'));
// لوحة إدارة الألعاب (المرحلة 3): super_admin/developer فقط في الواجهة، والحدّ الفعلي RLS/RPC عبر can_manage_games() (0052)
const GamesAdmin = lazy(() => import('../../features/games/admin/pages/GamesAdmin'));
const Documents = lazy(() => import('../../pages/admin/Documents'));
const Budget = lazy(() => import('../../pages/admin/Budget'));
const Security = lazy(() => import('../../pages/admin/Security'));
const Certificates = lazy(() => import('../../pages/admin/Certificates'));
const CertificateDesigner = lazy(() => import('../../pages/admin/CertificateDesigner'));
const Privacy = lazy(() => import('../../pages/public/Privacy'));

/**
 * src/app/router/index.jsx
 * راوتر الموقع العام (Phase 5، مكتمل) + راوتر لوحة الإدارة (Phase 6–7، مكتمل).
 * كل مسار /admin/* محمي بـ ProtectedRoute (يطابق سلوك Auth.requireAuth(roles)
 * الأصلي).
 * ملاحظة: activity.html?id=slug أصبحت /activity/:slug (مسار نظيف بدل query
 * string) — سلوك مطابق وظيفيًا، وأفضل لـ SEO والمشاركة.
 */
function protectedAdmin(roles, element) {
  return <ProtectedRoute roles={roles}>{element}</ProtectedRoute>;
}

// Suspense واحد يغلّف كل الصفحات المحمّلة عند الطلب. فشل تحميل جزء (بعد نشر جديد) يلتقطه RouteError.
function RootLayout() {
  // تطبيق PWA مستقل للإدارة: manifest وservice worker خاصان بمسارات /admin/ فقط
  const { pathname } = useLocation();
  useAdminPwa(pathname.startsWith('/admin'));
  return (
    <Suspense fallback={<PageLoader />}>
      <Outlet />
    </Suspense>
  );
}

export const router = createBrowserRouter([
  // مسار بلا مسار فعلي يغلّف الكل ليلتقط RouteError أي خطأ عرض (الخطأ في مسار فرعي يظهر هنا)
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/a-propos', element: <AboutClub /> },
      { path: '/members', element: <Members /> },
      { path: '/board', element: <Board /> },
      { path: '/activity/:slug', element: <Activity /> },
      { path: '/announcements', element: <PublicAnnouncements /> },
      { path: '/announcement/:slug', element: <AnnouncementDetail /> },
      // مرادف لنفس الصفحة (يتبع الصيغة الجمعية أيضًا) — بدون إعادة توجيه حتى يعمل أي رابط مشارَك
      { path: '/announcements/:slug', element: <AnnouncementDetail /> },
      { path: '/projects', element: <Projects /> },
      { path: '/projects/:slug', element: <ProjectDetail /> },
      { path: '/thank-you', element: <ThankYou /> },
      { path: '/privacy', element: <Privacy /> },
      // رابط شخصي لنموذج الانخراط (رمز غير قابل للتخمين) — صفحة غير مفهرسة
      { path: '/membership-form/:token', element: <MembershipFormPage /> },
      // رابط شخصي لعضو المكتب ليملأ ملفه العام بنفسه (migration 0031) — صفحة غير مفهرسة
      { path: '/board-profile/:token', element: <BoardProfileFormPage /> },

      // صفحة التحقق العامة من بطاقة العضوية الرقمية (0040): يفتحها من يمسح الرمز بكاميرا الهاتف — غير مفهرسة وبلا تخزين
      { path: '/verify/:token', element: <VerifyCard /> },
      // التحقق العام من الشهادات (QR الشهادة): مسار مستقل تمامًا عن /verify/:token — غير مفهرس وبلا تخزين للرمز
      // التحقق العام من شارة عضو المكتب
      { path: '/verify-board/:id', element: <VerifyBoard /> },
      { path: '/verify-certificate/:token', element: <VerifyCertificate /> },

      // فضاء المنخرطين (المرحلة 4): دخول وتفعيل عامّان، وما بعدهما خلف حارس حساب العضو (MemberLayout). كلها غير مفهرسة
      { path: '/member/login', element: <MemberLogin /> },
      { path: '/member/activate/:token', element: <MemberActivate /> },
      { path: '/member/help', element: <MemberHelp /> },
      {
        path: '/member',
        element: <MemberLayout />,
        children: [
          { index: true, element: <MemberHome /> },
          { path: 'card', element: <MemberCard /> },
          { path: 'board-card', element: <MemberBoardCard /> },
          { path: 'id', element: <MemberIdCard /> },
          { path: 'announcements', element: <MemberAnnouncements /> },
          { path: 'certificates', element: <MemberCertificates /> },
          { path: 'security', element: <MemberSecurity /> },
        ],
      },

      // IAE Games: كل ما تحت /games خلف GamesGuard (get_games_access) داخل GamesLayout. غير مفهرس
      {
        path: GAMES_BASE_PATH,
        element: <GamesLayout />,
        children: [
          { index: true, element: <GamesHome /> },
          { path: 'g/:slug', element: <GameDetails /> },
          { path: 'c/:challengeId', element: <ChallengePlay /> },
          { path: 'paths', element: <LearningPaths /> },
          { path: 'paths/:trackId', element: <LearningTrack /> },
          { path: 'stages/:stageId', element: <LearningStage /> },
          { path: 'profile', element: <PlayerProfile /> },
          { path: 'leaderboard', element: <GamesLeaderboard /> },
        ],
      },

      // /admin (بلا لاحقة) كان يعرض 404؛ المدخل الوحيد للوحة هو /admin/login (وهو يحوّل المسجَّل إلى اللوحة)
      { path: '/admin', element: <Navigate to="/admin/login" replace /> },
      { path: '/admin/login', element: <Login /> },
      { path: '/admin/dashboard', element: protectedAdmin([], <Dashboard />) },
      { path: '/admin/members', element: protectedAdmin(ROLES_MEMBERS, <AdminMembers />) },
      // بطاقات العضوية المطبوعة (0069): الحدّ الفعلي can_manage_member_system() داخل الدوال
      { path: '/admin/membership-cards', element: protectedAdmin(ROLES_MEMBER_SYSTEM, <MembershipCards />) },
      { path: '/admin/requests', element: protectedAdmin(ROLES_REQUESTS, <Requests />) },
      { path: '/admin/people-cards', element: protectedAdmin(ROLES_CONTENT_VIEW, <PeopleCards />) },
      { path: '/admin/board', element: protectedAdmin(ROLES_CONTENT_VIEW, <AdminBoard />) },
      { path: '/admin/board/badges', element: protectedAdmin(ROLES_CONTENT_VIEW, <BoardBadges />) },
      { path: '/admin/activities', element: protectedAdmin(ROLES_CONTENT_VIEW, <Activities />) },
      { path: '/admin/projects', element: protectedAdmin(ROLES_PROJECTS, <AdminProjects />) },
      { path: '/admin/gallery', element: protectedAdmin(ROLES_CONTENT_VIEW, <Gallery />) },
      { path: '/admin/announcements', element: protectedAdmin(ROLES_CONTENT_VIEW, <AdminAnnouncements />) },
      { path: '/admin/content', element: protectedAdmin(ROLES_CONTENT_VIEW, <Content />) },
      // مركز الوثائق: متاح لكل مسؤول، وكل نوع وثيقة محكوم بدوره (constants/documents.js) ثم RLS
      { path: '/admin/documents', element: protectedAdmin([], <Documents />) },
      { path: '/admin/internal-files', element: protectedAdmin(ROLES_INTERNAL_FILES_VIEW, <InternalFiles />) },
      { path: '/admin/budget', element: protectedAdmin(ROLES_BUDGET, <Budget />) },
      { path: '/admin/admins', element: protectedAdmin(ROLES_SUPER, <AdminUsers />) },
      { path: '/admin/audit', element: protectedAdmin(ROLES_SUPER, <Audit />) },
      { path: '/admin/certificates', element: protectedAdmin(ROLES_CERT_REVIEW, <Certificates />) },
      // محرر القوالب: الحفظ عبر certificate_save_template المقصورة على can_admin_certificates() = developer/super_admin
      { path: '/admin/certificates/designer', element: protectedAdmin(ROLES_SUPER, <CertificateDesigner />) },
      { path: '/admin/security', element: protectedAdmin([], <Security />) },
      { path: '/admin/settings', element: protectedAdmin(ROLES_SUPER, <Settings />) },
      { path: '/admin/games', element: protectedAdmin(ROLES_SUPER, <GamesAdmin />) },

      // Phase 28 — Fallback 404: أي مسار غير معرّف أعلاه (عام أو إداري) يعرض صفحة
      // 404 احترافية بدل شاشة بيضاء فارغة أو خطأ React Router.
      { path: '*', element: <NotFound /> },
    ],
  },
  {
    path: '/invite/:token',
    element: <Suspense fallback={<PageLoader />}><Invitation /></Suspense>,
    errorElement: <RouteError />,
  },
]);

