import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./api.js", () => ({
  api: {
    get: vi.fn(),
    put: vi.fn(),
  },
}));

import { api } from "./api.js";
import {
  configureTicketPrice,
  getMatchPrices,
  getMatches,
  getTicketClasses,
} from "./admin.js";

afterEach(() => vi.clearAllMocks());

describe("admin ticket-pricing API", () => {
  it("uses the existing admin match and ticket-class reads", async () => {
    api.get.mockResolvedValue([]);
    const config = { signal: new AbortController().signal };

    await getMatches(config);
    await getTicketClasses(config);

    expect(api.get.mock.calls).toEqual([
      ["/admin/matches", config],
      ["/admin/ticket-classes", config],
    ]);
  });

  it("reads public prices by match and upserts KES price by class", async () => {
    api.get.mockResolvedValue([]);
    api.put.mockResolvedValue({});

    await getMatchPrices(21);
    await configureTicketPrice(21, 3, { ticketPrice: "6250.50" });

    expect(api.get).toHaveBeenCalledWith("/matches/21/prices", undefined);
    expect(api.put).toHaveBeenCalledWith("/admin/matches/21/prices", {
      ticketClassId: 3,
      price: "6250.50",
    });
  });
});
