import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Ban,
  CalendarClock,
  CheckCircle2,
  CircleAlert,
  Clock3,
  History,
  QrCode,
  RotateCw,
  ShieldAlert,
  Ticket,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getRecentGateScans } from "../../services/tickets.js";
import { formatGateScanTime, getGateScanLabel, getGateScanStatistics, getGateScanTone } from "../../utils/gateScans.js";
import "./GateAttendance.css";

const STAT_CARDS = [
  { key: "accepted", label: "Successful entries", icon: CheckCircle2, tone: "accepted" },
  { key: "duplicates", label: "Duplicate attempts", icon: RotateCw, tone: "warning" },
  { key: "invalid", label: "Invalid tickets", icon: ShieldAlert, tone: "rejected" },
  { key: "cancelled", label: "Cancelled outcomes", icon: Ban, tone: "warning" },
  { key: "other", label: "Other outcomes", icon: CircleAlert, tone: "neutral" },
];

function currentDateTime(timestamp) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(timestamp);
}

export default function GateDashboardPage() {
  const { user } = useAuth();
  const [scanState, setScanState] = useState({ status: "loading", scans: [], error: null });
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  usePageTitle("Gate Attendance");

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

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(intervalId);
  }, []);

  const statistics = useMemo(
    () => getGateScanStatistics(scanState.scans),
    [scanState.scans],
  );
  const attendantName = user?.fullName || user?.email || "Signed-in attendant";
  const displayTime = currentDateTime(now);

  return (
    <div className="gate-page gate-ops gate-dashboard">
      <header className="gate-dashboard__hero">
        <div className="gate-dashboard__intro">
          <p className="gate-dashboard__eyebrow">STADIUM · MATCH-DAY OPERATIONS</p>
          <h1>Gate Attendance</h1>
          <p className="gate-dashboard__description">
            Verify each ticket against the live entry record before admitting a guest.
          </p>
          <div className="gate-dashboard__identity">
            <span className="gate-dashboard__avatar" aria-hidden="true">
              {attendantName.trim().charAt(0).toUpperCase()}
            </span>
            <div>
              <span>Signed in as</span>
              <strong>{attendantName}</strong>
            </div>
          </div>
        </div>
        <div className="gate-dashboard__hero-action">
          <div className="gate-dashboard__clock">
            <Clock3 size={17} aria-hidden="true" />
            <time dateTime={new Date(now).toISOString()}>{displayTime}</time>
          </div>
          <Link className="gate-ops__button gate-ops__button--primary gate-dashboard__scan-link" to="/gate/scanner">
            <QrCode size={21} aria-hidden="true" />
            <span>Open QR Scanner</span>
            <ArrowUpRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </header>

      <section className="gate-dashboard__actions" aria-labelledby="gate-quick-actions">
        <div className="gate-ops__section-heading">
          <div>
            <p className="gate-ops__eyebrow">QUICK ACTIONS</p>
            <h2 id="gate-quick-actions">Your gate workspace</h2>
          </div>
        </div>
        <div className="gate-dashboard__action-grid">
          <Link className="gate-dashboard__action-card gate-dashboard__action-card--primary" to="/gate/scanner">
            <span className="gate-dashboard__action-icon"><QrCode size={20} aria-hidden="true" /></span>
            <span><strong>Scan a ticket</strong><small>Verify entry with the rear camera</small></span>
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
          <Link className="gate-dashboard__action-card" to="/gate/scan-history">
            <span className="gate-dashboard__action-icon"><History size={20} aria-hidden="true" /></span>
            <span><strong>Scan history</strong><small>Review the latest backend records</small></span>
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
          <Link className="gate-dashboard__action-card" to="/gate">
            <span className="gate-dashboard__action-icon"><CalendarClock size={20} aria-hidden="true" /></span>
            <span><strong>Gate dashboard</strong><small>Return to your operational overview</small></span>
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="gate-dashboard__statistics" aria-labelledby="gate-statistics-title">
        <div className="gate-ops__section-heading">
          <div>
            <p className="gate-ops__eyebrow">BACKEND-RECORDED ACTIVITY</p>
            <h2 id="gate-statistics-title">Recent scan outcomes</h2>
          </div>
          <p className="gate-dashboard__data-note">
            Counts reflect the latest {scanState.status === "loaded" ? `up to ${scanState.scans.length}` : "up to 100"} records returned by the backend, not all-time totals.
          </p>
        </div>
        <div className="gate-dashboard__stat-grid" aria-live="polite">
          {STAT_CARDS.map(({ key, label, icon: Icon, tone }) => (
            <article className="gate-dashboard__stat-card" key={key}>
              <span className={`gate-dashboard__stat-icon gate-dashboard__stat-icon--${tone}`}>
                <Icon size={19} aria-hidden="true" />
              </span>
              <span className="gate-dashboard__stat-label">{label}</span>
              <strong>
                {scanState.status === "loading" ? "Loading" : scanState.status === "error" ? "Unavailable" : statistics[key]}
              </strong>
            </article>
          ))}
        </div>
        {scanState.status === "error" && (
          <div className="gate-ops__notice gate-ops__notice--error" role="alert">
            <p>{scanState.error?.message || "Backend scan data could not be loaded."}</p>
            <button type="button" className="gate-ops__button gate-ops__button--secondary" onClick={() => setAttempt((value) => value + 1)}>
              <RotateCw size={17} aria-hidden="true" /> Retry
            </button>
          </div>
        )}
      </section>

      <section className="gate-dashboard__activity" aria-labelledby="gate-activity-title">
        <div className="gate-ops__section-heading">
          <div>
            <p className="gate-ops__eyebrow">AUTHORITATIVE RECORDS</p>
            <h2 id="gate-activity-title">Recent scan activity</h2>
          </div>
          <Link className="gate-ops__text-link" to="/gate/scan-history">
            View scan history <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
        {scanState.status === "loading" && (
          <p className="gate-ops__empty" role="status">Loading recent backend scan records…</p>
        )}
        {scanState.status === "error" && (
          <p className="gate-ops__empty">Recent activity is unavailable until the backend can be reached.</p>
        )}
        {scanState.status === "loaded" && scanState.scans.length === 0 && (
          <div className="gate-ops__empty gate-ops__empty--card">
            <Ticket size={24} aria-hidden="true" />
            <p>No backend scan records have been returned yet.</p>
          </div>
        )}
        {scanState.status === "loaded" && scanState.scans.length > 0 && (
          <div className="gate-dashboard__activity-list">
            {scanState.scans.slice(0, 5).map((scan, index) => {
              const status = String(scan.result || "").toUpperCase();
              return (
                <article className="gate-dashboard__activity-item" key={scan.scanId ?? `${scan.ticketNumber}-${index}`}>
                  <span className={`gate-ops__status gate-ops__status--${getGateScanTone(status)}`}>
                    {getGateScanLabel(status)}
                  </span>
                  <div className="gate-dashboard__activity-main">
                    <strong>{scan.ticketNumber || "Ticket reference unavailable"}</strong>
                    <span>{scan.matchId == null ? "Match unavailable" : `Match #${scan.matchId}`}</span>
                  </div>
                  <time>{formatGateScanTime(scan.scannedAt)}</time>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
