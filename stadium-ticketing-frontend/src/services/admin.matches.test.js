import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./api.js", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
  },
}));

import { api } from "./api.js";
import {
  cancelMatch,
  completeMatch,
  createMatch,
  getMatch,
  postponeMatch,
  publishMatch,
  rescheduleMatch,
  serializeMatchRequest,
  unpublishMatch,
  updateMatch,
} from "./admin.js";

afterEach(() => vi.clearAllMocks());

describe("admin match API", () => {
  it("serializes only MatchRequest fields using the stadium time zone", () => {
    expect(serializeMatchRequest({
      title: "  Cup Final  ",
      description: "  Evening fixture ",
      kickoffAt: "2027-01-15T20:45",
      salesOpenAt: "2027-01-10T09:00",
      salesCloseAt: "2027-01-15T20:00",
      homeTeam: "Ignored",
      matchStatus: "CANCELLED",
    })).toEqual({
      title: "Cup Final",
      description: "Evening fixture",
      kickoffAt: "2027-01-15T17:45:00.000Z",
      salesOpenAt: "2027-01-10T06:00:00.000Z",
      salesCloseAt: "2027-01-15T17:00:00.000Z",
    });
  });

  it("uses the backend match id and actual response fields", async () => {
    const backendMatch = {
      id: 27,
      title: "Final",
      kickoffAt: "2027-01-15T17:45:00Z",
      matchStatus: "SCHEDULED",
      publicationStatus: "DRAFT",
    };
    api.get.mockResolvedValue([backendMatch]);

    await expect(getMatch("27")).resolves.toEqual(backendMatch);
    expect(api.get).toHaveBeenCalledWith("/admin/matches", undefined);
  });

  it("maps create, update, and lifecycle actions to existing endpoints", async () => {
    api.post.mockResolvedValue({});
    api.put.mockResolvedValue({});
    const form = {
      title: "Final",
      kickoffAt: "2027-01-15T20:45",
      salesOpenAt: "",
      salesCloseAt: "",
      description: "",
    };

    await createMatch(form);
    await updateMatch(27, form);
    await publishMatch(27);
    await unpublishMatch(27);
    await postponeMatch(27);
    await completeMatch(27);
    await cancelMatch(27);
    await rescheduleMatch(27, {
      kickoffAt: "2027-01-20T17:45:00.000Z",
      salesOpenAt: null,
      salesCloseAt: null,
    });

    expect(api.post).toHaveBeenCalledWith("/admin/matches", expect.objectContaining({
      title: "Final",
      kickoffAt: "2027-01-15T17:45:00.000Z",
    }));
    expect(api.put).toHaveBeenCalledWith("/admin/matches/27", expect.objectContaining({
      title: "Final",
    }));
    expect(api.post.mock.calls.map(([path]) => path)).toEqual([
      "/admin/matches",
      "/admin/matches/27/publish",
      "/admin/matches/27/unpublish",
      "/admin/matches/27/postpone",
      "/admin/matches/27/complete",
      "/admin/matches/27/cancel",
    ]);
    expect(api.put).toHaveBeenLastCalledWith("/admin/matches/27/reschedule", {
      kickoffAt: "2027-01-20T17:45:00.000Z",
      salesOpenAt: null,
      salesCloseAt: null,
    });
  });
});
