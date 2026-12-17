import { api } from "./api.js";

export function getAdminDashboard(config) {
  return api.get("/admin/reports", config);
}

export function getMatches(config) {
  return api.get("/admin/matches", config);
}

export function getMatch(matchId, config) {
  return api.get(`/admin/matches`, config).then((matches) =>
    Array.isArray(matches)
      ? matches.find((match) => String(match.id ?? match.matchId) === String(matchId)) ?? null
      : null,
  );
}

export function createMatch(match) {
  return api.post("/admin/matches", {
    title: match.matchTitle,
    description: match.description || null,
    kickoffAt: new Date(`${match.matchDate}T${match.kickoffTime}:00`).toISOString(),
    salesOpenAt: match.salesOpenAt,
    salesCloseAt: match.salesCloseAt,
  });
}

export function getStadium(stadiumId = 1, config) {
  return api.get("/stadium", config);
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
