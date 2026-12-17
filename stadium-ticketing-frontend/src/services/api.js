import axios from "axios";

const defaultBaseUrl = "http://localhost:8080/api/v1";
const baseURL = (import.meta.env.VITE_API_BASE_URL?.trim() || defaultBaseUrl).replace(/\/+$/, "");

let getAccessToken = async () => null;
let refreshSession = null;
let onUnauthorized = null;
let refreshInFlight = null;

export class ApiError extends Error {
  constructor(message, { status = null, code = null, details = null, cause } = {}) {
    super(message, { cause });
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const apiClient = axios.create({
  baseURL,
  headers: {
    Accept: "application/json",
  },
});

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function normalizeError(error) {
  if (error instanceof ApiError) return error;

  const response = error.response;
  const payload = response?.data;
  const message =
    (typeof payload?.message === "string" && payload.message) ||
    (typeof payload?.detail === "string" && payload.detail) ||
    (typeof payload === "string" && payload) ||
    error.message ||
    "The request could not be completed.";

  return new ApiError(message, {
    status: response?.status ?? null,
    code: payload?.code ?? null,
    details: payload ?? null,
    cause: error,
  });
}

function isAuthEndpoint(config) {
  return /\/auth\/(login|refresh|register|forgot-password|reset-password|change-password|logout)(?:\?|$)/.test(
    config.url || "",
  );
}

export function configureApiAuth({
  accessTokenProvider,
  refreshHandler,
  unauthorizedHandler,
} = {}) {
  getAccessToken =
    typeof accessTokenProvider === "function" ? accessTokenProvider : async () => null;
  refreshSession = typeof refreshHandler === "function" ? refreshHandler : null;
  onUnauthorized = typeof unauthorizedHandler === "function" ? unauthorizedHandler : null;
}

apiClient.interceptors.request.use(async (config) => {
  if (!config._retriedAfterRefresh && !isAuthEndpoint(config)) {
    const token = await getAccessToken();
    if (token) {
      config.headers.set("Authorization", `Bearer ${token}`);
    }
  }

  if (isPlainObject(config.data) || Array.isArray(config.data)) {
    config.headers.set("Content-Type", "application/json");
    config.data = JSON.stringify(config.data);
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;
    const shouldRefresh =
      error.response?.status === 401 &&
      config &&
      !config._retriedAfterRefresh &&
      !isAuthEndpoint(config) &&
      refreshSession;

    if (shouldRefresh) {
      config._retriedAfterRefresh = true;

      try {
        if (!refreshInFlight) {
          refreshInFlight = Promise.resolve()
            .then(() => refreshSession())
            .finally(() => {
              refreshInFlight = null;
            });
        }

        const accessToken = await refreshInFlight;
        if (!accessToken) {
          throw new Error("The session refresh handler did not return an access token.");
        }

        config.headers.set("Authorization", `Bearer ${accessToken}`);
        return apiClient(config);
      } catch (refreshError) {
        onUnauthorized?.();
        return Promise.reject(normalizeError(refreshError));
      }
    }

    if (error.response?.status === 401 && !isAuthEndpoint(config || {})) {
      onUnauthorized?.();
    }

    return Promise.reject(normalizeError(error));
  },
);

export const api = {
  get: (url, config) => apiClient.get(url, config).then(({ data }) => data),
  post: (url, body, config) => apiClient.post(url, body, config).then(({ data }) => data),
  put: (url, body, config) => apiClient.put(url, body, config).then(({ data }) => data),
  patch: (url, body, config) => apiClient.patch(url, body, config).then(({ data }) => data),
  delete: (url, config) => apiClient.delete(url, config).then(({ data }) => data),
};
