const ticketStatusLabels = Object.freeze({
  VALID: "Valid",
  USED: "Used",
  REFUND_PENDING: "Refund pending",
  REFUNDED: "Refunded",
  ROLLOVER_PENDING: "Rollover pending",
  ROLLED_OVER: "Rolled over",
});

export function isValidTicketDetail(ticket, ticketId) {
  return (
    ticket &&
    Number.isSafeInteger(Number(ticket.id)) &&
    Number(ticket.id) > 0 &&
    String(ticket.id) === String(ticketId) &&
    (ticket.matchId == null || (Number.isSafeInteger(Number(ticket.matchId)) && Number(ticket.matchId) > 0)) &&
    typeof ticket.ticketNumber === "string" &&
    ticket.ticketNumber.trim().length > 0 &&
    typeof ticket.status === "string" &&
    ticket.status.trim().length > 0 &&
    (ticket.qrToken == null || typeof ticket.qrToken === "string")
  );
}

export function toTicketListItem(ticket) {
  if (
    !ticket ||
    !Number.isSafeInteger(Number(ticket.id)) ||
    Number(ticket.id) <= 0 ||
    typeof ticket.ticketNumber !== "string" ||
    !ticket.ticketNumber.trim() ||
    typeof ticket.status !== "string" ||
    !ticket.status.trim()
  ) {
    throw new Error("The ticket service returned an unexpected ticket record.");
  }

  const {
    id,
    ticketNumber,
    matchId,
    matchTitle,
    kickoffAt,
    stadium,
    ticketClass,
    stand,
    section,
    row,
    seatNumber,
    seatCode,
    originalPrice,
    discountName,
    discountAmount,
    finalPrice,
    status,
    issuedAt,
    scannedAt,
  } = ticket;

  return {
    id,
    ticketNumber,
    matchId,
    matchTitle,
    kickoffAt,
    stadium,
    ticketClass,
    stand,
    section,
    row,
    seatNumber,
    seatCode,
    originalPrice,
    discountName,
    discountAmount,
    finalPrice,
    status,
    issuedAt,
    scannedAt,
  };
}

export function getTicketStatusLabel(status) {
  const normalized = String(status || "").trim().toUpperCase();
  return ticketStatusLabels[normalized] || normalized.replaceAll("_", " ") || "Status unavailable";
}

export function getTicketGroup(status) {
  const normalized = String(status || "").trim().toUpperCase();
  if (normalized === "VALID") return "valid";
  if (normalized === "USED") return "used";
  return "unavailable";
}

export function getTicketStatusTone(status) {
  const group = getTicketGroup(status);
  if (group === "valid") return "valid";
  if (group === "used") return "used";
  if (String(status || "").toUpperCase() === "REFUND_PENDING") return "pending";
  return "unavailable";
}
