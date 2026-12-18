// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("../../services/adminOperations.js", () => ({
  discounts: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}));
vi.mock("../../services/admin.js", () => ({
  getMatches: vi.fn(),
  getTicketClasses: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({ usePageTitle: vi.fn() }));

import { getMatches, getTicketClasses } from "../../services/admin.js";
import { discounts } from "../../services/adminOperations.js";
import AdminDiscountsPage from "./AdminDiscountsPage.jsx";

const matches = [{ id: 11, title: "City Derby" }, { id: 12, title: "Cup Final" }];
const classes = [
  { ticketClassId: 1, name: "VVIP" },
  { ticketClassId: 2, name: "VIP" },
];

const summerDiscount = {
  id: 31,
  name: "Summer Offer",
  description: "Save on the derby",
  type: "PERCENTAGE",
  value: 15,
  maximumDiscountAmount: 500,
  maximumTickets: 40,
  ticketsReserved: 3,
  ticketsSold: 5,
  startsAt: "2099-01-01T07:00:00Z",
  endsAt: "2099-01-31T20:00:00Z",
  active: true,
  allowStacking: false,
  matchIds: [11],
  ticketClassIds: [2],
};

const holidayDiscount = {
  ...summerDiscount,
  id: 32,
  name: "Holiday Deal",
  description: null,
  type: "FIXED_AMOUNT",
  value: 250,
  maximumDiscountAmount: null,
  maximumTickets: null,
  startsAt: "2099-02-01T07:00:00Z",
  endsAt: "2099-02-28T20:00:00Z",
  active: false,
  allowStacking: true,
  matchIds: [],
  ticketClassIds: [],
};

function renderPage() {
  return render(<AdminDiscountsPage />);
}

function chooseOptions(label, selectedValues) {
  const select = screen.getByLabelText(label);
  [...select.options].forEach((option) => {
    option.selected = selectedValues.includes(option.value);
  });
  fireEvent.change(select);
}

beforeEach(() => {
  vi.clearAllMocks();
  getMatches.mockResolvedValue(matches);
  getTicketClasses.mockResolvedValue(classes);
  discounts.list.mockResolvedValue([summerDiscount, holidayDiscount]);
  discounts.create.mockImplementation(async (body) => ({
    ...body,
    id: 33,
    ticketsReserved: 0,
    ticketsSold: 0,
  }));
  discounts.update.mockImplementation(async (id, body) => ({
    ...body,
    id: Number(id),
    ticketsReserved: 0,
    ticketsSold: 0,
  }));
});

afterEach(() => cleanup());

describe("admin discounts", () => {
  it("loads real records with their scope, validity and ticket usage", async () => {
    renderPage();

    expect(await screen.findByText("Summer Offer")).toBeTruthy();
    expect(screen.getByText("Matches: City Derby")).toBeTruthy();
    expect(screen.getByText("Classes: VIP")).toBeTruthy();
    expect(screen.getByText("Maximum cap: KES 500.00")).toBeTruthy();
    expect(screen.getAllByText("Reserved 3 | Sold 5")).toHaveLength(2);
    expect(screen.getByText("Holiday Deal")).toBeTruthy();
    const holidayRow = screen.getByRole("row", { name: /Holiday Deal/ });
    expect(within(holidayRow).getByText(/Matches:/).textContent).toContain("All matches");
    expect(within(holidayRow).getByText(/Classes:/).textContent).toContain("All classes");
  });

  it("creates an automatic discount using supported fields and Nairobi date-time conversion", async () => {
    renderPage();
    await screen.findByText("Summer Offer");

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: " Derby Saver " } });
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "A launch offer" } });
    fireEvent.change(screen.getByLabelText("Value (%)"), { target: { value: "15" } });
    fireEvent.change(screen.getByLabelText("Maximum discount amount (KES, optional)"), {
      target: { value: "400.50" },
    });
    fireEvent.change(screen.getByLabelText("Maximum tickets (optional)"), {
      target: { value: "25" },
    });
    fireEvent.change(screen.getByLabelText("Starts (Africa/Nairobi)"), {
      target: { value: "2099-03-01T10:00" },
    });
    fireEvent.change(screen.getByLabelText("Ends (Africa/Nairobi)"), {
      target: { value: "2099-03-02T10:00" },
    });
    chooseOptions("Eligible matches (empty means all matches)", ["11"]);
    chooseOptions("Eligible ticket classes (empty means all classes)", ["2"]);

    fireEvent.click(screen.getByRole("button", { name: "Create discount" }));

    await waitFor(() => expect(discounts.create).toHaveBeenCalledTimes(1));
    expect(discounts.create).toHaveBeenCalledWith({
      name: "Derby Saver",
      description: "A launch offer",
      type: "PERCENTAGE",
      value: 15,
      maximumDiscountAmount: 400.5,
      maximumTickets: 25,
      startsAt: "2099-03-01T07:00:00.000Z",
      endsAt: "2099-03-02T07:00:00.000Z",
      active: true,
      allowStacking: false,
      matchIds: [11],
      ticketClassIds: [2],
    });
    expect((await screen.findByRole("status")).textContent).toContain("Discount created.");
  });

  it("loads the selected record into controlled edit fields when switching discounts", async () => {
    renderPage();
    await screen.findByText("Summer Offer");

    const firstRow = screen.getByRole("row", { name: /Summer Offer/ });
    fireEvent.click(within(firstRow).getByRole("button", { name: "Edit" }));
    await waitFor(() => {
      expect(screen.getByLabelText("Name").value).toBe("Summer Offer");
      expect(screen.getByLabelText("Value (%)").value).toBe("15");
    });

    const secondRow = screen.getByRole("row", { name: /Holiday Deal/ });
    fireEvent.click(within(secondRow).getByRole("button", { name: "Edit" }));
    await waitFor(() => {
      expect(screen.getByLabelText("Name").value).toBe("Holiday Deal");
      expect(screen.getByLabelText("Value (KES)").value).toBe("250");
      expect(screen.getByLabelText("Eligible matches (empty means all matches)").value).toBe("");
      expect(
        screen.getByLabelText("Eligible matches (empty means all matches)").selectedOptions,
      ).toHaveLength(0);
    });
  });

  it("saves edits with the existing update endpoint", async () => {
    renderPage();
    await screen.findByText("Summer Offer");
    const row = screen.getByRole("row", { name: /Summer Offer/ });
    fireEvent.click(within(row).getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Updated Derby Saver" } });
    fireEvent.change(screen.getByLabelText("Value (%)"), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "Save discount" }));

    await waitFor(() => expect(discounts.update).toHaveBeenCalledTimes(1));
    expect(discounts.update).toHaveBeenCalledWith(
      31,
      expect.objectContaining({
        name: "Updated Derby Saver",
        value: 20,
        startsAt: "2099-01-01T07:00:00.000Z",
        endsAt: "2099-01-31T20:00:00.000Z",
      }),
    );
    expect((await screen.findByRole("status")).textContent).toContain("Discount updated.");
  });

  it("updates a discount through the existing update endpoint and confirms deactivation", async () => {
    renderPage();
    await screen.findByText("Summer Offer");

    fireEvent.click(screen.getByRole("button", { name: "Deactivate Summer Offer" }));
    await waitFor(() => expect(discounts.update).toHaveBeenCalledTimes(1));
    expect(discounts.update).toHaveBeenCalledWith(
      31,
      expect.objectContaining({ name: "Summer Offer", active: false, matchIds: [11], ticketClassIds: [2] }),
    );
    expect((await screen.findByRole("status")).textContent).toContain("Summer Offer deactivated.");

    fireEvent.click(screen.getByRole("button", { name: "Activate Holiday Deal" }));
    await waitFor(() => expect(discounts.update).toHaveBeenCalledTimes(2));
    expect(discounts.update.mock.calls[1][1]).toEqual(
      expect.objectContaining({ name: "Holiday Deal", active: true }),
    );
  });

  it("rejects invalid percentage, date order and ticket limits before calling the API", async () => {
    renderPage();
    await screen.findByText("Summer Offer");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Invalid" } });
    fireEvent.change(screen.getByLabelText("Value (%)"), { target: { value: "101" } });
    fireEvent.change(screen.getByLabelText("Starts (Africa/Nairobi)"), {
      target: { value: "2099-03-02T10:00" },
    });
    fireEvent.change(screen.getByLabelText("Ends (Africa/Nairobi)"), {
      target: { value: "2099-03-01T10:00" },
    });
    fireEvent.change(screen.getByLabelText("Maximum tickets (optional)"), {
      target: { value: "2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create discount" }));

    expect((await screen.findByRole("alert")).textContent).toContain("cannot exceed 100%");
    fireEvent.change(screen.getByLabelText("Value (%)"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Create discount" }));
    expect((await screen.findByRole("alert")).textContent).toContain("end time must be after");

    fireEvent.change(screen.getByLabelText("Ends (Africa/Nairobi)"), {
      target: { value: "2099-03-03T10:00" },
    });
    fireEvent.change(screen.getByLabelText("Maximum tickets (optional)"), {
      target: { value: "1.5" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create discount" }));
    expect((await screen.findByRole("alert")).textContent).toContain("between 1 and 2,147,483,647");
    expect(discounts.create).not.toHaveBeenCalled();
  });

  it.each(["EARLY_BIRD", "LATE_PURCHASE"])(
    "caps %s percentage values consistently with reservation calculations",
    async (type) => {
      renderPage();
      await screen.findByText("Summer Offer");
      fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Invalid percent" } });
      fireEvent.change(screen.getByLabelText(/Discount type/), { target: { value: type } });
      fireEvent.change(screen.getByLabelText("Value (%)"), { target: { value: "101" } });
      fireEvent.click(screen.getByRole("button", { name: "Create discount" }));

      expect((await screen.findByRole("alert")).textContent).toContain("cannot exceed 100%");
      expect(discounts.create).not.toHaveBeenCalled();
    },
  );

  it("rejects amounts and ticket limits that exceed the backend numeric types", async () => {
    renderPage();
    await screen.findByText("Summer Offer");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Overflow amount" } });
    fireEvent.change(screen.getByLabelText(/Discount type/), {
      target: { value: "FIXED_AMOUNT" },
    });
    fireEvent.change(screen.getByLabelText("Value (KES)"), {
      target: { value: "10000000000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create discount" }));
    expect((await screen.findByRole("alert")).textContent).toContain("maximum supported decimal value");
    expect(discounts.create).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Value (KES)"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Maximum tickets (optional)"), {
      target: { value: "2147483648" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create discount" }));
    expect((await screen.findByRole("alert")).textContent).toContain("between 1 and 2,147,483,647");
    expect(discounts.create).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Value (KES)"), {
      target: { value: "9999999999.99" },
    });
    fireEvent.change(screen.getByLabelText("Maximum tickets (optional)"), {
      target: { value: "2147483647" },
    });
    fireEvent.change(screen.getByLabelText("Starts (Africa/Nairobi)"), {
      target: { value: "2099-03-01T10:00" },
    });
    fireEvent.change(screen.getByLabelText("Ends (Africa/Nairobi)"), {
      target: { value: "2099-03-02T10:00" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create discount" }));
    await waitFor(() => expect(discounts.create).toHaveBeenCalledTimes(1));
    expect(discounts.create).toHaveBeenCalledWith(
      expect.objectContaining({
        value: 9_999_999_999.99,
        maximumTickets: 2_147_483_647,
      }),
    );
  });

  it("reports a useful validation error when a validity date is missing", async () => {
    renderPage();
    await screen.findByText("Summer Offer");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Missing end date" } });
    fireEvent.change(screen.getByLabelText("Value (%)"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Starts (Africa/Nairobi)"), {
      target: { value: "2099-03-01T10:00" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create discount" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Enter valid discount start and end date-times.",
    );
    expect(discounts.create).not.toHaveBeenCalled();
  });

  it("shows loading, empty and API error states", async () => {
    discounts.list.mockReturnValueOnce(new Promise(() => {}));
    getMatches.mockReturnValueOnce(new Promise(() => {}));
    getTicketClasses.mockReturnValueOnce(new Promise(() => {}));
    const pending = renderPage();
    expect(screen.getByText("Loading discounts")).toBeTruthy();
    pending.unmount();

    discounts.list.mockResolvedValueOnce([]);
    renderPage();
    expect(await screen.findByText("No discounts have been created.")).toBeTruthy();
    cleanup();

    discounts.list.mockRejectedValueOnce(new Error("Discount API unavailable"));
    renderPage();
    expect(await screen.findByText("Discounts unavailable")).toBeTruthy();
    expect(screen.getByText("Discount API unavailable")).toBeTruthy();
  });
});
