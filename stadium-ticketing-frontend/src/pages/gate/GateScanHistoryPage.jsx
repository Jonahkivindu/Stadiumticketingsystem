import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import PageHeader from "../../components/common/PageHeader.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getRecentGateScans } from "../../services/tickets.js";

export default function GateScanHistoryPage() {
  const [scans, setScans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  usePageTitle("Recent scans");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    getRecentGateScans({ signal: controller.signal })
      .then((response) => {
        if (!Array.isArray(response)) throw new Error("The gate scan-history service returned an unexpected response.");
        setScans(response);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError.message || "Scan history could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const visible = useMemo(() => scans.filter((scan) => {
    const accepted = String(scan.result || "").toUpperCase() === "VALID";
    const matchesFilter = filter === "all"
      || (filter === "accepted" && accepted)
      || (filter === "rejected" && !accepted);
    const searchable = [scan.ticketNumber, scan.result, scan.deviceReference]
      .filter(Boolean).join(" ").toLowerCase();
    return matchesFilter && (!search.trim() || searchable.includes(search.trim().toLowerCase()));
  }), [filter, scans, search]);

  return (
    <div className="gate-page">
      <PageHeader eyebrow="GATE HISTORY" title="Recent scans" description="Authoritative scan records returned by the backend." />
      <div className="gate-history-toolbar">
        <label><Search size={16} /><span className="visually-hidden">Search scan records</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search reference or status" /></label>
        <div role="group" aria-label="Filter scan results">
          {["all", "accepted", "rejected"].map((item) => (
            <button type="button" key={item} className={filter === item ? "active" : ""} aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>
          ))}
        </div>
      </div>
      {loading && <p className="gate-empty gate-empty--panel" role="status">Loading backend scan history…</p>}
      {error && <p className="admin-error" role="alert">{error}</p>}
      {!loading && !error && (visible.length === 0 ? (
        <p className="gate-empty gate-empty--panel">No backend scan records match this view.</p>
      ) : (
        <div className="gate-history-full">
          {visible.map((scan) => {
            const accepted = String(scan.result || "").toUpperCase() === "VALID";
            return (
              <article key={scan.scanId}>
                <span className={accepted ? "gate-history-badge gate-history-badge--accepted" : "gate-history-badge"}>{accepted ? "Valid" : "Rejected"}</span>
                <div>
                  <strong>{scan.ticketNumber || "Ticket reference unavailable"}</strong>
                  <small>Backend status: {scan.result || "Not supplied"}</small>
                  {scan.deviceReference && <small>Device: {scan.deviceReference}</small>}
                </div>
                <time>{scan.scannedAt ? new Date(scan.scannedAt).toLocaleString() : "Time not supplied"}</time>
              </article>
            );
          })}
        </div>
      ))}
    </div>
  );
}
