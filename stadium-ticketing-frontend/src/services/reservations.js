import { api } from "./api.js";

export function createReservation(request) {
  return api.post("/reservations", request);
}

export function getReservation(reservationId, config) {
  return api.get(`/reservations/${encodeURIComponent(reservationId)}`, config);
}

export function getCustomerReservations(config) {
  return api.get("/customers/me/reservations", config);
}

export function cancelReservation(reservationId) {
  return api.post(`/reservations/${encodeURIComponent(reservationId)}/cancel`);
}
