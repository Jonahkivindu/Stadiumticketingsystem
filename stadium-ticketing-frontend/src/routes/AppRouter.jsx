import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import AppShell from "../layouts/AppShell.jsx";
import CustomerLayout from "../components/customer/CustomerLayout.jsx";
import RequireCustomer from "../components/common/RequireCustomer.jsx";
import CustomerHomePage from "../pages/customer/CustomerHomePage.jsx";
import MatchesPage from "../pages/customer/MatchesPage.jsx";
import MatchDetailPage from "../pages/customer/MatchDetailPage.jsx";
import SeatSelectionPage from "../pages/customer/SeatSelectionPage.jsx";
import ReservationReviewPage from "../pages/customer/ReservationReviewPage.jsx";
import CheckoutPage from "../pages/customer/CheckoutPage.jsx";
import PaymentStatusPage from "../pages/customer/PaymentStatusPage.jsx";
import PaymentSuccessPage from "../pages/customer/PaymentSuccessPage.jsx";
import TicketListPage from "../pages/customer/TicketListPage.jsx";
import TicketDetailPage from "../pages/customer/TicketDetailPage.jsx";
import ReservationHistoryPage from "../pages/customer/ReservationHistoryPage.jsx";
import LoginPage from "../pages/auth/LoginPage.jsx";
import RegisterPage from "../pages/auth/RegisterPage.jsx";
import ForgotPasswordPage from "../pages/auth/ForgotPasswordPage.jsx";
import ResetPasswordPage from "../pages/auth/ResetPasswordPage.jsx";
import LoyaltyPage from "../pages/customer/LoyaltyPage.jsx";
import WalletPage from "../pages/customer/WalletPage.jsx";
import ProfilePage from "../pages/customer/ProfilePage.jsx";
import AdminDashboardPage from "../pages/admin/AdminDashboardPage.jsx";
import RequireStaff from "../components/common/RequireStaff.jsx";
import AdminMatchesPage from "../pages/admin/AdminMatchesPage.jsx";
import AdminSeatingPage from "../pages/admin/AdminSeatingPage.jsx";
import AdminPricingPage from "../pages/admin/AdminPricingPage.jsx";
import AdminStaffPage from "../pages/admin/AdminStaffPage.jsx";
import AdminMatchDetailPage from "../pages/admin/AdminMatchDetailPage.jsx";
import AdminDiscountsPage from "../pages/admin/AdminDiscountsPage.jsx";
import AdminReservationsPage from "../pages/admin/AdminReservationsPage.jsx";
import AdminPaymentsPage from "../pages/admin/AdminPaymentsPage.jsx";
import AdminRefundsPage from "../pages/admin/AdminRefundsPage.jsx";
import AdminCustomersPage from "../pages/admin/AdminCustomersPage.jsx";
import AdminGateAttendantsPage from "../pages/admin/AdminGateAttendantsPage.jsx";
import AdminReportsPage from "../pages/admin/AdminReportsPage.jsx";
import AdminAuditLogsPage from "../pages/admin/AdminAuditLogsPage.jsx";
import GateDashboardPage from "../pages/gate/GateDashboardPage.jsx";
const GateScannerPage = lazy(() => import("../pages/gate/GateScannerPage.jsx"));
const GateScanHistoryPage = lazy(() => import("../pages/gate/GateScanHistoryPage.jsx"));

const ADMIN_ROLES = [
  "SUPER_ADMIN",
  "STADIUM_ADMIN",
  "TICKETING_MANAGER",
  "FINANCE_OFFICER",
  "CUSTOMER_SUPPORT",
  "REPORTING_OFFICER",
];

function GateRouteFallback() {
  return <div className="gate-page gate-empty" role="status">Loading gate interface…</div>;
}

export default function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/customer" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/customer" element={<CustomerLayout />}>
        <Route index element={<CustomerHomePage />} />
        <Route path="matches" element={<MatchesPage />} />
        <Route path="matches/:matchId" element={<MatchDetailPage />} />
        <Route element={<RequireCustomer />}>
          <Route
            path="matches/:matchId/seats"
            element={<SeatSelectionPage />}
          />
          <Route path="tickets" element={<TicketListPage />} />
          <Route path="tickets/:ticketId" element={<TicketDetailPage />} />
          <Route path="reservations" element={<ReservationHistoryPage />} />
          <Route path="reservations/:reservationId" element={<ReservationReviewPage />} />
          <Route path="payment-status/:paymentId" element={<PaymentStatusPage />} />
          <Route path="payment-success/:paymentId" element={<PaymentSuccessPage />} />
          <Route path="loyalty" element={<LoyaltyPage />} />
          <Route path="wallet" element={<WalletPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="checkout/:reservationId" element={<CheckoutPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/customer" replace />} />
      </Route>
      <Route path="/admin" element={<RequireStaff roles={ADMIN_ROLES} />}>
        <Route element={<AppShell section="admin" />}>
          <Route index element={<AdminDashboardPage />} />
          <Route element={<RequireStaff roles={["SUPER_ADMIN", "TICKETING_MANAGER"]} />}>
            <Route path="matches" element={<AdminMatchesPage />} />
            <Route path="matches/:matchId" element={<AdminMatchDetailPage />} />
          </Route>
          <Route element={<RequireStaff roles={["SUPER_ADMIN", "STADIUM_ADMIN", "TICKETING_MANAGER"]} />}>
            <Route path="stadium" element={<AdminSeatingPage />} />
          </Route>
          <Route element={<RequireStaff roles={["SUPER_ADMIN", "TICKETING_MANAGER"]} />}>
            <Route path="pricing" element={<AdminPricingPage />} />
          </Route>
          <Route element={<RequireStaff roles={["SUPER_ADMIN"]} />}>
            <Route path="staff" element={<AdminStaffPage />} />
          </Route>
          <Route element={<RequireStaff roles={["SUPER_ADMIN","TICKETING_MANAGER"]} />}><Route path="discounts" element={<AdminDiscountsPage />} /></Route>
          <Route element={<RequireStaff roles={["SUPER_ADMIN","TICKETING_MANAGER","CUSTOMER_SUPPORT"]} />}><Route path="reservations" element={<AdminReservationsPage />} /></Route>
          <Route element={<RequireStaff roles={["SUPER_ADMIN","FINANCE_OFFICER"]} />}><Route path="payments" element={<AdminPaymentsPage />} /></Route>
          <Route element={<RequireStaff roles={["SUPER_ADMIN","FINANCE_OFFICER","CUSTOMER_SUPPORT"]} />}><Route path="refunds" element={<AdminRefundsPage />} /></Route>
          <Route element={<RequireStaff roles={["SUPER_ADMIN","CUSTOMER_SUPPORT"]} />}><Route path="customers" element={<AdminCustomersPage />} /></Route>
          <Route element={<RequireStaff roles={["SUPER_ADMIN"]} />}><Route path="gate-attendants" element={<AdminGateAttendantsPage />} /></Route>
          <Route element={<RequireStaff roles={["SUPER_ADMIN","FINANCE_OFFICER","REPORTING_OFFICER"]} />}><Route path="reports" element={<AdminReportsPage />} /></Route>
          <Route element={<RequireStaff roles={["SUPER_ADMIN","FINANCE_OFFICER","REPORTING_OFFICER"]} />}><Route path="audit-logs" element={<AdminAuditLogsPage />} /></Route>
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Route>
      <Route path="/gate" element={<RequireStaff roles={["GATE_ATTENDANT", "SUPER_ADMIN"]} />}>
        <Route element={<AppShell section="gate" />}>
          <Route index element={<GateDashboardPage />} />
          <Route path="scanner" element={<Suspense fallback={<GateRouteFallback />}><GateScannerPage /></Suspense>} />
          <Route path="scan-history" element={<Suspense fallback={<GateRouteFallback />}><GateScanHistoryPage /></Suspense>} />
          <Route path="*" element={<Navigate to="/gate" replace />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/customer" replace />} />
    </Routes>
  );
}
