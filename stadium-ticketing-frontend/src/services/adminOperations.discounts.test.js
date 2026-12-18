import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./api.js", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
  },
}));

import { api } from "./api.js";
import { discounts } from "./adminOperations.js";

afterEach(() => vi.clearAllMocks());

describe("admin discount API wrappers", () => {
  it("uses the existing discounts list endpoint and forwards request options", () => {
    const config = { signal: new AbortController().signal };

    discounts.list(config);

    expect(api.get).toHaveBeenCalledWith("/admin/discounts", config);
  });

  it("uses the existing create and update endpoints with supported request bodies", () => {
    const body = {
      name: "Summer Offer",
      description: null,
      type: "PERCENTAGE",
      value: 15,
      maximumDiscountAmount: null,
      maximumTickets: null,
      startsAt: "2099-01-01T07:00:00.000Z",
      endsAt: "2099-01-31T20:00:00.000Z",
      active: true,
      allowStacking: false,
      matchIds: [],
      ticketClassIds: [],
    };

    discounts.create(body);
    discounts.update(31, body);

    expect(api.post).toHaveBeenCalledWith("/admin/discounts", body);
    expect(api.put).toHaveBeenCalledWith("/admin/discounts/31", body);
  });

  it("preserves backend errors for the page to report", async () => {
    const apiError = new Error("Discount update rejected");
    api.put.mockRejectedValue(apiError);

    await expect(discounts.update(31, {})).rejects.toBe(apiError);
  });
});
