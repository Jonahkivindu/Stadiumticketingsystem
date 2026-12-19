// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Outlet } from "react-router-dom";

vi.mock("../context/AuthContext.jsx", () => ({
  useAuth: vi.fn(),
}));
vi.mock("../pages/admin/AdminDashboardPage.jsx", () => ({
  default: () => <h1>Admin dashboard page</h1>,
}));
vi.mock("../components/customer/CustomerLayout.jsx", () => ({
  default: () => <Outlet />,
}));
vi.mock("../pages/customer/CustomerHomePage.jsx", () => ({
  default: () => <h1>Customer home page</h1>,
}));
vi.mock("../pages/auth/LoginPage.jsx", () => ({
  default: () => <h1>Sign in page</h1>,
}));
vi.mock("../pages/gate/GateDashboardPage.jsx", () => ({
  default: () => <h1>Gate attendance dashboard</h1>,
}));

import { useAuth } from "../context/AuthContext.jsx";
import AppRouter from "./AppRouter.jsx";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderAt(path, roles) {
  useAuth.mockReturnValue({
    isAuthenticated: true,
    user: { roles, fullName: "Test staff" },
    signOut: vi.fn(),
  });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRouter />
    </MemoryRouter>,
  );
}

describe("role-separated staff areas", () => {
  it("shows Gate Attendance, QR Scanner, and Scan History only to gate-authorized users", () => {
    renderAt("/gate", ["GATE_ATTENDANT"]);

    const navigation = screen.getByRole("complementary", { name: "Gate Attendance navigation" });
    expect(within(navigation).getByRole("link", { name: "Gate Attendance" })).toBeTruthy();
    expect(within(navigation).getByRole("link", { name: "QR Scanner" })).toBeTruthy();
    expect(within(navigation).getByRole("link", { name: "Scan History" })).toBeTruthy();
    expect(within(navigation).queryByRole("link", { name: /admin|matches|stadium|pricing/i })).toBeNull();
    expect(screen.getByRole("heading", { name: "Gate attendance dashboard" })).toBeTruthy();
  });

  it.each([
    "/admin",
    "/admin/matches",
    "/admin/stadium",
    "/admin/pricing",
    "/admin/discounts",
    "/admin/reservations",
    "/admin/payments",
    "/admin/customers",
    "/admin/refunds",
  ])("redirects a gate attendant away from %s", (path) => {
    renderAt(path, ["GATE_ATTENDANT"]);
    expect(screen.getByRole("heading", { name: "Customer home page" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Admin dashboard page" })).toBeNull();
    expect(screen.queryByRole("complementary", { name: "Administration navigation" })).toBeNull();
  });

  it("retains ticketing manager admin navigation without exposing Gate Attendance", () => {
    renderAt("/admin", ["TICKETING_MANAGER"]);

    const navigation = screen.getByRole("complementary", { name: "Administration navigation" });
    expect(within(navigation).getByRole("link", { name: "Matches" })).toBeTruthy();
    expect(within(navigation).getByRole("link", { name: "Stadium & seats" })).toBeTruthy();
    expect(within(navigation).getByRole("link", { name: "Ticket pricing" })).toBeTruthy();
    expect(within(navigation).queryByRole("link", { name: /gate/i })).toBeNull();
  });

  it("preserves backend-authorized SUPER_ADMIN access to the gate area", () => {
    renderAt("/gate", ["SUPER_ADMIN"]);

    const navigation = screen.getByRole("complementary", { name: "Gate Attendance navigation" });
    expect(screen.getByRole("heading", { name: "Gate attendance dashboard" })).toBeTruthy();
    expect(within(navigation).getByRole("link", { name: "QR Scanner" })).toBeTruthy();
  });

  it.each(["STADIUM_ADMIN", "TICKETING_MANAGER", "FINANCE_OFFICER", "CUSTOMER_SUPPORT", "REPORTING_OFFICER", "CUSTOMER"])(
    "redirects %s away from direct gate routes",
    (role) => {
      renderAt("/gate/scanner", [role]);
      expect(screen.getByRole("heading", { name: "Customer home page" })).toBeTruthy();
      expect(screen.queryByRole("complementary", { name: "Gate Attendance navigation" })).toBeNull();
    },
  );

  it("allows SUPER_ADMIN to retain the admin dashboard", () => {
    renderAt("/admin", ["SUPER_ADMIN"]);

    expect(screen.getByRole("heading", { name: "Admin dashboard page" })).toBeTruthy();
    expect(screen.getByRole("complementary", { name: "Administration navigation" })).toBeTruthy();
  });

  it("redirects unauthenticated users from direct gate routes to sign-in", () => {
    useAuth.mockReturnValue({ isAuthenticated: false, user: null });
    render(
      <MemoryRouter initialEntries={["/gate/scan-history"]}>
        <AppRouter />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: "Sign in page" })).toBeTruthy();
  });
});
