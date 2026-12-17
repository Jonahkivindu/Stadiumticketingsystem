import { describe, expect, it } from "vitest";
import { getAuthErrorMessage } from "./authErrors.js";

describe("authentication error messages", () => {
  it("maps backend authentication codes to a clear message", () => {
    expect(
      getAuthErrorMessage({ code: "INVALID_CREDENTIALS", message: "INVALID_CREDENTIALS" }),
    ).toContain("email or password");
  });

  it("surfaces field-level validation details returned by the backend", () => {
    expect(
      getAuthErrorMessage({
        status: 422,
        code: "VALIDATION_ERROR",
        details: { errors: { phoneNumber: "must match the required format" } },
      }),
    ).toBe("phone number: must match the required format");
  });
});
