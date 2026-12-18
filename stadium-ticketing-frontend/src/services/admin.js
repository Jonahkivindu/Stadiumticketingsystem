import { api } from "./api.js";
import { fromStadiumDateTimeInput } from "../utils/matchDateTime.js";

export function getAdminDashboard(config) {
  return api.get("/admin/reports", config);
}

export function getMatches(config) {
  return api.get("/admin/matches", config);
}

export function getMatch(matchId, config) {
  return api.get(`/admin/matches`, config).then((matches) =>
    Array.isArray(matches)
      ? matches.find((match) => String(match.id) === String(matchId)) ?? null
      : null,
  );
}

export function serializeMatchRequest(match) {
  return {
    title: String(match.title ?? "").trim(),
    description: String(match.description ?? "").trim() || null,
    kickoffAt: match.kickoffAt
      ? fromStadiumDateTimeInput(match.kickoffAt)
      : null,
    salesOpenAt: match.salesOpenAt
      ? fromStadiumDateTimeInput(match.salesOpenAt)
      : null,
    salesCloseAt: match.salesCloseAt
      ? fromStadiumDateTimeInput(match.salesCloseAt)
      : null,
  };
}

export function createMatch(match) {
  return api.post("/admin/matches", serializeMatchRequest(match));
}

export function updateMatch(matchId, match) {
  return api.put(`/admin/matches/${encodeURIComponent(matchId)}`, serializeMatchRequest(match));
}

function postMatchAction(matchId, action) {
  return api.post(`/admin/matches/${encodeURIComponent(matchId)}/${action}`);
}

export function publishMatch(matchId) {
  return postMatchAction(matchId, "publish");
}

export function unpublishMatch(matchId) {
  return postMatchAction(matchId, "unpublish");
}

export function postponeMatch(matchId) {
  return postMatchAction(matchId, "postpone");
}

export function completeMatch(matchId) {
  return postMatchAction(matchId, "complete");
}

export function cancelMatch(matchId) {
  return postMatchAction(matchId, "cancel");
}

export function rescheduleMatch(matchId, schedule) {
  return api.put(`/admin/matches/${encodeURIComponent(matchId)}/reschedule`, {
    kickoffAt: schedule.kickoffAt,
    salesOpenAt: schedule.salesOpenAt,
    salesCloseAt: schedule.salesCloseAt,
  });
}

export function getStadium(stadiumId = 1, config) {
  return api.get("/stadium", config);
}
export function getStands(config) {
  return api.get("/admin/stands", config);
}
export function getSections(config) {
  return api.get("/admin/sections", config);
}
export function getRows(config) {
  return api.get("/admin/sections", config);
}
export function getSeats(config) {
  return api.get("/admin/seats", config);
}

export function updateSeatStatus(seatId, status) {
  return api.patch(`/admin/seats/${encodeURIComponent(seatId)}/status`, { status });
}

export function getMatchInventory(matchId, config) {
  return api.get(`/matches/${encodeURIComponent(matchId)}/seat-map`, config);
}

export function getTicketClasses(config) {
  return api.get("/admin/ticket-classes", config);
}
export function getMatchPrices(matchId, config) {
  return api.get(`/matches/${encodeURIComponent(matchId)}/prices`, config);
}
export function configureTicketPrice(matchId, classId, price) {
  return api.put("/admin/matches/" + encodeURIComponent(matchId) + "/prices", {
    ticketClassId: classId,
    price: price.ticketPrice,
  });
}

export function getStaff(config) {
  return api.get("/admin/staff", config);
}

export function getStaffRoles() {
  return Promise.resolve([
    { roleId: "STADIUM_ADMIN", roleName: "STADIUM_ADMIN" },
    { roleId: "TICKETING_MANAGER", roleName: "TICKETING_MANAGER" },
    { roleId: "FINANCE_OFFICER", roleName: "FINANCE_OFFICER" },
    { roleId: "GATE_ATTENDANT", roleName: "GATE_ATTENDANT" },
    { roleId: "CUSTOMER_SUPPORT", roleName: "CUSTOMER_SUPPORT" },
    { roleId: "REPORTING_OFFICER", roleName: "REPORTING_OFFICER" },
  ]);
}
export function createStaff(staff) {
  return api.post("/admin/staff", {
    fullName: staff.fullName || [staff.firstName, staff.lastName].filter(Boolean).join(" ").trim(),
    email: staff.email,
    phoneNumber: staff.phoneNumber,
    password: staff.password,
    staffRole: staff.staffRole || staff.roleId,
  });
}

export function updateStaffStatus(userId, status) {
  return api.patch(`/admin/staff/${encodeURIComponent(userId)}/status`, { status });
}

export function resetStaffPassword(userId, newPassword) {
  return api.patch(`/admin/staff/${encodeURIComponent(userId)}/password`, { newPassword });
}

export function updateStaffRole(userId, staffRole) {
  return api.patch(`/admin/staff/${encodeURIComponent(userId)}/role`, { staffRole });
}
