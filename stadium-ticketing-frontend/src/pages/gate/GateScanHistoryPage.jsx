import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import PageHeader from "../../components/common/PageHeader.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getRecentGateScans } from "../../services/tickets.js";
import {
  filterGateScans,
  formatGateScanTime,
  GATE_SCAN_RESULTS,
  getGateScanLabel,
  getGateScanTone,
} from "../../utils/gateScans.js";
import "./GateAttendance.css";

export default function GateScanHistoryPage() {
  const [scanState, setScanState] = useState({ status: "loading", scans: [], error: null });
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  usePageTitle("Scan History");

  useEffect(() => {
    const controller = new AbortController();
    setScanState({ status: "loading", scans: [], error: null });
    getRecentGateScans({ signal: controller.signal })
      .then((response) => {
        if (!Array.isArray(response)) {
          throw new Error("The scan-history service returned an unexpected response.");
        }
        if (!controller.signal.aborted) {
          setScanState({ status: "loaded", scans: response, error: null });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setScanState({ status: "error", scans: [], error });
        }
      });
    return () => controller.abort();
  }, [attempt]);

  const visibleScans = useMemo(
    () => filterGateScans(scanState.scans, {
      search,
      result,
      from: fromDate,
      to: toDate,
    }),
    [fromDate, result, scanState.scans, search, toDate],
  );

  return (
    <div className="gate-page gate-ops gate-history-page">
      <PageHeader
        eyebrow="GATE ATTENDANCE"
        title="Scan History"
        description="Review the latest ticket verification records returned by the backend."
      />

      <div className="gate-history-toolbar" role="search" aria-label="Filter scan history">
        <label>
          <span>Search records</span>
          <span className="gate-history-search">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Ticket, match, status or device"
              aria-label="Search ticket, match, status or device"
            />
          </span>
        </label>
        <label>
          <span>Result</span>
          <select value={result} onChange={(event) => setResult(event.target.value)}>
            <option value="ALL">All results</option>
            {GATE_SCAN_RESULTS.map((status) => (
              <option value={status} key={status}>{getGateScanLabel(status)}</option>
            ))}
          </select>
        </label>
        <label>
          <span>From date</span>
          <input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
        </label>
        <label>
          <span>To date</span>
          <input
            type="date"
            value={toDate}
            min={fromDate || undefined}
            onChange={(event) => setToDate(event.target.value)}
          />
        </label>
      </div>

      {scanState.status === "loading" && (
        <p className="gate-ops__empty" role="status">Loading backend scan history…</p>
      )}
      {scanState.status === "error" && (
        <div className="gate-ops__notice gate-ops__notice--error" role="alert">
          <p>{scanState.error?.message || "Backend scan history could not be loaded."}</p>
          <button type="button" className="gate-ops__button gate-ops__button--secondary" onClick={() => setAttempt((value) => value + 1)}>
            Reload history
          </button>
        </div>
      )}

      {scanState.status === "loaded" && (
        <>
          <div className="gate-history__heading">
            <div>
              <p>{visibleScans.length} shown from {scanState.scans.length} backend record{scanState.scans.length === 1 ? "" : "s"}</p>
            </div>
            <span className="gate-ops__status gate-ops__status--neutral">Latest records · max 100</span>
          </div>

          {scanState.scans.length === 0 ? (
            <div className="gate-ops__empty gate-ops__empty--card">
              <p>No scan records have been returned by the backend yet.</p>
            </div>
          ) : visibleScans.length === 0 ? (
            <div className="gate-ops__empty gate-ops__empty--card">
              <p>No backend records match the selected search and filters.</p>
            </div>
          ) : (
            <div className="gate-history__list" aria-label="Backend scan records">
              {visibleScans.map((scan, index) => {
                const status = String(scan.result || "").toUpperCase();
                return (
                  <article className="gate-history__item" key={scan.scanId ?? `${scan.ticketNumber}-${index}`}>
                    <span className={`gate-ops__status gate-ops__status--${getGateScanTone(status)}`}>
                      {getGateScanLabel(status)}
                    </span>
                    <div className="gate-history__reference">
                      <strong>{scan.ticketNumber || "Ticket reference unavailable"}</strong>
                      <span>{scan.matchId == null ? "Match unavailable" : `Match #${scan.matchId}`}</span>
                      {scan.deviceReference && <span>Device: {scan.deviceReference}</span>}
                    </div>
                    <time dateTime={scan.scannedAt || undefined}>{formatGateScanTime(scan.scannedAt)}</time>
                  </article>
                );
              })}
            </div>
          )}
          <p className="gate-history__limit-note">
            The backend provides up to the 100 most recent records. Search, date filters, and result filters apply to this returned set; no server-side pagination is available.
          </p>
        </>
      )}
    </div>
  );
}
