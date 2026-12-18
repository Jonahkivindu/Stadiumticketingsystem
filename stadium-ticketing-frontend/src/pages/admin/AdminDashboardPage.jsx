import { useEffect, useState } from "react";
import { ArrowRight, CalendarDays, Ticket, Users } from "lucide-react";
import { Link } from "react-router-dom";
import PageHeader from "../../components/common/PageHeader.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getAdminDashboard, getMatches } from "../../services/admin.js";
import { formatStadiumDateTime } from "../../utils/matchDateTime.js";

const REPORT_ROLES = ["SUPER_ADMIN", "REPORTING_OFFICER", "FINANCE_OFFICER"];
const MATCH_ROLES = ["SUPER_ADMIN", "TICKETING_MANAGER"];
const EXCLUDED_MATCH_STATUSES = new Set(["CANCELLED", "COMPLETED"]);

export function getUpcomingMatches(matches, now = Date.now()) {
  if (!Array.isArray(matches)) return [];

  return matches
    .filter((match) => {
      if (!match || match.id == null || String(match.id).trim() === "") return false;
      if (EXCLUDED_MATCH_STATUSES.has(String(match.matchStatus || "").toUpperCase())) {
        return false;
      }
      if (typeof match.kickoffAt !== "string") return false;
      const kickoff = Date.parse(match.kickoffAt);
      return Number.isFinite(kickoff) && kickoff > now;
    })
    .sort((first, second) => Date.parse(first.kickoffAt) - Date.parse(second.kickoffAt))
    .slice(0, 8);
}

function formatCount(value) {
  if (value == null || value === "") return "Not supplied";
  const count = Number(value);
  return Number.isFinite(count) ? count.toLocaleString("en-KE") : "Not supplied";
}

function formatKes(value) {
  if (value == null || value === "") return "Not supplied";
  const amount = Number(value);
  return Number.isFinite(amount)
    ? amount.toLocaleString("en-KE", { style: "currency", currency: "KES" })
    : "Not supplied";
}

function isReportSummary(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const roles = Array.isArray(user?.roles) ? user.roles : [];
  const canReadReports = REPORT_ROLES.some((role) => roles.includes(role));
  const canReadMatches = MATCH_ROLES.some((role) => roles.includes(role));
  const [reportState, setReportState] = useState({ status: "loading", data: null, error: null });
  const [matchesState, setMatchesState] = useState({ status: "loading", data: [], error: null });
  const [reportAttempt, setReportAttempt] = useState(0);
  const [matchesAttempt, setMatchesAttempt] = useState(0);
  usePageTitle("Operations dashboard");

  useEffect(() => {
    if (!canReadReports) {
      setReportState({ status: "unavailable", data: null, error: null });
      return undefined;
    }

    const controller = new AbortController();
    setReportState({ status: "loading", data: null, error: null });
    getAdminDashboard({ signal: controller.signal })
      .then((response) => {
        if (!isReportSummary(response)) {
          throw new Error("The reports service returned an unexpected response.");
        }
        if (!controller.signal.aborted) {
          setReportState({ status: "loaded", data: response, error: null });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setReportState({ status: "error", data: null, error });
        }
      });

    return () => controller.abort();
  }, [canReadReports, reportAttempt]);

  useEffect(() => {
    if (!canReadMatches) {
      setMatchesState({ status: "unavailable", data: [], error: null });
      return undefined;
    }

    const controller = new AbortController();
    setMatchesState({ status: "loading", data: [], error: null });
    getMatches({ signal: controller.signal })
      .then((response) => {
        if (!Array.isArray(response)) {
          throw new Error("The match service returned an unexpected response.");
        }
        if (!controller.signal.aborted) {
          setMatchesState({ status: "loaded", data: response, error: null });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setMatchesState({ status: "error", data: [], error });
        }
      });

    return () => controller.abort();
  }, [canReadMatches, matchesAttempt]);

  const report = reportState.data;
  const metrics = report && [
    { label: "Matches", value: formatCount(report.matches), icon: CalendarDays },
    { label: "Customers", value: formatCount(report.customers), icon: Users },
    { label: "Issued tickets", value: formatCount(report.issuedTickets), icon: Ticket },
    { label: "Gross successful payments", value: formatKes(report.grossSuccessfulPaymentsKes), icon: ArrowRight },
  ];
  const upcomingMatches = getUpcomingMatches(matchesState.data);

  return (
    <>
      <PageHeader
        eyebrow="STADIUM OPERATIONS"
        title="Operations dashboard"
        description="Overview data is limited to the reports and match records your role is authorized to view."
        action={canReadMatches && (
          <Link className="admin-primary-link" to="/admin/matches">
            Manage matches <ArrowRight size={16} />
          </Link>
        )}
      />

      {!canReadReports && !canReadMatches ? (
        <p className="admin-empty" role="status">
          No dashboard sections are available for your staff role. Use the navigation to open an authorized area.
        </p>
      ) : (
        <>
          {metrics && (
            <section className="admin-metrics" aria-label="Operations overview">
              {metrics.map((metric) => {
                const Icon = metric.icon;
                return (
                  <article key={metric.label}>
                    <span><Icon size={18} /></span>
                    <p>{metric.label}</p>
                    <strong>{metric.value}</strong>
                  </article>
                );
              })}
            </section>
          )}

          <div className="admin-dashboard-layout">
            {canReadMatches && (
              <section className="admin-panel" aria-label="Upcoming matches">
                <div className="admin-panel__heading">
                  <div>
                    <p className="eyebrow">MATCH CALENDAR</p>
                    <h2>Upcoming matches</h2>
                  </div>
                  <CalendarDays size={18} />
                </div>
                {matchesState.status === "loading" && (
                  <p className="admin-empty" role="status">Loading upcoming matches…</p>
                )}
                {matchesState.status === "error" && (
                  <ErrorState
                    title="Matches unavailable"
                    message={matchesState.error?.message}
                    onRetry={() => setMatchesAttempt((attempt) => attempt + 1)}
                  />
                )}
                {matchesState.status === "loaded" && upcomingMatches.length === 0 && (
                  <p className="admin-empty" role="status">No upcoming matches were returned.</p>
                )}
                {matchesState.status === "loaded" && upcomingMatches.length > 0 && (
                  <div className="admin-match-list">
                    {upcomingMatches.map((match) => (
                      <Link
                        key={match.id}
                        to={`/admin/matches/${encodeURIComponent(match.id)}`}
                        className="admin-match-row"
                      >
                        <div><strong>{match.title || "Title not supplied"}</strong></div>
                        <div>
                          <strong>{match.matchStatus || "Status not supplied"}</strong>
                          <span>{formatStadiumDateTime(match.kickoffAt)}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            )}

            {canReadReports && (
              <section className="admin-panel admin-status-panel" aria-label="Backend summary">
                <p className="eyebrow">BACKEND SUMMARY</p>
                {reportState.status === "loading" && (
                  <p className="admin-empty" role="status">Loading report summary…</p>
                )}
                {reportState.status === "error" && (
                  <ErrorState
                    title="Reports unavailable"
                    message={reportState.error?.message}
                    onRetry={() => setReportAttempt((attempt) => attempt + 1)}
                  />
                )}
                {reportState.status === "loaded" && (
                  <dl>
                    <div><dt>Match count</dt><dd>{formatCount(report.matches)}</dd></div>
                    <div><dt>Customer count</dt><dd>{formatCount(report.customers)}</dd></div>
                    <div><dt>Valid tickets</dt><dd>{formatCount(report.validTickets)}</dd></div>
                    <div><dt>Scanned tickets</dt><dd>{formatCount(report.usedTickets)}</dd></div>
                    <div><dt>Cancelled tickets</dt><dd>{formatCount(report.cancelledTickets)}</dd></div>
                    <div><dt>Pending payments</dt><dd>{formatCount(report.pendingPayments)}</dd></div>
                  </dl>
                )}
              </section>
            )}
          </div>
        </>
      )}
    </>
  );
}
