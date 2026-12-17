const reservationStatusLabels = Object.freeze({
  HELD: "Held",
  PAYMENT_PENDING: "Payment pending",
  CONFIRMED: "Confirmed",
  EXPIRED: "Expired",
  CANCELLED: "Cancelled",
});

export function isValidReservationRecord(reservation) {
  return (
    reservation &&
    Number.isSafeInteger(Number(reservation.id)) &&
    Number(reservation.id) > 0 &&
    typeof reservation.reference === "string" &&
    reservation.reference.trim().length > 0 &&
    Number.isSafeInteger(Number(reservation.matchId)) &&
    Number(reservation.matchId) > 0 &&
    Number.isSafeInteger(Number(reservation.seatId)) &&
    Number(reservation.seatId) > 0 &&
    typeof reservation.status === "string" &&
    reservation.status.trim().length > 0
  );
}

export function getReservationStatusLabel(status) {
  const normalized = String(status || "").trim().toUpperCase();
  return reservationStatusLabels[normalized] || normalized.replaceAll("_", " ") || "Status unavailable";
}

export function getReservationGroup(status) {
  const normalized = String(status || "").trim().toUpperCase();
  if (normalized === "HELD" || normalized === "PAYMENT_PENDING") return "active";
  if (normalized === "CONFIRMED") return "confirmed";
  if (normalized === "CANCELLED" || normalized === "EXPIRED") return "past";
  return "other";
}
