// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../../context/AuthContext.jsx", () => ({
  useAuth: vi.fn(),
}));

import { useAuth } from "../../context/AuthContext.jsx";
import RequireCustomer from "./RequireCustomer.jsx";

function renderProtectedRoute() {
  return render(
    <MemoryRouter initialEntries={["/customer/tickets"]}>
      <Routes>
        <Route element={<RequireCustomer />}>
          <Route path="/customer/tickets" element={<p>Private customer tickets</p>} />
        </Route>
        <Route path="/login" element={<p>Sign-in page</p>} />
        <Route path="/customer" element={<p>Customer home</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("customer route protection", () => {
  it("redirects unauthenticated customers to the existing sign-in flow", () => {
    useAuth.mockReturnValue({ isAuthenticated: false, user: null });
    renderProtectedRoute();
    expect(screen.getByText("Sign-in page")).toBeTruthy();
  });

  it("allows only an active customer account through", () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      user: { accountType: "CUSTOMER", accountStatus: "ACTIVE" },
    });
    renderProtectedRoute();
    expect(screen.getByText("Private customer tickets")).toBeTruthy();
  });
});
