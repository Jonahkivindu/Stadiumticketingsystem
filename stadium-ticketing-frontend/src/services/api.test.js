import axios from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, apiClient, configureApiAuth } from "./api.js";

function responseFor(config, { status = 200, data = { ok: true } } = {}) {
  return {
    config,
    data,
    headers: {},
    status,
    statusText: status === 204 ? "No Content" : "OK",
  };
}

afterEach(() => {
  configureApiAuth();
  vi.restoreAllMocks();
});

describe("API client", () => {
  it("serializes JSON bodies and sends the expected headers", async () => {
    let capturedConfig;
    const adapter = vi.fn(async (config) => {
      capturedConfig = config;
      return responseFor(config, { data: { id: 8 } });
    });

    await expect(api.post("/reservations", { seatId: 12 }, { adapter })).resolves.toEqual({ id: 8 });

    expect(capturedConfig.headers.get("Accept")).toBe("application/json");
    expect(capturedConfig.headers.get("Content-Type")).toBe("application/json");
    expect(JSON.parse(capturedConfig.data)).toEqual({ seatId: 12 });
  });

  it("supports GET, POST, PUT, PATCH, and DELETE methods", async () => {
    const methods = [];
    const adapter = vi.fn(async (config) => {
      methods.push(config.method);
      return responseFor(config);
    });

    await api.get("/resource", { adapter });
    await api.post("/resource", {}, { adapter });
    await api.put("/resource/1", {}, { adapter });
    await api.patch("/resource/1", {}, { adapter });
    await api.delete("/resource/1", { adapter });

    expect(methods).toEqual(["get", "post", "put", "patch", "delete"]);
  });

  it("does not JSON-serialize FormData or Blob bodies", async () => {
    let capturedConfig;
    const adapter = vi.fn(async (config) => {
      capturedConfig = config;
      return responseFor(config);
    });
    const formData = new FormData();
    formData.append("upload", new Blob(["sample"]), "sample.txt");

    await apiClient.post("/uploads", formData, { adapter });

    expect(capturedConfig.data).toBe(formData);
    expect(capturedConfig.headers.get("Content-Type")).not.toBe("application/json");

    const blob = new Blob(["ticket"]);
    await apiClient.post("/uploads", blob, { adapter });
    expect(capturedConfig.data).toBe(blob);
  });

  it("returns an empty result for HTTP 204 without JSON parsing", async () => {
    const adapter = vi.fn(async (config) => responseFor(config, { status: 204, data: "" }));

    await expect(api.delete("/reservations/12", { adapter })).resolves.toBe("");
  });

  it("attaches a bearer token from the configured provider", async () => {
    const adapter = vi.fn(async (config) => responseFor(config));
    configureApiAuth({ accessTokenProvider: async () => "session-access-token" });

    await api.get("/customers/me", { adapter });

    expect(adapter.mock.calls[0][0].headers.get("Authorization")).toBe(
      "Bearer session-access-token",
    );
  });

  it("does not send an expired access token to public authentication endpoints", async () => {
    let capturedConfig;
    const adapter = vi.fn(async (config) => {
      capturedConfig = config;
      return responseFor(config);
    });
    configureApiAuth({ accessTokenProvider: async () => "expired-session-token" });

    await api.post("/auth/refresh", { refreshToken: "rotating-refresh-token" }, { adapter });

    expect(capturedConfig.headers.get("Authorization")).toBeUndefined();
  });

  it("refreshes once after 401 and retries with the returned access token", async () => {
    const refreshHandler = vi.fn(async () => "refreshed-access-token");
    const seenAuthorization = [];
    const adapter = vi.fn(async (config) => {
      seenAuthorization.push(config.headers.get("Authorization"));
      if (seenAuthorization.length === 1) {
        throw new axios.AxiosError(
          "Unauthorized",
          "ERR_BAD_REQUEST",
          config,
          null,
          responseFor(config, { status: 401, data: { code: "UNAUTHORIZED" } }),
        );
      }
      return responseFor(config, { data: { active: true } });
    });
    configureApiAuth({
      accessTokenProvider: async () => "expired-access-token",
      refreshHandler,
    });

    await expect(api.get("/customers/me", { adapter })).resolves.toEqual({ active: true });

    expect(refreshHandler).toHaveBeenCalledOnce();
    expect(seenAuthorization).toEqual([
      "Bearer expired-access-token",
      "Bearer refreshed-access-token",
    ]);
  });

  it("preserves HTTP status and backend error details", async () => {
    const adapter = vi.fn(async (config) => {
      throw new axios.AxiosError(
        "Request failed",
        "ERR_BAD_REQUEST",
        config,
        null,
        responseFor(config, {
          status: 422,
          data: { code: "VALIDATION_ERROR", message: "Invalid request", fieldErrors: ["seatId"] },
        }),
      );
    });

    await expect(api.post("/reservations", {}, { adapter })).rejects.toMatchObject({
      name: "ApiError",
      status: 422,
      code: "VALIDATION_ERROR",
      message: "Invalid request",
      details: { fieldErrors: ["seatId"] },
    });
  });
});
