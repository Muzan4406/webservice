import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { ToastDisplay } from '@/components/ToastDisplay';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import { setBaseUrl, setAuthTokenGetter } from '@workspace/api-client-react';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { FeatureMaintenanceGuard } from '@/components/FeatureMaintenanceGuard';
import { AdminRoute } from '@/components/AdminRoute';
import { PwaInstallBanner } from '@/components/PwaInstallBanner';

// User pages
import LoginPage from '@/pages/login';
import RegisterPage from '@/pages/register';
import DashboardPage from '@/pages/dashboard';
import LandingPage from '@/pages/landing';
import CouponsPage from '@/pages/coupons';
import DepositPage from '@/pages/deposit';
import WithdrawalPage from '@/pages/withdrawal';
import PromotionsPage from '@/pages/promotions';
import ReferralPage from '@/pages/referral';
import TransactionsPage from '@/pages/transactions';
import NotificationsPage from '@/pages/notifications';
import ProfilePage from '@/pages/profile';
import VipPurchasePage from '@/pages/vip-purchase';
import PaymentConfirmationPage from '@/pages/payment-confirmation';
import ChatPage from '@/pages/chat';
import NotFound from '@/pages/not-found';
import FootballMatchesPage from '@/pages/football/matches';
import FootballMatchDetailPage from '@/pages/football/match-detail';

// Admin pages
import AdminChatPage from '@/pages/admin/chat';
import AdminDashboardPage from '@/pages/admin/index';
import AdminUsersPage from '@/pages/admin/users';
import AdminDepositsPage from '@/pages/admin/deposits';
import AdminWithdrawalsPage from '@/pages/admin/withdrawals';
import AdminCouponsPage from '@/pages/admin/coupons';
import AdminNotificationsPage from '@/pages/admin/notifications';
import AdminPromotionsPage from '@/pages/admin/promotions';
import AdminReferralPointsPage from '@/pages/admin/referral-points';
import AdminPointDepositRequestsPage from '@/pages/admin/point-deposit-requests';
import AdminConfigPage from '@/pages/admin/config';
import AdminDepositDetailPage from '@/pages/admin/deposit-detail';
import AdminFootballSettingsPage from '@/pages/football/admin-settings';
import AdminFootballBroadcastsPage from '@/pages/football/admin-broadcasts';

// Configure API client
setBaseUrl(null);
setAuthTokenGetter(() => localStorage.getItem('muzan_auth_token'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function Router() {
  return (
    <Switch>
      {/* Auth */}
      <Route path="/login" component={LoginPage} />
      <Route path="/register" component={RegisterPage} />
      {/* Referral deep-link: /inscription/:code pre-fills the referral code */}
      <Route path="/inscription/:code" component={RegisterPage} />

      {/* User routes */}
      <Route path="/">
        <HomeRoute />
      </Route>
      <Route path="/coupons">
        <ProtectedRoute><CouponsPage /></ProtectedRoute>
      </Route>
      <Route path="/deposit">
        <ProtectedRoute><DepositPage /></ProtectedRoute>
      </Route>
      <Route path="/withdrawal">
        <ProtectedRoute><WithdrawalPage /></ProtectedRoute>
      </Route>
      <Route path="/promotions">
        <ProtectedRoute><PromotionsPage /></ProtectedRoute>
      </Route>
      <Route path="/referral">
        <ProtectedRoute><ReferralPage /></ProtectedRoute>
      </Route>
      <Route path="/transactions">
        <ProtectedRoute><TransactionsPage /></ProtectedRoute>
      </Route>
      <Route path="/notifications">
        <ProtectedRoute><NotificationsPage /></ProtectedRoute>
      </Route>
      <Route path="/profile">
        <ProtectedRoute><ProfilePage /></ProtectedRoute>
      </Route>
      <Route path="/vip-purchase">
        <ProtectedRoute><VipPurchasePage /></ProtectedRoute>
      </Route>
      <Route path="/payment-confirmation">
        <ProtectedRoute><PaymentConfirmationPage /></ProtectedRoute>
      </Route>
      <Route path="/chat">
        <ProtectedRoute><ChatPage /></ProtectedRoute>
      </Route>
      <Route path="/matches">
        <ProtectedRoute><FeatureMaintenanceGuard><FootballMatchesPage /></FeatureMaintenanceGuard></ProtectedRoute>
      </Route>
      <Route path="/matches/:fixtureId">
        <ProtectedRoute><FeatureMaintenanceGuard><FootballMatchDetailPage /></FeatureMaintenanceGuard></ProtectedRoute>
      </Route>

      {/* Admin routes */}
      <Route path="/admin">
        <AdminRoute><AdminDashboardPage /></AdminRoute>
      </Route>
      <Route path="/admin/users">
        <AdminRoute><AdminUsersPage /></AdminRoute>
      </Route>
      <Route path="/admin/deposits">
        <AdminRoute><AdminDepositsPage /></AdminRoute>
      </Route>
      <Route path="/admin/withdrawals">
        <AdminRoute><AdminWithdrawalsPage /></AdminRoute>
      </Route>
      <Route path="/admin/coupons">
        <AdminRoute><AdminCouponsPage /></AdminRoute>
      </Route>
      <Route path="/admin/notifications">
        <AdminRoute><AdminNotificationsPage /></AdminRoute>
      </Route>
      <Route path="/admin/promotions">
        <AdminRoute><AdminPromotionsPage /></AdminRoute>
      </Route>
      <Route path="/admin/referral-points">
        <AdminRoute><AdminReferralPointsPage /></AdminRoute>
      </Route>
      <Route path="/admin/point-deposit-requests">
        <AdminRoute><AdminPointDepositRequestsPage /></AdminRoute>
      </Route>
      <Route path="/admin/config">
        <AdminRoute><AdminConfigPage /></AdminRoute>
      </Route>
      <Route path="/admin/deposits/:id">
        <AdminRoute><AdminDepositDetailPage /></AdminRoute>
      </Route>
      <Route path="/admin/chat">
        <AdminRoute><AdminChatPage /></AdminRoute>
      </Route>
      <Route path="/admin/football">
        <AdminRoute><AdminFootballSettingsPage /></AdminRoute>
      </Route>
      <Route path="/admin/football/broadcasts">
        <AdminRoute><AdminFootballBroadcastsPage /></AdminRoute>
      </Route>

      <Route component={NotFound} />
    </Switch>
  );
}

function HomeRoute() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050b14]">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/20 border-t-lime-300" />
      </div>
    );
  }

  return isAuthenticated ? (
    <ProtectedRoute><DashboardPage /></ProtectedRoute>
  ) : (
    <LandingPage />
  );
}

function App() {
  return (
    <MotionConfig reducedMotion="always">
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <TooltipProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
              <Router />
              <PwaInstallBanner />
            </WouterRouter>
            <ToastDisplay />
          </TooltipProvider>
        </AuthProvider>
      </QueryClientProvider>
    </MotionConfig>
  );
}

export default App;
