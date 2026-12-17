// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../services/account.js", () => ({
  getCustomerAccount: vi.fn(),
  updateCustomerProfile: vi.fn(),
  changeCustomerPassword: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({
  usePageTitle: vi.fn(),
}));

import {
  changeCustomerPassword,
  getCustomerAccount,
  updateCustomerProfile,
} from "../../services/account.js";
import ProfilePage from "./ProfilePage.jsx";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("customer profile", () => {
  it("loads and updates only supported profile fields", async () => {
    getCustomerAccount.mockResolvedValue({
      userId: 12,
      id: 12,
      fullName: "Sam Wanjala",
      email: "sam@example.com",
      phoneNumber: "254700000000",
      accountStatus: "ACTIVE",
      roles: ["CUSTOMER"],
    });
    updateCustomerProfile.mockResolvedValue({
      id: 12,
      fullName: "Samuel Wanjala",
      email: "sam@example.com",
      phoneNumber: "254700000001",
      accountStatus: "ACTIVE",
      roles: ["CUSTOMER"],
    });

    render(<MemoryRouter><ProfilePage /></MemoryRouter>);
    expect(await screen.findByDisplayValue("Sam Wanjala")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Samuel Wanjala" } });
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => expect(updateCustomerProfile).toHaveBeenCalledWith({
      fullName: "Samuel Wanjala",
      email: "sam@example.com",
      phoneNumber: "254700000000",
    }));
    expect(await screen.findByText("Your profile was updated.")).toBeTruthy();
  });

  it("validates and submits a supported password change", async () => {
    getCustomerAccount.mockResolvedValue({
      id: 12,
      fullName: "Sam Wanjala",
      email: "sam@example.com",
      accountStatus: "ACTIVE",
      roles: ["CUSTOMER"],
    });
    changeCustomerPassword.mockResolvedValue("Password changed successfully");

    render(<MemoryRouter><ProfilePage /></MemoryRouter>);
    await screen.findByDisplayValue("Sam Wanjala");
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "oldpassword" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "newpassword" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "newpassword" } });
    fireEvent.click(screen.getByRole("button", { name: /change password/i }));

    await waitFor(() => expect(changeCustomerPassword).toHaveBeenCalledWith({
      currentPassword: "oldpassword",
      newPassword: "newpassword",
    }));
    expect(await screen.findByText("Your password was changed.")).toBeTruthy();
  });
});
