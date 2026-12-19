export const GATE_SCAN_RESULTS = [
  "VALID",
  "ALREADY_USED",
  "INVALID_TICKET",
  "CANCELLED",
  "EXPIRED",
  "WRONG_MATCH",
  "MATCH_CANCELLED",
  "MATCH_POSTPONED",
  "MATCH_COMPLETED",
  "MATCH_NOT_ACTIVE",
  "REDEEMED",
];

const SCAN_RESULT_LABELS = {
  VALID: "Accepted",
  ALREADY_USED: "Duplicate",
  INVALID_TICKET: "Invalid ticket",
  CANCELLED: "Cancelled ticket",
  EXPIRED: "Expired ticket",
  WRONG_MATCH: "Wrong match",
  MATCH_CANCELLED: "Match cancelled",
  MATCH_POSTPONED: "Match postponed",
  MATCH_COMPLETED: "Match completed",
  MATCH_NOT_ACTIVE: "Match not active",
  REDEEMED: "Ticket no longer valid",
};

function normalizeResult(result) {
  return String(result || "").toUpperCase();
}

export function getGateScanLabel(result) {
  const normalized = normalizeResult(result);
  return SCAN_RESULT_LABELS[normalized] || (normalized ? normalized.replace(/_/g, " ") : "Status unavailable");
}

export function getGateScanTone(result) {
  const normalized = normalizeResult(result);
  if (normalized === "VALID") return "accepted";
  if (normalized === "ALREADY_USED" || normalized === "CANCELLED" || normalized === "MATCH_CANCELLED") {
    return "warning";
  }
  return "rejected";
}

export function getGateScanStatistics(scans) {
  const statistics = {
    total: scans.length,
    accepted: 0,
    duplicates: 0,
    invalid: 0,
    cancelled: 0,
    other: 0,
  };

  for (const scan of scans) {
    const result = normalizeResult(scan?.result);
    if (result === "VALID") statistics.accepted += 1;
    else if (result === "ALREADY_USED") statistics.duplicates += 1;
    else if (result === "INVALID_TICKET") statistics.invalid += 1;
    else if (result === "CANCELLED" || result === "MATCH_CANCELLED") statistics.cancelled += 1;
    else statistics.other += 1;
  }

  return statistics;
}

function localDateValue(value) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function filterGateScans(scans, { search = "", result = "ALL", from = "", to = "" } = {}) {
  const query = search.trim().toLowerCase();
  return scans.filter((scan) => {
    const scanResult = normalizeResult(scan?.result);
    if (result !== "ALL" && scanResult !== result) return false;

    const scannedDate = localDateValue(scan?.scannedAt);
    if ((from || to) && !scannedDate) return false;
    if (from && scannedDate < from) return false;
    if (to && scannedDate > to) return false;

    if (!query) return true;
    const searchable = [
      scan?.ticketNumber,
      scan?.result,
      scan?.matchId,
      scan?.matchId == null ? null : `match #${scan.matchId}`,
      scan?.matchId == null ? null : `match ${scan.matchId}`,
      scan?.deviceReference,
    ].filter(Boolean).join(" ").toLowerCase();
    return searchable.includes(query);
  });
}

export function formatGateScanTime(value) {
  if (!value) return "Time unavailable";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Time unavailable";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}
