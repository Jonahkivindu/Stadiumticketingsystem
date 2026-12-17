import { useEffect, useState } from "react";
import { ArrowRight, Camera, Clock3, ShieldCheck, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import PageHeader from "../../components/common/PageHeader.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getGateSessionScans } from "../../utils/gateSession.js";
import { getRecentGateScans } from "../../services/tickets.js";

export default function GateDashboardPage() {
  const { user } = useAuth();
  const scans = getGateSessionScans();
  const accepted = scans.filter((scan) => scan.accepted).length;
  const rejected = scans.filter((scan) => !scan.accepted).length;
  const [historyCount, setHistoryCount] = useState(null);
  const [historyUnavailable, setHistoryUnavailable] = useState(false);
  usePageTitle("Gate dashboard");

  useEffect(() => {
    const controller = new AbortController();
    getRecentGateScans({ signal: controller.signal })
      .then((response) => {
        if (!controller.signal.aborted) {
          setHistoryCount(Array.isArray(response) ? response.length : null);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setHistoryUnavailable(true);
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="gate-page">
      <PageHeader eyebrow="MATCH-DAY ENTRY" title="Gate operations" description="Ticket entry decisions are confirmed only by the backend." />
      <section className="gate-home-launch">
        <div>
          <p className="gate-home-launch__eyebrow">WELCOME, {user?.fullName || user?.email || "ATTENDANT"}</p>
          <h2>Open ticket scanner</h2>
          <p>No assigned event or gate is exposed by the current backend contract.</p>
        </div>
        <Link className="gate-open-scanner" to="/gate/scanner"><Camera size={22} /> Open scanner <ArrowRight size={18} /></Link>
      </section>

      <section className="gate-session-metrics" aria-label="Current session scan summary">
        <article><span><ShieldCheck size={19} /></span><p>Accepted in this session</p><strong>{accepted}</strong></article>
        <article><span><TriangleAlert size={19} /></span><p>Rejected in this session</p><strong>{rejected}</strong></article>
        <article><span><Clock3 size={19} /></span><p>Backend scan history</p><strong>{historyCount == null ? (historyUnavailable ? "Unavailable" : "Loading") : historyCount}</strong></article>
      </section>

      <section className="gate-home-history">
        <div className="gate-home-history__heading"><div><p className="eyebrow">CURRENT SESSION</p><h2>Recent feedback</h2></div><Link to="/gate/scan-history">View history <ArrowRight size={15} /></Link></div>
        {scans.length === 0 ? (
          <p className="gate-empty">No backend verification responses have been recorded in this browser session.</p>
        ) : (
          <div className="gate-history-list">
            {scans.slice(0, 5).map((scan) => (
              <article key={scan.id}>
                <span className={scan.accepted ? "gate-history-badge gate-history-badge--accepted" : "gate-history-badge"}>{scan.accepted ? "Accepted" : "Rejected"}</span>
                <div><strong>{scan.ticketReference || "Ticket reference unavailable"}</strong><p>{scan.message}</p></div>
                <time>{new Date(scan.scannedAt).toLocaleString()}</time>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
