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
