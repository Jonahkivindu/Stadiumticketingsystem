import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./api.js", () => ({
  api: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}));

import { api } from "./api.js";
import {
  getMatchInventory,
  getSeats,
  getSections,
  getStadium,
  getStands,
  getTicketClasses,
  updateSeatStatus,
} from "./admin.js";

afterEach(() => vi.clearAllMocks());

describe("admin stadium API", () => {
  it("uses the existing stadium, layout and ticket-class read endpoints", async () => {
    api.get.mockResolvedValue([]);
    const config = { signal: new AbortController().signal };

    await getStadium(1, config);
    await getStands(config);
    await getSections(config);
    await getSeats(config);
    await getTicketClasses(config);

    expect(api.get.mock.calls).toEqual([
      ["/stadium", config],
      ["/admin/stands", config],
      ["/admin/sections", config],
      ["/admin/seats", config],
      ["/admin/ticket-classes", config],
    ]);
  });

  it("uses the existing safe seat status and match inventory endpoints", async () => {
    api.patch.mockResolvedValue({ seatId: "seat/1", status: "UNAVAILABLE" });
    api.get.mockResolvedValue([]);

    await updateSeatStatus("seat/1", "UNAVAILABLE");
    await getMatchInventory(27);

    expect(api.patch).toHaveBeenCalledWith(
      "/admin/seats/seat%2F1/status",
      { status: "UNAVAILABLE" },
    );
    expect(api.get).toHaveBeenCalledWith("/matches/27/seat-map", undefined);
  });
});
