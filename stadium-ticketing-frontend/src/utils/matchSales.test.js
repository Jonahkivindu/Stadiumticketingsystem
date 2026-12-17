import { describe, expect, it } from "vitest";
import { getMatchSalesState } from "./matchSales.js";

const now = new Date("2026-11-26T12:00:00Z");
const match = {
  kickoffAt: "2026-12-12T13:00:00Z",
  salesOpenAt: "2026-11-20T09:00:00Z",
  salesCloseAt: "2026-12-12T12:00:00Z",
  matchStatus: "SCHEDULED",
  publicationStatus: "PUBLISHED",
};

describe("match ticket sales state", () => {
  it("opens sales only within a published scheduled event's sales window", () => {
    expect(getMatchSalesState(match, now)).toBe("open");
    expect(getMatchSalesState({ ...match, salesOpenAt: "2026-11-27T09:00:00Z" }, now)).toBe("upcoming");
    expect(getMatchSalesState({ ...match, salesCloseAt: "2026-11-26T11:00:00Z" }, now)).toBe("closed");
  });

  it("closes ticket sales for unpublished, unscheduled, or past events", () => {
    expect(getMatchSalesState({ ...match, publicationStatus: "DRAFT" }, now)).toBe("closed");
    expect(getMatchSalesState({ ...match, matchStatus: "CANCELLED" }, now)).toBe("closed");
    expect(getMatchSalesState({ ...match, kickoffAt: "2026-11-26T11:00:00Z" }, now)).toBe("closed");
  });
});
