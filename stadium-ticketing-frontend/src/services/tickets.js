import { api } from "./api.js";

function normalizeTicket(ticket) {
  if (!ticket || typeof ticket !== "object") return ticket;
  const rawStatus = String(ticket.status ?? ticket.ticketStatus ?? "").toUpperCase();
  const status = rawStatus === "ACTIVE" ? "VALID"
    : rawStatus === "SCANNED" ? "USED"
    : rawStatus;
  return {
    id: ticket.id ?? ticket.ticketId ?? null,
    ticketNumber: ticket.ticketNumber ?? ticket.ticketReference ?? null,
    matchId: ticket.matchId ?? null,
    matchTitle: ticket.matchTitle ?? null,
    kickoffAt: ticket.kickoffAt ?? (ticket.matchDate && ticket.kickoffTime
      ? `${ticket.matchDate}T${ticket.kickoffTime}`
      : null),
    stadium: ticket.stadium ?? null,
    ticketClass: ticket.ticketClass ?? null,
    stand: ticket.standName ?? ticket.stand ?? null,
    section: ticket.sectionName ?? ticket.section ?? null,
    row: ticket.rowName ?? ticket.row ?? null,
    seatNumber: ticket.seatNumber ?? null,
    seatCode: ticket.seatCode ?? ([ticket.rowName, ticket.seatNumber].filter(Boolean).join("-") || null),
    status,
    issuedAt: ticket.issuedAt ?? null,
    scannedAt: ticket.scannedAt ?? null,
  };
}

export function getCustomerTickets(config) {
  return api.get("/customers/me/tickets", config).then((tickets) =>
    Array.isArray(tickets) ? tickets.map(normalizeTicket) : tickets,
  );
}

export function getTicket(ticketId, config) {
  return api.get(`/tickets/${encodeURIComponent(ticketId)}`, config);
}

export function verifyTicketQr(request, config) {
  return api.post("/gate/scans/validate", request, config);
}

export function getRecentGateScans(config) {
  return api.get("/gate/scans/recent", config);
}

export function getGateScan(scanId, config) {
  return api.get(`/gate/scans/${encodeURIComponent(scanId)}`, config);
}
