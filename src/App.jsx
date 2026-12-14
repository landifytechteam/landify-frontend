import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { lazy, Suspense } from "react";
import { PageLoader } from "./components/ui/PageLoader";
import { TopProgressBar } from "./components/ui/TopProgressBar";

/** Redirect an old link that carries a param, e.g. /clients/plots/:planId → /clients/plans/:planId */
function RedirectParam({ to }) {
  const params = useParams();
  return <Navigate to={to.replace(/:(\w+)/g, (_, k) => params[k] ?? "")} replace />;
}

// page layouts
const LazyMainLayout = lazy(() => import("./layout/MainLayout"));

// pages
const LazyHomePage = lazy(() => import("./pages/LandingPage"));
const LazyLoginPage = lazy(() => import("./pages/LoginPage"));
const LazySignupPage = lazy(() => import("./pages/SignupPage"));
const LazyForgotPasswordPage = lazy(() => import("./pages/ForgetPasswordPage"));
const LazyVerifyOtpPage = lazy(() => import("./pages/VerifyOtpPage"));
const LazyResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const LazyNotFoundPage = lazy(() => import("./pages/NotFoundPage"));

// public
const LazyPropertiesPage = lazy(() => import("./pages/public/PublicPropertiesPage"));
const LazyPropertyDetailPage = lazy(() => import("./pages/public/PropertyDetailPage"));

// layouts
const LazyDashboardLayout = lazy(() =>
  import("./components/dashboard/DashboardLayout").then((m) => ({
    default: m.DashboardLayout,
  })),
);
// superadmin
const LazySuperAdminLayout = lazy(
  () => import("./pages/superadmin/SuperAdminLayout"),
);
const LazySuperAdminLandingPage = lazy(
  () => import("./pages/superadmin/SuperAdminDashboard"),
);
const LazyCompaniesPage = lazy(
  () => import("./pages/superadmin/CompaniesPage"),
);
const LazyCompanyDetailPage = lazy(
  () => import("./pages/superadmin/CompanyDetailPage"),
);
const LazyAdminAccessPage = lazy(
  () => import("./pages/superadmin/AdminAccessPage"),
);
const LazyModerationQueuePage = lazy(
  () => import("./pages/superadmin/ModerationQueuePage"),
);
const LazySubmissionReviewPage = lazy(
  () => import("./pages/superadmin/SubmissionReviewPage"),
);
const LazyAllPropertiesPage = lazy(
  () => import("./pages/superadmin/AllPropertiesPage"),
);
const LazyAuditActivityPage = lazy(
  () => import("./pages/superadmin/AuditActivityPage"),
);
const LazySystemSettingsPage = lazy(
  () => import("./pages/superadmin/SystemSettingsPage"),
);
const LazyAccountSecurityPage = lazy(
  () => import("./pages/superadmin/AccountSecurityPage"),
);

// admin
const LazyProtectedRoute = lazy(() => import("./components/ProtectedRoute"));
const LazyAdminLayout = lazy(() => import("./pages/admin/AdminLayout"));
const LazyAdminLandingPage = lazy(
  () => import("./pages/admin/AdminLandingPage"),
);
const LazyLeads = lazy(() => import("./pages/company/LeadsPage"));
const LazyAdminProjects = lazy(() => import("./pages/admin/ProjectsPage"));
const LazyAdminProperties = lazy(() => import("./pages/admin/PropertiesPage"));
const LazyAdminPropertyEditor = lazy(() => import("./pages/admin/PropertyEditorPage"));
const LazyAdminClients = lazy(() => import("./pages/admin/ClientsPage"));
const LazyAdminReservations = lazy(() => import("./pages/admin/ReservationsPage"));
const LazyAdminSubscriptions = lazy(() => import("./pages/admin/SubscriptionsPage"));
const LazyAdminPartners = lazy(() => import("./pages/admin/PartnersPage"));
const LazyAdminPayments = lazy(() => import("./pages/admin/PaymentsPage"));
const LazyAdminKyc = lazy(() => import("./pages/admin/KycPage"));
const LazyAdminDefaults = lazy(() => import("./pages/admin/DefaultCasesPage"));
const LazyAdminFeedback = lazy(() => import("./pages/admin/FeedbackPage"));
const LazyAdminImports = lazy(() => import("./pages/admin/ImportsPage"));
const LazyAdminSettings = lazy(() => import("./pages/admin/CompanySettingsPage"));
const LazyAdminAccount = lazy(() => import("./pages/admin/AdminAccountPage"));
const LazyAdminOnboarding = lazy(() => import("./pages/admin/CompanyOnboardingPage"));

// salespartner
const LazySalesPartnerLandingPage = lazy(
  () => import("./pages/salespartner/SalesPartnerLandingPage"),
);
const LazyPartnerClientsPage = lazy(() => import("./pages/salespartner/PartnerClientsPage"));
const LazyPartnerPropertiesPage = lazy(() => import("./pages/salespartner/PartnerPropertiesPage"));
const LazyPartnerCommissionsPage = lazy(() => import("./pages/salespartner/PartnerCommissionsPage"));
const LazyCommissionDetailPage = lazy(() => import("./pages/salespartner/CommissionDetailPage"));
const LazyPartnerSettingsPage = lazy(() => import("./pages/salespartner/PartnerSettingsPage"));
const LazyPartnerCompaniesPage = lazy(() => import("./pages/salespartner/PartnerCompaniesPage"));

// clients
const LazyClientsLandingPage = lazy(
  () => import("./pages/clients/ClientsLandingPage"),
);
const LazyClientLayout = lazy(() => import("./pages/clients/ClientLayout"));
const LazyClientBrowse = lazy(() => import("./pages/clients/BrowsePage"));
const LazyClientPropertyDetails = lazy(() => import("./pages/clients/PropertyDetailsPage"));
const LazyClientReserve = lazy(() => import("./pages/clients/ReservePage"));
const LazyClientReservation = lazy(() => import("./pages/clients/ReservationPage"));
const LazyClientProperties = lazy(() => import("./pages/clients/MyPropertiesPage"));
const LazyClientOwnership = lazy(() => import("./pages/clients/OwnershipPage"));
const LazyClientPlans = lazy(() => import("./pages/clients/FlexPlansPage"));
const LazyClientPlanDetail = lazy(() => import("./pages/clients/FlexPlanDetailPage"));
const LazyClientPayments = lazy(() => import("./pages/clients/ClientPaymentsPage"));
const LazyClientPaymentStatus = lazy(() => import("./pages/clients/PaymentStatusPage"));
const LazyClientPaymentReturn = lazy(() => import("./pages/clients/PaymentStatusPage").then((m) => ({ default: m.PaymentReturnPage })));
const LazyClientPay = lazy(() => import("./pages/clients/PayPage"));
const LazyClientDocuments = lazy(() => import("./pages/clients/DocumentsPage"));
const LazyClientDocument = lazy(() => import("./pages/clients/DocumentViewPage"));
const LazyClientNotifications = lazy(() => import("./pages/clients/NotificationsPage"));
const LazyClientProfile = lazy(() => import("./pages/clients/ProfilePage"));
const LazyClientPassword = lazy(() => import("./pages/clients/ProfilePage").then((m) => ({ default: m.ChangePasswordPage })));
const LazyClientKyc = lazy(() => import("./pages/clients/ClientKycPage"));
const LazyClientDefault = lazy(() => import("./pages/clients/DefaultCasePage"));
const LazyClientFeedback = lazy(() => import("./pages/clients/ClientFeedbackPage"));

function App() {
  return (
    <>
      {/* Gold bar at the top whenever a request is running (see utils/activity.js) */}
      <TopProgressBar />
      {/* Shown while a page's code downloads (pages are lazy-loaded) */}
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<LazyMainLayout />}>
            <Route index element={<LazyHomePage />} />
            <Route path="properties" element={<LazyPropertiesPage />} />
            <Route path="properties/:propertyId" element={<LazyPropertyDetailPage />} />
            {/* Any unknown URL (e.g. /terms before it exists) shows a 404 instead of a blank page */}
            <Route path="*" element={<LazyNotFoundPage />} />
          </Route>
          <Route path="login" element={<LazyLoginPage />} />
          <Route path="signup" element={<LazySignupPage />} />
          <Route path="forgot-password" element={<LazyForgotPasswordPage />} />
          <Route path="verify-otp" element={<LazyVerifyOtpPage />} />
          <Route path="reset-password" element={<LazyResetPasswordPage />} />
          <Route element={<LazyProtectedRoute allowedRoles={["superadmin"]} />}>
            <Route
              path="/superadmin"
              element={<LazySuperAdminLayout />}
            >
              <Route index element={<LazySuperAdminLandingPage />} />
              <Route path="companies" element={<LazyCompaniesPage />} />
              <Route
                path="companies/:companyId"
                element={<LazyCompanyDetailPage />}
              />
              <Route path="admins" element={<LazyAdminAccessPage />} />
              <Route path="moderation" element={<LazyModerationQueuePage />} />
              <Route
                path="moderation/:submissionId"
                element={<LazySubmissionReviewPage />}
              />
              <Route path="properties" element={<LazyAllPropertiesPage />} />
              <Route path="audit" element={<LazyAuditActivityPage />} />
              <Route path="settings" element={<LazySystemSettingsPage />} />
              <Route path="account" element={<LazyAccountSecurityPage />} />
              <Route path="*" element={<LazyNotFoundPage />} />
            </Route>
          </Route>
          <Route
            element={<LazyProtectedRoute allowedRoles={["Company Admin"]} />}
          >
            {/* Company Admin: screens from the Architecture Overview screen map (p.17) */}
            <Route path="/admin" element={<LazyAdminLayout />}>
              <Route index element={<LazyAdminLandingPage />} />
              <Route path="projects" element={<LazyAdminProjects />} />
              <Route path="properties" element={<LazyAdminProperties />} />
              <Route path="properties/new" element={<LazyAdminPropertyEditor />} />
              <Route path="properties/:propertyId" element={<LazyAdminPropertyEditor />} />
              <Route path="clients" element={<LazyAdminClients />} />
              <Route path="reservations" element={<LazyAdminReservations />} />
              <Route path="subscriptions" element={<LazyAdminSubscriptions />} />
              <Route path="partners" element={<LazyAdminPartners />} />
              <Route path="payments" element={<LazyAdminPayments />} />
              <Route path="kyc" element={<LazyAdminKyc />} />
              <Route path="defaults" element={<LazyAdminDefaults />} />
              <Route path="leads" element={<LazyLeads />} />
              <Route path="feedback" element={<LazyAdminFeedback />} />
              <Route path="imports" element={<LazyAdminImports />} />
              <Route path="settings" element={<LazyAdminSettings />} />
              <Route path="account" element={<LazyAdminAccount />} />
              <Route path="onboarding" element={<LazyAdminOnboarding />} />
              <Route path="*" element={<LazyNotFoundPage />} />
            </Route>
          </Route>
          <Route
            element={<LazyProtectedRoute allowedRoles={["Sales Partner"]} />}
          >
            <Route
              path="/salespartner"
              element={
                <LazyDashboardLayout role="salespartner" />
              }
            >
              <Route index element={<LazySalesPartnerLandingPage />} />
              <Route path="clients" element={<LazyPartnerClientsPage />} />
              {/* The company's approved, listed properties; details reuse the public page */}
              <Route path="properties" element={<LazyPartnerPropertiesPage />} />
              <Route path="properties/:propertyId" element={<LazyPropertyDetailPage />} />
              <Route path="commissions" element={<LazyPartnerCommissionsPage />} />
              <Route path="commissions/:commissionId" element={<LazyCommissionDetailPage />} />
              <Route path="companies" element={<LazyPartnerCompaniesPage />} />
              <Route path="settings" element={<LazyPartnerSettingsPage />} />
              <Route path="*" element={<LazyNotFoundPage />} />
            </Route>
          </Route>
          <Route element={<LazyProtectedRoute allowedRoles={["Client"]} />}>
            <Route path="/clients" element={<LazyClientLayout />}>
              <Route index element={<LazyClientsLandingPage />} />
              <Route path="browse" element={<LazyClientBrowse />} />
              <Route path="browse/:propertyId" element={<LazyClientPropertyDetails />} />
              <Route path="reserve/:propertyId" element={<LazyClientReserve />} />
              <Route path="reservations/:reservationId" element={<LazyClientReservation />} />
              <Route path="properties" element={<LazyClientProperties />} />
              <Route path="properties/:planId" element={<LazyClientOwnership />} />
              <Route path="plans" element={<LazyClientPlans />} />
              <Route path="plans/:planId" element={<LazyClientPlanDetail />} />
              <Route path="payments" element={<LazyClientPayments />} />
              <Route path="payments/return" element={<LazyClientPaymentReturn />} />
              <Route path="payments/:paymentId" element={<LazyClientPaymentStatus />} />
              <Route path="plans/:planId/pay" element={<LazyClientPay />} />
              {/* Old instalment payment links: payments now go through the plan */}
              <Route path="pay/:instalmentId" element={<Navigate to="/clients/plans" replace />} />
              <Route path="documents" element={<LazyClientDocuments />} />
              <Route path="documents/:documentId" element={<LazyClientDocument />} />
              <Route path="notifications" element={<LazyClientNotifications />} />
              <Route path="profile" element={<LazyClientProfile />} />
              <Route path="profile/password" element={<LazyClientPassword />} />
              {/* Kept out of the menu (Nov 2026 designs): reached from Profile, the help card and notices */}
              <Route path="kyc" element={<LazyClientKyc />} />
              <Route path="feedback" element={<LazyClientFeedback />} />
              <Route path="default/:caseId" element={<LazyClientDefault />} />
              {/* Old links */}
              <Route path="plots" element={<Navigate to="/clients/properties" replace />} />
              <Route path="plots/:planId" element={<RedirectParam to="/clients/plans/:planId" />} />
              <Route path="account" element={<Navigate to="/clients/profile" replace />} />
              <Route path="*" element={<LazyNotFoundPage />} />
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}

export default App;
