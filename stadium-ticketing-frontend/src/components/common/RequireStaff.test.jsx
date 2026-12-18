// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../../context/AuthContext.jsx", () => ({
  useAuth: vi.fn(),
}));

import { useAuth } from "../../context/AuthContext.jsx";
import RequireStaff from "./RequireStaff.jsx";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderGuard(roles) {
  return render(
    <MemoryRouter initialEntries={["/admin/staff"]}>
      <Routes>
        <Route element={<RequireStaff roles={roles} />}>
          <Route path="/admin/staff" element={<p>Staff administration</p>} />
        </Route>
        <Route path="/customer" element={<p>Customer portal</p>} />
        <Route path="/gate" element={<p>Gate portal</p>} />
        <Route path="/login" element={<p>Sign in</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("staff route guard", () => {
  it("allows an authorized staff role", () => {
    useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: ["SUPER_ADMIN"] } });
    renderGuard(["SUPER_ADMIN"]);
    expect(screen.getByText("Staff administration")).toBeTruthy();
  });

  it("allows ticketing managers on match administration routes", () => {
    useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: ["TICKETING_MANAGER"] } });
    renderGuard(["SUPER_ADMIN", "TICKETING_MANAGER"]);
    expect(screen.getByText("Staff administration")).toBeTruthy();
  });

  it("allows only ticketing managers and super admins on discount management routes", () => {
    useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: ["TICKETING_MANAGER"] } });
    const managerView = renderGuard(["SUPER_ADMIN", "TICKETING_MANAGER"]);
    expect(screen.getByText("Staff administration")).toBeTruthy();
    managerView.unmount();

    useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: ["SUPER_ADMIN"] } });
    const adminView = renderGuard(["SUPER_ADMIN", "TICKETING_MANAGER"]);
    expect(screen.getByText("Staff administration")).toBeTruthy();
    adminView.unmount();

    useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: ["STADIUM_ADMIN"] } });
    renderGuard(["SUPER_ADMIN", "TICKETING_MANAGER"]);
    expect(screen.getByText("Customer portal")).toBeTruthy();
  });

  it("allows only the backend-authorized roles on reservation administration routes", () => {
    for (const role of ["SUPER_ADMIN", "TICKETING_MANAGER", "CUSTOMER_SUPPORT"]) {
      useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: [role] } });
      const view = renderGuard(["SUPER_ADMIN", "TICKETING_MANAGER", "CUSTOMER_SUPPORT"]);
      expect(screen.getByText("Staff administration")).toBeTruthy();
      view.unmount();
    }

    useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: ["FINANCE_OFFICER"] } });
    renderGuard(["SUPER_ADMIN", "TICKETING_MANAGER", "CUSTOMER_SUPPORT"]);
    expect(screen.getByText("Customer portal")).toBeTruthy();
  });

  it("allows only finance officers and super admins on payment administration routes", () => {
    for (const role of ["SUPER_ADMIN", "FINANCE_OFFICER"]) {
      useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: [role] } });
      const view = renderGuard(["SUPER_ADMIN", "FINANCE_OFFICER"]);
      expect(screen.getByText("Staff administration")).toBeTruthy();
      view.unmount();
    }

    useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: ["CUSTOMER_SUPPORT"] } });
    renderGuard(["SUPER_ADMIN", "FINANCE_OFFICER"]);
    expect(screen.getByText("Customer portal")).toBeTruthy();
  });

  it("allows customer support to enter the refunds route alongside finance roles", () => {
    for (const role of ["SUPER_ADMIN", "FINANCE_OFFICER", "CUSTOMER_SUPPORT"]) {
      useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: [role] } });
      const view = renderGuard(["SUPER_ADMIN", "FINANCE_OFFICER", "CUSTOMER_SUPPORT"]);
      expect(screen.getByText("Staff administration")).toBeTruthy();
      view.unmount();
    }

    useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: ["TICKETING_MANAGER"] } });
    renderGuard(["SUPER_ADMIN", "FINANCE_OFFICER", "CUSTOMER_SUPPORT"]);
    expect(screen.getByText("Customer portal")).toBeTruthy();
  });

  it("blocks stadium administrators from ticket pricing routes", () => {
    useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: ["STADIUM_ADMIN"] } });
    renderGuard(["SUPER_ADMIN", "TICKETING_MANAGER"]);
    expect(screen.getByText("Customer portal")).toBeTruthy();
  });

  it("allows stadium administrators on stadium administration routes", () => {
    useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: ["STADIUM_ADMIN"] } });
    renderGuard(["SUPER_ADMIN", "STADIUM_ADMIN", "TICKETING_MANAGER"]);
    expect(screen.getByText("Staff administration")).toBeTruthy();
  });

  it("blocks roles not authorized to administer stadium seating", () => {
    useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: ["FINANCE_OFFICER"] } });
    renderGuard(["SUPER_ADMIN", "STADIUM_ADMIN", "TICKETING_MANAGER"]);
    expect(screen.getByText("Customer portal")).toBeTruthy();
  });

  it("blocks staff roles that cannot administer matches", () => {
    useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: ["STADIUM_ADMIN"] } });
    renderGuard(["SUPER_ADMIN", "TICKETING_MANAGER"]);
    expect(screen.getByText("Customer portal")).toBeTruthy();
  });

  it("redirects a customer away from staff routes", () => {
    useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: ["CUSTOMER"] } });
    renderGuard(["SUPER_ADMIN"]);
    expect(screen.getByText("Customer portal")).toBeTruthy();
  });

  it("redirects a gate attendant away from administration", () => {
    useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: ["GATE_ATTENDANT"] } });
    renderGuard(["SUPER_ADMIN"]);
    expect(screen.getByText("Customer portal")).toBeTruthy();
  });

  it("allows the backend-authorized GATE_ATTENDANT role for gate routes", () => {
    useAuth.mockReturnValue({ isAuthenticated: true, user: { roles: ["GATE_ATTENDANT"] } });
    renderGuard(["GATE_ATTENDANT", "SUPER_ADMIN"]);
    expect(screen.getByText("Staff administration")).toBeTruthy();
  });

  it("redirects unauthenticated users to sign in", () => {
    useAuth.mockReturnValue({ isAuthenticated: false, user: null });
    renderGuard(["SUPER_ADMIN"]);
    expect(screen.getByText("Sign in")).toBeTruthy();
  });
});
