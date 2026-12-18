import { api } from "./api.js";

export const discounts = {
  list: (config) => api.get("/admin/discounts", config),
  create: (body) => api.post("/admin/discounts", body),
  update: (id, body) => api.put(`/admin/discounts/${encodeURIComponent(id)}`, body),
};

export const reservations = {
  list: (config) => api.get("/admin/reservations", config),
};

export const payments = {
  list: (config) => api.get("/admin/payments", config),
  unresolved: (config) => api.get("/admin/payments/unresolved", config),
  reconcile: (id) => api.post(`/admin/payments/${encodeURIComponent(id)}/reconcile`),
  manualReview: (id, note) => api.post(
    `/admin/payments/${encodeURIComponent(id)}/manual-review`,
    { note },
  ),
};

export const refunds = {
  list: (config) => api.get("/admin/refunds", config),
  review: (id, config) => api.get(`/admin/refunds/${encodeURIComponent(id)}/review`, config),
  approve: (id) => api.post(`/admin/refunds/${encodeURIComponent(id)}/approve`),
  reject: (id, reason) => api.post(`/admin/refunds/${encodeURIComponent(id)}/reject`, { reason }),
  resolve: (id, body) => api.post(`/admin/refunds/${encodeURIComponent(id)}/manual-resolution`, body),
  forCustomer: (customerId, config) => api.get(
    `/admin/customers/${encodeURIComponent(customerId)}/refunds`,
    config,
  ),
  requestForCustomer: (customerId, paymentId, reason) => api.post(
    `/admin/customers/${encodeURIComponent(customerId)}/payments/${encodeURIComponent(paymentId)}/refund-requests`,
    { reason },
  ),
};

export const customers = {
  search: (q, config) => api.get("/admin/customers", {
    ...config,
    params: q ? { q } : undefined,
  }),
  updateStatus: (id, status) => api.patch(
    `/admin/customers/${encodeURIComponent(id)}/status`,
    { status },
  ),
};

export const gateAttendants = {
  list: (config) => api.get("/admin/gate-attendants", config),
  create: (body) => api.post("/admin/gate-attendants", body),
};

export const reports = {
  summary: (config) => api.get("/admin/reports", config),
  financial: (config) => api.get("/admin/reports/financial", config),
  sales: (config) => api.get("/admin/reports/sales", config),
  attendance: (config) => api.get("/admin/reports/attendance", config),
  refunds: (config) => api.get("/admin/reports/refunds", config),
  wallets: (config) => api.get("/admin/reports/wallets", config),
};

export const audit = {
  list: (config) => api.get("/admin/audit-logs", config),
};
