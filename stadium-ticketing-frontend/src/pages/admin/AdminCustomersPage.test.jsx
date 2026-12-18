// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("../../services/adminOperations.js", () => ({
  customers: {
    search: vi.fn(),
    updateStatus: vi.fn(),
  },
}));

vi.mock("../../context/AuthContext.jsx", () => ({
  useAuth: vi.fn(),
}));

import { useAuth } from "../../context/AuthContext.jsx";
import { customers } from "../../services/adminOperations.js";
import AdminCustomersPage from "./AdminCustomersPage.jsx";

const customerRecords = [
  {
    id: 41,
    fullName: "Amina Example",
    email: "amina@example.test",
    phoneNumber: "+254700000041",
    accountType: "CUSTOMER",
    staffRole: null,
    accountStatus: "ACTIVE",
    passwordHash: "must-not-render",
    tokenVersion: 999,
  },
  {
    id: 42,
    fullName: "Biko Example",
    email: "biko@example.test",
    phoneNumber: "+254700000042",
    accountType: "CUSTOMER",
    staffRole: null,
    accountStatus: "SUSPENDED",
  },
  {
    id: 43,
    fullName: "Caro Example",
    email: "caro@example.test",
    phoneNumber: "+254700000043",
    accountType: "CUSTOMER",
    staffRole: null,
    accountStatus: "INACTIVE",
  },
];

function renderPage(role = "SUPER_ADMIN") {
  useAuth.mockReturnValue({
    user: { roles: [role] },
    isAuthenticated: true,
  });
  return render(<AdminCustomersPage />);
}

function filterSearchResults(query) {
  const normalized = query.toLowerCase();
  return customerRecords.filter((customer) =>
    [customer.fullName, customer.email, customer.phoneNumber]
      .some((value) => value.toLowerCase().includes(normalized)),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  customers.search.mockImplementation((query) =>
    Promise.resolve(query ? filterSearchResults(query) : customerRecords),
  );
  customers.updateStatus.mockImplementation((id, status) =>
    Promise.resolve({
      ...customerRecords.find((customer) => customer.id === id),
      accountStatus: status,
    }),
  );
});

afterEach(() => cleanup());

describe("admin customers", () => {
  it("shows loading state while the customer endpoint is pending", () => {
    customers.search.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByRole("status").textContent).toContain("Loading customers");
  });

  it("renders supported customer fields without exposing sensitive or unnecessary fields", async () => {
    renderPage();

    const row = await screen.findByRole("row", { name: /Amina Example/ });
    expect(within(row).getByText("amina@example.test")).toBeTruthy();
    expect(within(row).getByText("+254700000041")).toBeTruthy();
    expect(within(row).getByText("Active")).toBeTruthy();
    expect(screen.queryByText("must-not-render")).toBeNull();
    expect(screen.queryByText("999")).toBeNull();
  });

  it("searches by fields supported by the backend and filters by account status", async () => {
    renderPage();
    await screen.findByText("Amina Example");

    fireEvent.change(screen.getByRole("textbox", { name: "Search customers" }), {
      target: { value: "biko@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(await screen.findByText("Biko Example")).toBeTruthy();
    expect(screen.queryByText("Amina Example")).toBeNull();
    expect(customers.search).toHaveBeenLastCalledWith(
      "biko@example.test",
      expect.objectContaining({ signal: expect.anything() }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await screen.findByText("Amina Example");
    fireEvent.change(screen.getByRole("combobox", { name: "Account status" }), {
      target: { value: "SUSPENDED" },
    });

    expect(screen.getByText("Biko Example")).toBeTruthy();
    expect(screen.queryByText("Amina Example")).toBeNull();
  });

  it("lets customer support search and view but hides all status controls", async () => {
    renderPage("CUSTOMER_SUPPORT");

    expect(await screen.findByText("Amina Example")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Search customers" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Account status" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^(Suspend|Activate) / })).toBeNull();
    expect(customers.updateStatus).not.toHaveBeenCalled();
  });

  it("requires explicit confirmation and explains session invalidation before status changes", async () => {
    renderPage();
    await screen.findByText("Amina Example");

    fireEvent.click(screen.getByRole("button", { name: "Suspend Amina Example" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/invalidates existing access and refresh tokens/i)).toBeTruthy();
    expect(customers.updateStatus).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Confirm SUSPENDED" }));
    expect(await screen.findByText("Customer status changed to Suspended.")).toBeTruthy();
    expect(customers.updateStatus).toHaveBeenCalledWith(41, "SUSPENDED");
    expect(within(screen.getByRole("row", { name: /Amina Example/ })).getByText("Suspended")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Activate Amina Example" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm ACTIVE" }));
    expect(await screen.findByText("Customer status changed to Active.")).toBeTruthy();
    expect(customers.updateStatus).toHaveBeenLastCalledWith(41, "ACTIVE");
    expect(within(screen.getByRole("row", { name: /Amina Example/ })).getByText("Active")).toBeTruthy();
  });

  it("cancels a status-change confirmation without calling the mutation API", async () => {
    renderPage();
    await screen.findByText("Amina Example");

    fireEvent.click(screen.getByRole("button", { name: "Suspend Amina Example" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(customers.updateStatus).not.toHaveBeenCalled();
  });

  it("reports mutation errors without claiming a successful account change", async () => {
    customers.updateStatus.mockRejectedValue(new Error("Status update rejected"));
    renderPage();
    await screen.findByText("Amina Example");

    fireEvent.click(screen.getByRole("button", { name: "Suspend Amina Example" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm SUSPENDED" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Status update rejected");
    expect(screen.queryByText("Customer status changed to Suspended.")).toBeNull();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("shows a clear empty state when the backend returns no matching customers", async () => {
    customers.search.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText("No customers match this search.")).toBeTruthy();
  });

  it("shows a retryable error when the customer list cannot be loaded", async () => {
    customers.search
      .mockRejectedValueOnce(new Error("Customer service unavailable"))
      .mockResolvedValueOnce(customerRecords);
    renderPage();

    expect((await screen.findByRole("alert")).textContent).toContain("Customer service unavailable");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Amina Example")).toBeTruthy();
  });
});
