import { api } from "./api.js";

export function login(credentials) {
  return api.post("/auth/login", credentials);
}

export function register(customer) {
  return api.post("/auth/register", customer);
}

export function refreshAccessToken(refreshToken) {
  return api.post("/auth/refresh", { refreshToken });
}

export function requestPasswordReset(email) {
  return api.post("/auth/forgot-password", { email });
}

export function resetPassword(token, newPassword) {
  return api.post("/auth/reset-password", { token, newPassword });
}

export function logout(refreshToken) {
  return api.post("/auth/logout", { refreshToken });
}
