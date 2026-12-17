import { api } from "./api.js";

export function getCustomerWalletSummary(config) {
  return api.get("/customers/me/wallet", config);
}
export function getCustomerWalletTransactions(config) {
  return api.get("/customers/me/wallet/transactions", config);
}
