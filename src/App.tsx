import { lazy, Suspense, useState, useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { MiniPayAuthWrapper } from "@/components/MiniPayAuthWrapper";
import { DeferredManagers } from "@/components/DeferredManagers";
import GlobalErrorHandler from "@/components/GlobalErrorHandler";
import { useAppState } from "@/hooks/useAppState";
import { WebRTCProvider } from "@/contexts/WebRTCContext";
import { AuthProvider, useAuthContext as useAuth } from "@/contexts/AuthContext";
import { UserModeProvider } from "@/hooks/useUserMode";
import AuthRedirectHandler from "@/components/AuthRedirectHandler";
import RouteCanonical from "@/components/RouteCanonical";
import GlobalDepositPrompt from "@/components/GlobalDepositPrompt";
import SeasonalExperience from "@/components/SeasonalExperience";
import ErrorBoundary from "@/components/ErrorBoundary";
import { detectMiniPaySync } from "@/lib/minipay";
import { useOneSignalPush } from "@/hooks/useOneSignalPush";
import { trackAmplitudeEvent } from "@/lib/amplitude";

import { lazyWithRetry } from "@/utils/chunkErrorHandler";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

// Loading fallback with progressive messaging - tolerant of slow mobile networks
const PageLoader = () => {
  const [stage, setStage] = useState<'loading' | 'slow' | 'timedOut'>('loading');

  useEffect(() => {
    // After 8s, show a friendlier "still loading" hint (no reload button yet)
    const slowTimer = setTimeout(() => setStage('slow'), 8_000);
    // Only show reload option after 20s — slow 3G mobile users need more patience
    const timeoutTimer = setTimeout(() => setStage('timedOut'), 20_000);
    return () => {
      clearTimeout(slowTimer);
      clearTimeout(timeoutTimer);
    };
  }, []);

  if (stage === 'timedOut') {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="text-center max-w-xs space-y-4 p-4">
          <p className="text-sm text-muted-foreground">
            Slow connection detected. You can keep waiting or try reloading.
          </p>
          <Button onClick={() => window.location.reload()} size="sm" variant="outline">
            <RefreshCw className="h-4 w-4 mr-2" />
            Reload
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-background">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-muted-foreground">
          {stage === 'slow' ? 'Still loading, please wait…' : 'Loading...'}
        </p>
      </div>
    </div>
  );
};

const RootRedirect = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return <PageLoader />;
  }

  // A signed-in visitor (for example, returning from Google sign-in) goes straight to /home.
  // Never leave them on a spinner waiting for another component to redirect them.
  return user ? <Navigate to="/home" replace /> : <Index />;
};

// ===== LAZY LOADED PAGES WITH CHUNK ERROR RECOVERY =====
// Auth pages (small, load fast)
const Welcome = lazy(lazyWithRetry(() => import("./pages/Welcome")));
const Login = lazy(lazyWithRetry(() => import("./pages/Login")));
const SignUp = lazy(lazyWithRetry(() => import("./pages/SignUp")));
const PartnerJoin = lazy(lazyWithRetry(() => import("./pages/PartnerJoin")));
const PartnerPortal = lazy(lazyWithRetry(() => import("./pages/PartnerPortal")));
const ForgotPassword = lazy(lazyWithRetry(() => import("./pages/ForgotPassword")));
const ResetPassword = lazy(lazyWithRetry(() => import("./pages/ResetPassword")));
const Onboarding = lazy(lazyWithRetry(() => import("./pages/Onboarding")));
const DebugPage = lazy(lazyWithRetry(() => import("./pages/Debug")));
const McpTest = lazy(lazyWithRetry(() => import("./pages/McpTest")));

// Core pages
const Index = lazy(lazyWithRetry(() => import("./pages/Index")));
const MainFeed = lazy(lazyWithRetry(() => import("./pages/MainFeed")));
const Profile = lazy(lazyWithRetry(() => import("./pages/Profile")));
const Search = lazy(lazyWithRetry(() => import("./pages/Search")));
const Settings = lazy(lazyWithRetry(() => import("./pages/Settings")));
const PhysicalWorkSafetyDashboard = lazy(lazyWithRetry(() => import("./pages/PhysicalWorkSafetyDashboard")));
const SetupPin = lazy(lazyWithRetry(() => import("./pages/SetupPin")));
const ActivityLog = lazy(lazyWithRetry(() => import("./pages/ActivityLog")));
const Dashboard = lazy(lazyWithRetry(() => import("./pages/Dashboard")));
const PromoteServices = lazy(lazyWithRetry(() => import("./pages/PromoteServices")));
const MyPromotions = lazy(lazyWithRetry(() => import("./pages/MyPromotions")));
const ClientDashboard = lazy(lazyWithRetry(() => import("./pages/ClientDashboard")));
const Analytics = lazy(lazyWithRetry(() => import("./pages/Analytics")));
const Notifications = lazy(lazyWithRetry(() => import("./pages/Notifications")));
const VerifyIdentity = lazy(lazyWithRetry(() => import("./pages/VerifyIdentity")));
const Home = lazy(lazyWithRetry(() => import("./pages/Home")));
const Work = lazy(lazyWithRetry(() => import("./pages/Work")));
const Inbox = lazy(lazyWithRetry(() => import("./pages/Inbox")));
const Me = lazy(lazyWithRetry(() => import("./pages/Me")));
const Bookmarks = lazy(lazyWithRetry(() => import("./pages/Bookmarks")));
const BlogIndex = lazy(lazyWithRetry(() => import("./pages/BlogIndex")));
const BlogPost = lazy(lazyWithRetry(() => import("./pages/BlogPost")));
const MultilingualBlog = lazy(lazyWithRetry(() => import("./pages/MultilingualBlog")));
const GooglePlaySecurityNotice = lazy(lazyWithRetry(() => import("./pages/GooglePlaySecurityNotice")));

// Jobs & Gigs
const PostJob = lazy(lazyWithRetry(() => import("./pages/PostJob")));
const PostGig = lazy(lazyWithRetry(() => import("./pages/PostGig")));
const ScanCode = lazy(lazyWithRetry(() => import("./pages/ScanCode")));
const Jobs = lazy(lazyWithRetry(() => import("./pages/Jobs")));
const JobsEnhanced = lazy(lazyWithRetry(() => import("./pages/JobsEnhanced")));
const JobDetail = lazy(lazyWithRetry(() => import("./pages/JobDetail")));
const MyGigs = lazy(lazyWithRetry(() => import("./pages/MyGigs")));
const EditGig = lazy(lazyWithRetry(() => import("./pages/EditGig")));

// Experts
const Experts = lazy(lazyWithRetry(() => import("./pages/Experts")));
const ExpertProfile = lazy(lazyWithRetry(() => import("./pages/ExpertProfile")));
const ExpertApplication = lazy(lazyWithRetry(() => import("./pages/ExpertApplication")));
const ExpertClass = lazy(lazyWithRetry(() => import("./pages/ExpertClass")));
const ExpertClassLanding = lazy(lazyWithRetry(() => import("./pages/ExpertClassLanding")));
const ClassRoom = lazy(lazyWithRetry(() => import("./pages/ClassRoom")));

// Chat & Communication
const Chat = lazy(lazyWithRetry(() => import('./pages/Chat')));
const ChatPage = lazy(lazyWithRetry(() => import("./pages/ChatPage")));
const CallHistoryPage = lazy(lazyWithRetry(() => import("./pages/CallHistoryPage")));
const GroupChat = lazy(lazyWithRetry(() => import("./pages/GroupChat")));
const Connections = lazy(lazyWithRetry(() => import("./pages/Connections")));

// Earn & Games
const EnhancedEarn = lazy(lazyWithRetry(() => import("./pages/EnhancedEarn")));
const PaymentsEscrowHub = lazy(lazyWithRetry(() => import("./pages/PaymentsEscrowHub")));
const Referrals = lazy(lazyWithRetry(() => import("./pages/Referrals").then(m => ({ default: m.Referrals }))));
const ReferralTasks = lazy(lazyWithRetry(() => import("./pages/ReferralTasks")));
const SpinWheelGame = lazy(lazyWithRetry(() => import("./components/SpinWheelGame")));

// Commerce
const DigitalProducts = lazy(lazyWithRetry(() => import("./pages/DigitalProducts")));
const PublicDigitalProducts = lazy(lazyWithRetry(() => import("./pages/PublicDigitalProducts")));
const Marketplace = lazy(lazyWithRetry(() => import("./pages/Marketplace")));
const MarketplaceManage = lazy(lazyWithRetry(() => import("./pages/MarketplaceManage")));
const MarketplaceOrders = lazy(lazyWithRetry(() => import("./pages/MarketplaceOrders")));
const MarketplaceAdmin = lazy(lazyWithRetry(() => import("./pages/MarketplaceAdmin")));
const ProductDetail = lazy(lazyWithRetry(() => import("./pages/ProductDetail")));
const Courses = lazy(lazyWithRetry(() => import("./pages/Courses")));
const CoursesLanding = lazy(lazyWithRetry(() => import("./pages/CoursesLanding")));
const CourseDetail = lazy(lazyWithRetry(() => import("./pages/CourseDetail")));
const Orders = lazy(lazyWithRetry(() => import("./pages/Orders")));
const OrderDetail = lazy(lazyWithRetry(() => import("./pages/OrderDetail")));

// Finance
const Donations = lazy(lazyWithRetry(() => import("./pages/Donations")));
const PaymentSuccess = lazy(lazyWithRetry(() => import("./pages/PaymentSuccess")));
const PaymentFailed = lazy(lazyWithRetry(() => import("./pages/PaymentFailed")));

// Learn
const Learn = lazy(lazyWithRetry(() => import("./pages/Learn")));
const LearnCourse = lazy(lazyWithRetry(() => import("./pages/LearnCourse")));
const Leaderboard = lazy(lazyWithRetry(() => import("./pages/Leaderboard")));
const CertificateView = lazy(lazyWithRetry(() => import("./pages/CertificateView")));
const VerifyCertificate = lazy(lazyWithRetry(() => import("./pages/VerifyCertificate")));

// Contests & Work
const Contests = lazy(lazyWithRetry(() => import("./pages/Contests")));
const ContestDetail = lazy(lazyWithRetry(() => import("./pages/ContestDetail")));
const WorkRooms = lazy(lazyWithRetry(() => import("./pages/WorkRooms")));
const WorkRoomDetail = lazy(lazyWithRetry(() => import("./pages/WorkRoomDetail")));
const WorkDiary = lazy(lazyWithRetry(() => import("./pages/WorkDiary")));

// Admin & Developer
const EnhancedAdminDashboard = lazy(lazyWithRetry(() => import("./pages/EnhancedAdminDashboard")));
const AdminExpertApplications = lazy(lazyWithRetry(() => import("./pages/AdminExpertApplications")));
const DeveloperPortal = lazy(lazyWithRetry(() => import("./pages/DeveloperPortal")));
const DeveloperDocs = lazy(lazyWithRetry(() => import("./pages/DeveloperDocs")));
const MiniAppsMarketplace = lazy(lazyWithRetry(() => import("./pages/MiniAppsMarketplace")));

// Public SEO pages
const PublicExpert = lazy(lazyWithRetry(() => import("./pages/PublicExpert")));
const PublicGig = lazy(lazyWithRetry(() => import("./pages/PublicGig")));
const PublicJob = lazy(lazyWithRetry(() => import("./pages/PublicJob")));
const PublicCourse = lazy(lazyWithRetry(() => import("./pages/PublicCourse")));
const PublicGigs = lazy(lazyWithRetry(() => import("./pages/PublicGigs")));
const PublicExperts = lazy(lazyWithRetry(() => import("./pages/PublicExperts")));
const PublicUser = lazy(lazyWithRetry(() => import("./pages/PublicUser")));
const PublicProfile = lazy(lazyWithRetry(() => import("./pages/PublicProfile")));
const PublicJobs = lazy(lazyWithRetry(() => import("./pages/PublicJobs")));
const PublicDailyJobs = lazy(lazyWithRetry(() => import("./pages/PublicDailyJobs")));
const Sitemap = lazy(lazyWithRetry(() => import("./pages/Sitemap")));
const RampSession = lazy(lazyWithRetry(() => import("./pages/RampSession")));
const ChargeSession = lazy(lazyWithRetry(() => import("./pages/ChargeSession")));
const PayLink = lazy(lazyWithRetry(() => import("./pages/PayLink")));
const EscrowPaymentLinkPage = lazy(lazyWithRetry(() => import("./pages/EscrowPaymentLinkPage")));
const HireContractDetail = lazy(lazyWithRetry(() => import("./pages/HireContractDetail")));
const InstallApp = lazy(lazyWithRetry(() => import("./pages/InstallApp")));

// Static pages
const FAQ = lazy(lazyWithRetry(() => import("./pages/FAQ")));
const HelpCenter = lazy(lazyWithRetry(() => import("./pages/HelpCenter")));
const ServiceRequestPage = lazy(lazyWithRetry(() => import("./pages/ServiceRequestPage")));
const TermsConditions = lazy(lazyWithRetry(() => import("./pages/TermsConditions")));
const PrivacyPolicy = lazy(lazyWithRetry(() => import("./pages/PrivacyPolicy")));
const AccountDeletion = lazy(lazyWithRetry(() => import("./pages/AccountDeletion")));
const Premium = lazy(lazyWithRetry(() => import("./pages/Premium")));
const RefundPolicy = lazy(lazyWithRetry(() => import("./pages/RefundPolicy")));
const Utilities = lazy(lazyWithRetry(() => import("./pages/Utilities")));
const NotFound = lazy(lazyWithRetry(() => import("./pages/NotFound")));

// Lazy load heavy components
const SmartAIAssistant = lazy(lazyWithRetry(() => import("@/components/SmartAIAssistant")));

// SYNC detection at module load
const isMiniPayEnv = detectMiniPaySync().isMiniPay;


const AnalyticsRouteTracker = () => {
  const location = useLocation();

  useEffect(() => {
    // Track route changes only; never attach query strings or user-entered content.
    trackAmplitudeEvent('page_viewed', { path: location.pathname });
  }, [location.pathname]);

  return null;
};

const OneSignalInitializer = () => {
  useOneSignalPush();
  return null;
};

const AppStateManager = () => {
  useAppState();
  return null;
};

const App = () => (
  <ErrorBoundary>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <GlobalErrorHandler />
      <BrowserRouter>
        <AuthProvider>
          <UserModeProvider>
          <WebRTCProvider>
            {/* Login owns the MFA challenge and profile-aware login redirect. */}
            {!isMiniPayEnv && <AuthRedirectHandler />}
            <MiniPayAuthWrapper>
              <RouteCanonical />
              <GlobalDepositPrompt />
              <SeasonalExperience />
              {!isMiniPayEnv && <AppStateManager />}
              {!isMiniPayEnv && <OneSignalInitializer />}
              
              {!isMiniPayEnv && <DeferredManagers />}
              <Suspense fallback={<PageLoader />}>
                <Routes>
                {/* PUBLIC SEO PAGES */}
                <Route path="/p/expert/:userId" element={<PublicExpert />} />
                <Route path="/p/gig/:gigId/:slug?" element={<PublicGig />} />
                <Route path="/p/job/:jobId" element={<PublicJob />} />
                <Route path="/p/course/:courseId" element={<PublicCourse />} />
                <Route path="/p/campaign/*" element={<Navigate to="/feed" replace />} />
                <Route path="/p/gigs" element={<PublicGigs />} />
                <Route path="/p/experts" element={<PublicExperts />} />
                <Route path="/p/jobs" element={<PublicJobs />} />
                <Route path="/daily-jobs" element={<PublicDailyJobs />} />
                {/* Signed-in marketplace routes; public SEO pages stay under /p/* */}
                <Route path="/gigs" element={<ProtectedRoute><Jobs /></ProtectedRoute>} />
                <Route path="/jobs" element={<ProtectedRoute><Jobs /></ProtectedRoute>} />
                <Route path="/experts" element={<ProtectedRoute><Experts /></ProtectedRoute>} />
                <Route path="/u/:username" element={<PublicUser />} />
                <Route path="/p/profile/:userId" element={<PublicProfile />} />
                <Route path="/profile/:userId" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                <Route path="/blog" element={<BlogIndex />} />
                <Route path="/blog/languages" element={<MultilingualBlog />} />
                <Route path="/blog/languages/:language/:slug" element={<MultilingualBlog />} />
                <Route path="/blog/:slug" element={<BlogPost />} />
                <Route path="/security/google-play-notice" element={<GooglePlaySecurityNotice />} />
                
                {/* Short URL aliases */}
                <Route path="/gig/:gigId/:slug?" element={<PublicGig />} />
                <Route path="/job/:jobId" element={<PublicJob />} />
                <Route path="/expert/:userId" element={<PublicExpert />} />
                <Route path="/course/:courseId" element={<PublicCourse />} />
                <Route path="/campaign/*" element={<Navigate to="/feed" replace />} />
                <Route path="/sitemap.xml" element={<Sitemap />} />
                <Route path="/sitemap" element={<Sitemap />} />
                <Route path="/debug" element={<DebugPage />} />
                <Route path="/ramp/:sessionId" element={<RampSession />} />
                <Route path="/charge/:sessionId" element={<ChargeSession />} />
                
                {/* Public pages */}
                <Route path="/" element={<RootRedirect />} />
                <Route path="/index" element={<Index />} />
                <Route path="/index.html" element={<Index />} />
                <Route path="/install" element={<InstallApp />} />
                <Route path="/welcome" element={<Welcome />} />
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<SignUp />} />
                <Route path="/join/:slug" element={<PartnerJoin />} />
                <Route path="/partner/:slug" element={<PartnerPortal />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/fundraising/*" element={<Navigate to="/feed" replace />} />
                <Route path="/mcp-test" element={<McpTest />} />
                <Route path="/faq" element={<FAQ />} />
                <Route path="/help" element={<HelpCenter />} />
                <Route path="/request-a-service" element={<ServiceRequestPage />} />
                <Route path="/terms-conditions" element={<TermsConditions />} />
                <Route path="/privacy-policy" element={<PrivacyPolicy />} />
                <Route path="/account-deletion" element={<AccountDeletion />} />
                <Route path="/data-deletion" element={<AccountDeletion />} />
                <Route path="/delete-account" element={<AccountDeletion />} />
                <Route path="/refund-policy" element={<RefundPolicy />} />
                <Route path="/utilities" element={<Utilities />} />
                <Route path="/bills" element={<Utilities />} />
                <Route path="/developers" element={<DeveloperDocs />} />
                <Route path="/verify-certificate/:certificateId" element={<VerifyCertificate />} />
                <Route path="/payment-success" element={<PaymentSuccess />} />
                <Route path="/payment-failed" element={<PaymentFailed />} />
                <Route path="/pay/u/:userId" element={<PayLink />} />
                <Route path="/pay/req/:shortCode" element={<PayLink />} />
                <Route path="/escrow/pay/:shortCode" element={<EscrowPaymentLinkPage />} />
                <Route path="/premium" element={<Premium />} />
                <Route path="/upgrade" element={<Premium />} />
                
                {/* Protected routes */}
                <Route path="/onboarding" element={<ProtectedRoute><Onboarding /></ProtectedRoute>} />
                <Route path="/verify-identity" element={<ProtectedRoute><VerifyIdentity /></ProtectedRoute>} />
                <Route path="/home" element={<ProtectedRoute><Home /></ProtectedRoute>} />
                <Route path="/work" element={<ProtectedRoute><Work /></ProtectedRoute>} />
                <Route path="/inbox" element={<ProtectedRoute><Inbox /></ProtectedRoute>} />
                <Route path="/me" element={<ProtectedRoute><Me /></ProtectedRoute>} />
                <Route path="/feed" element={<ProtectedRoute><MainFeed /></ProtectedRoute>} />
                <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                <Route path="/expert-application" element={<ProtectedRoute><ExpertApplication /></ProtectedRoute>} />
                <Route path="/admin/expert-applications" element={<ProtectedRoute><AdminExpertApplications /></ProtectedRoute>} />
                <Route path="/admin/dashboard" element={<ProtectedRoute><EnhancedAdminDashboard /></ProtectedRoute>} />
                <Route path="/developer" element={<DeveloperPortal />} />
                <Route path="/mini-apps" element={<ProtectedRoute><MiniAppsMarketplace /></ProtectedRoute>} />
                <Route path="/search" element={<ProtectedRoute><Search /></ProtectedRoute>} />
                <Route path="/post-job" element={<ProtectedRoute><PostJob /></ProtectedRoute>} />
                <Route path="/post-gig" element={<ProtectedRoute><PostGig /></ProtectedRoute>} />
                <Route path="/scan" element={<ProtectedRoute><ScanCode /></ProtectedRoute>} />
                <Route path="/expert-verification" element={<Navigate to="/expert-application" replace />} />
                <Route path="/expert-class" element={<ExpertClassLanding />} />
                <Route path="/expert-class/manage" element={<ProtectedRoute><ExpertClass /></ProtectedRoute>} />
                <Route path="/expert-class/room/:classId" element={<ProtectedRoute><ClassRoom /></ProtectedRoute>} />
                <Route path="/my-gigs" element={<ProtectedRoute><MyGigs /></ProtectedRoute>} />
                <Route path="/edit-gig/:gigId" element={<ProtectedRoute><EditGig /></ProtectedRoute>} />
                <Route path="/games/guess-number" element={<Navigate to="/earn" replace />} />
                <Route path="/referrals" element={<ProtectedRoute><Referrals /></ProtectedRoute>} />
                <Route path="/earn" element={<ProtectedRoute><EnhancedEarn /></ProtectedRoute>} />
                <Route path="/wallet" element={<ProtectedRoute><EnhancedEarn /></ProtectedRoute>} />
                <Route path="/rewards" element={<ProtectedRoute><EnhancedEarn /></ProtectedRoute>} />
                <Route path="/payments" element={<ProtectedRoute><PaymentsEscrowHub /></ProtectedRoute>} />
                <Route path="/contracts/:id" element={<ProtectedRoute><HireContractDetail /></ProtectedRoute>} />
                <Route path="/earn/social-tasks" element={<Navigate to="/earn" replace />} />
                <Route path="/tasks" element={<Navigate to="/earn" replace />} />
                <Route path="/referral-tasks" element={<Navigate to="/earn" replace />} />
                <Route path="/earn/referral-tasks" element={<Navigate to="/earn" replace />} />
                <Route path="/digital-products" element={<PublicDigitalProducts />} />
                <Route path="/digital-products/manage" element={<ProtectedRoute><DigitalProducts /></ProtectedRoute>} />
                <Route path="/products/:id" element={<ProductDetail />} />
                <Route path="/marketplace" element={<Marketplace />} />
                <Route path="/marketplace/manage" element={<ProtectedRoute><MarketplaceManage /></ProtectedRoute>} />
                <Route path="/marketplace/orders" element={<ProtectedRoute><MarketplaceOrders /></ProtectedRoute>} />
                <Route path="/admin/marketplace" element={<ProtectedRoute><MarketplaceAdmin /></ProtectedRoute>} />
                <Route path="/courses" element={<CoursesLanding />} />
                <Route path="/courses/manage" element={<ProtectedRoute><Courses /></ProtectedRoute>} />
                <Route path="/courses/:id" element={<ProtectedRoute><CourseDetail /></ProtectedRoute>} />
                <Route path="/jobs/:id" element={<ProtectedRoute><JobDetail /></ProtectedRoute>} />
                <Route path="/emergency" element={<Navigate to="/mini-apps" replace />} />
                <Route path="/loan" element={<Navigate to="/mini-apps" replace />} />
                <Route path="/donations" element={<ProtectedRoute><Donations /></ProtectedRoute>} />
                <Route path="/jobs-enhanced" element={<ProtectedRoute><JobsEnhanced /></ProtectedRoute>} />
                <Route path="/earn/guess-number" element={<Navigate to="/earn" replace />} />
                <Route path="/earn/trivia" element={<Navigate to="/earn" replace />} />
                <Route path="/earn/spin-wheel" element={<ProtectedRoute><SpinWheelGame /></ProtectedRoute>} />
                <Route path="/earn/predictor" element={<Navigate to="/earn" replace />} />
                <Route path="/earn/articles" element={<Navigate to="/earn" replace />} />
                <Route path="/chat" element={<ProtectedRoute><ChatPage /></ProtectedRoute>} />
                <Route path="/chat/ai" element={<Navigate to="/home" replace />} />
                <Route path="/ai-hire" element={<Navigate to="/home" replace />} />
                <Route path="/chat/copilot" element={<Navigate to="/home" replace />} />
                <Route path="/chat/:userId" element={<ProtectedRoute><Chat /></ProtectedRoute>} />
                <Route path="/call-history" element={<ProtectedRoute><CallHistoryPage /></ProtectedRoute>} />
                <Route path="/groups/:groupId" element={<ProtectedRoute><GroupChat /></ProtectedRoute>} />
                <Route path="/connections" element={<ProtectedRoute><Connections /></ProtectedRoute>} />
                <Route path="/main-feed" element={<ProtectedRoute><MainFeed /></ProtectedRoute>} />
                <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
                <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                <Route path="/promote" element={<ProtectedRoute><PromoteServices /></ProtectedRoute>} />
                <Route path="/my-promotions" element={<ProtectedRoute><MyPromotions /></ProtectedRoute>} />
                <Route path="/client-dashboard" element={<ProtectedRoute><ClientDashboard /></ProtectedRoute>} />
                <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
                <Route path="/safety" element={<ProtectedRoute><PhysicalWorkSafetyDashboard /></ProtectedRoute>} />
                <Route path="/settings/pin" element={<ProtectedRoute><SetupPin /></ProtectedRoute>} />
                <Route path="/activity-log" element={<ProtectedRoute><ActivityLog /></ProtectedRoute>} />
                <Route path="/bookmarks" element={<ProtectedRoute><Bookmarks /></ProtectedRoute>} />
                <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
                <Route path="/leaderboard" element={<ProtectedRoute><Leaderboard /></ProtectedRoute>} />
                <Route path="/learn" element={<ProtectedRoute><Learn /></ProtectedRoute>} />
                <Route path="/learn/course/:courseId" element={<ProtectedRoute><LearnCourse /></ProtectedRoute>} />
                <Route path="/certificate/:certificateId" element={<ProtectedRoute><CertificateView /></ProtectedRoute>} />
                <Route path="/orders" element={<ProtectedRoute><Orders /></ProtectedRoute>} />
                <Route path="/orders/:orderId" element={<ProtectedRoute><OrderDetail /></ProtectedRoute>} />
                <Route path="/contests" element={<ProtectedRoute><Contests /></ProtectedRoute>} />
                <Route path="/contests/:contestId" element={<ProtectedRoute><ContestDetail /></ProtectedRoute>} />
                <Route path="/workrooms" element={<ProtectedRoute><WorkRooms /></ProtectedRoute>} />
                <Route path="/workrooms/:roomId" element={<ProtectedRoute><WorkRoomDetail /></ProtectedRoute>} />
                <Route path="/work-diary" element={<ProtectedRoute><WorkDiary /></ProtectedRoute>} />

                <Route path="*" element={<NotFound />} />
              </Routes>
              </Suspense>
              {/* AI Assistant - lazy loaded & DISABLED in MiniPay */}
              {!isMiniPayEnv && (
                <Suspense fallback={null}>
                  <SmartAIAssistant />
                </Suspense>
              )}
            </MiniPayAuthWrapper>
          </WebRTCProvider>
          </UserModeProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </ErrorBoundary>
);

export default App;
