import { api } from "./api.js";

export function getCustomerAccount(config) {
  return api.get("/customers/me", config);
}
export function updateCustomerProfile(profile) {
  return api.put("/customers/me", profile);
}

export function changeCustomerPassword(passwords) {
  return api.post("/auth/change-password", passwords);
}
