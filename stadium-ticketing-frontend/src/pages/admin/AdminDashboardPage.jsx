import { useEffect, useState } from "react";
import { ArrowRight, CalendarDays, Ticket, Users } from "lucide-react";
import { Link } from "react-router-dom";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getAdminDashboard, getMatches } from "../../services/admin.js";

export default function AdminDashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  usePageTitle("Operations dashboard");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      getAdminDashboard({ signal: controller.signal }),
      getMatches({ signal: controller.signal }),
    ])
      .then(([overview, fixtureList]) => {
        if (!overview || !Array.isArray(fixtureList)) throw new Error("The administration service returned an unexpected response.");
        if (!controller.signal.aborted) {
          setDashboard(overview);
          setMatches(fixtureList);
        }
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading operations dashboard" />;
  if (error) return (
    <>
      <PageHeader eyebrow="STADIUM OPERATIONS" title="Operations dashboard" description="Live administration data." />
      <ErrorState title="We couldn't load operations data" message={error.message} onRetry={() => setAttempt((value) => value + 1)} />
    </>
  );

  const metrics = [
    { label: "Matches", value: dashboard.matches?.toLocaleString() ?? dashboard.matchCount?.toLocaleString() ?? "0", icon: CalendarDays },
    { label: "Customers", value: dashboard.customers?.toLocaleString() ?? "0", icon: Users },
    { label: "Issued tickets", value: dashboard.issuedTickets?.toLocaleString() ?? "0", icon: Ticket },
    { label: "Gross ticket value", value: Number(dashboard.grossSuccessfulPaymentsKes ?? dashboard.grossTicketValueKes ?? 0).toLocaleString("en-KE", { style: "currency", currency: "KES" }), icon: ArrowRight },
  ];

  return (
    <>
      <PageHeader
        eyebrow="STADIUM OPERATIONS"
        title="Operations dashboard"
        description="Backend-reported stadium, ticket and match activity."
        action={<Link className="admin-primary-link" to="/admin/matches">Manage matches <ArrowRight size={16} /></Link>}
      />
      <section className="admin-metrics" aria-label="Operations overview">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return <article key={metric.label}><span><Icon size={18} /></span><p>{metric.label}</p><strong>{metric.value}</strong></article>;
        })}
      </section>
      <div className="admin-dashboard-layout">
        <section className="admin-panel">
          <div className="admin-panel__heading"><div><p className="eyebrow">MATCH CALENDAR</p><h2>Upcoming matches</h2></div><CalendarDays size={18} /></div>
          {matches.length === 0 ? <p className="admin-empty">No matches have been returned by the backend.</p> : (
            <div className="admin-match-list">
              {matches.slice(0, 8).map((match) => (
                <Link key={match.matchId} to={`/admin/matches/${match.matchId}`} className="admin-match-row">
                  <div><strong>{match.matchTitle}</strong><span>{match.homeTeam} vs {match.awayTeam}</span></div>
                  <div><strong>{match.matchStatus || "Status not supplied"}</strong><span>{match.matchDate || "Date not supplied"} · {match.kickoffTime || "Time not supplied"}</span></div>
                </Link>
              ))}
            </div>
          )}
        </section>
        <section className="admin-panel admin-status-panel">
          <p className="eyebrow">BACKEND SUMMARY</p>
          <dl>
            <div><dt>Match count</dt><dd>{dashboard.matchCount ?? 0}</dd></div>
            <div><dt>Customer count</dt><dd>{dashboard.customers ?? "Not supplied"}</dd></div>
            <div><dt>Valid tickets</dt><dd>{dashboard.validTickets ?? "Not supplied"}</dd></div>
            <div><dt>Scanned tickets</dt><dd>{dashboard.usedTickets ?? "Not supplied"}</dd></div>
            <div><dt>Cancelled tickets</dt><dd>{dashboard.cancelledTickets ?? "Not supplied"}</dd></div>
            <div><dt>Pending payments</dt><dd>{dashboard.pendingPayments ?? "Not supplied"}</dd></div>
          </dl>
        </section>
      </div>
    </>
  );
}
