const KEY = "gate-current-session-scans";

export function getGateSessionScans() {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function addGateSessionScan(scan) {
  const current = getGateSessionScans();
  const next = [scan, ...current].slice(0, 100);
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    return next;
  }
  return next;
}
