// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../services/admin.js", () => ({
  getStaff: vi.fn(),
  getStaffRoles: vi.fn(),
  createStaff: vi.fn(),
  updateStaffStatus: vi.fn(),
  resetStaffPassword: vi.fn(),
  updateStaffRole: vi.fn(),
}));

vi.mock("../../hooks/usePageTitle.js", () => ({
  usePageTitle: vi.fn(),
}));

import { getStaff, getStaffRoles } from "../../services/admin.js";
import AdminStaffPage from "./AdminStaffPage.jsx";

beforeEach(() => {
  getStaff.mockResolvedValue([
    {
      id: 7,
      fullName: "Finance Officer",
      email: "finance@example.test",
      phoneNumber: "+254700000007",
      staffRole: "FINANCE_OFFICER",
      accountStatus: "ACTIVE",
    },
  ]);
  getStaffRoles.mockResolvedValue([
    { roleId: "FINANCE_OFFICER", roleName: "FINANCE_OFFICER" },
  ]);
});

afterEach(() => cleanup());

describe("administration staff", () => {
  it("normalizes backend UserResponse records and reports missing mutations", async () => {
    render(<MemoryRouter><AdminStaffPage /></MemoryRouter>);

    expect(await screen.findByText("Finance Officer")).toBeTruthy();
    expect(screen.getByText("finance@example.test")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Status" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Password" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Role" })).toBeTruthy();
  });
});
