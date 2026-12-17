import { api } from "./api.js";

function normalizePayment(payment) {
  if (!payment || typeof payment !== "object") return payment;
  return {
    ...payment,
    id: payment.id ?? payment.paymentId ?? null,
    reference: payment.reference ?? payment.paymentReference ?? null,
    status: String(payment.status ?? payment.paymentStatus ?? "").toUpperCase(),
    method: payment.method ?? payment.paymentMethod ?? null,
    amount: payment.amount ?? payment.totalAmount ?? null,
  };
}

export function checkoutReservation(reservationId, request) {
  return api.post(
    `/reservations/${encodeURIComponent(reservationId)}/checkout`,
    request,
  ).then(normalizePayment);
}
export function getPaymentStatus(paymentId, config) {
  return api.get(`/payments/${encodeURIComponent(paymentId)}/status`, config).then(normalizePayment);
}

export function getCustomerPayments(config) {
  return api.get("/customers/me/payments", config);
}
