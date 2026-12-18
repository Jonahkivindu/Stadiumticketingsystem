import { api } from "./api.js";

export function getAvailableDiscounts(config) {
  return api.get("/discounts", config);
}
