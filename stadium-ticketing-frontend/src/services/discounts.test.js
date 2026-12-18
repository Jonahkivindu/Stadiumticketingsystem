import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./api.js", () => ({
  api: { get: vi.fn() },
}));

import { api } from "./api.js";
import { getAvailableDiscounts } from "./discounts.js";

afterEach(() => vi.clearAllMocks());

describe("public discounts service", () => {
  it("uses the existing public endpoint and forwards request options", () => {
    const config = { signal: new AbortController().signal };
    api.get.mockResolvedValue([]);

    getAvailableDiscounts(config);

    expect(api.get).toHaveBeenCalledWith("/discounts", config);
  });
});
