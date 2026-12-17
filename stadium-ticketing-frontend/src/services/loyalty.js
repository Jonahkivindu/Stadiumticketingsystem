import { api } from "./api.js";

export function getCustomerLoyaltySummary(config) {
  return api.get("/customers/me/loyalty", config);
}
