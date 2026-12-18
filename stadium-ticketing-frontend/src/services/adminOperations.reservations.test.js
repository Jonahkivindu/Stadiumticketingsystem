import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./api.js", () => ({
  api: { get: vi.fn() },
}));

import { api } from "./api.js";
import { reservations } from "./adminOperations.js";

afterEach(() => vi.clearAllMocks());

describe("admin reservations API", () => {
  it("uses the existing admin reservation list endpoint", () => {
    const config = { signal: new AbortController().signal };

    reservations.list(config);

    expect(api.get).toHaveBeenCalledWith("/admin/reservations", config);
  });
});
