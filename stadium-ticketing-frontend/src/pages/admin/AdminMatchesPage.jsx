import { useEffect, useState } from "react";
import { CalendarPlus, Search } from "lucide-react";
import { Link } from "react-router-dom";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { createMatch, getMatches } from "../../services/admin.js";

export default function AdminMatchesPage() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");
  const [attempt, setAttempt] = useState(0);
  usePageTitle("Matches");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getMatches({ signal: controller.signal })
      .then((response) => {
        if (!Array.isArray(response)) throw new Error("The match service returned an unexpected response.");
        if (!controller.signal.aborted) setMatches(response);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  async function submit(event) {
    event.preventDefault();
    setFormError("");
    setSuccess("");
    const data = new FormData(event.currentTarget);
    const payload = {
      matchTitle: String(data.get("matchTitle")).trim(),
      homeTeam: String(data.get("homeTeam")).trim(),
      awayTeam: String(data.get("awayTeam")).trim(),
      matchDate: String(data.get("matchDate")),
      kickoffTime: String(data.get("kickoffTime")),
      salesOpenAt: data.get("salesOpenAt") ? new Date(String(data.get("salesOpenAt"))).toISOString() : "",
      salesCloseAt: data.get("salesCloseAt") ? new Date(String(data.get("salesCloseAt"))).toISOString() : "",
      matchStatus: String(data.get("matchStatus") || ""),
    };
    if (!payload.matchTitle || !payload.homeTeam || !payload.awayTeam || !payload.matchDate || !payload.kickoffTime || !payload.salesOpenAt || !payload.salesCloseAt) {
      setFormError("Complete all required match fields.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await createMatch(payload);
      setMatches((current) => [created, ...current.filter((match) => match.matchId !== created.matchId)]);
      setSuccess("Match created successfully.");
      setShowForm(false);
      event.currentTarget.reset();
    } catch (requestError) {
      setFormError(requestError.message || "The match could not be created.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading matches" />;
  if (error) return (
    <>
      <PageHeader eyebrow="MATCH OPERATIONS" title="Matches" description="Create and inspect match records." />
      <ErrorState title="We couldn't load matches" message={error.message} onRetry={() => setAttempt((value) => value + 1)} />
    </>
  );

  const visible = matches.filter((match) => [match.matchTitle, match.homeTeam, match.awayTeam, match.matchStatus]
    .filter(Boolean).join(" ").toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <>
      <PageHeader
        eyebrow="MATCH OPERATIONS"
        title="Matches"
        description="Backend-managed events and sales periods."
        action={<button className="admin-primary-link" type="button" onClick={() => setShowForm((value) => !value)}><CalendarPlus size={16} /> {showForm ? "Close form" : "Create match"}</button>}
      />
      {success && <p className="admin-success" role="status">{success}</p>}
      {showForm && (
        <form className="admin-form admin-form--wide" onSubmit={submit}>
          <div className="admin-form-grid">
            <label><span>Match title</span><input name="matchTitle" required maxLength={150} /></label>
            <label><span>Home team</span><input name="homeTeam" required /></label>
            <label><span>Away team</span><input name="awayTeam" required /></label>
            <label><span>Match date</span><input name="matchDate" type="date" required /></label>
            <label><span>Kickoff time</span><input name="kickoffTime" type="time" required /></label>
            <label><span>Sales open</span><input name="salesOpenAt" type="datetime-local" required /></label>
            <label><span>Sales close</span><input name="salesCloseAt" type="datetime-local" required /></label>
            <label><span>Status</span><input name="matchStatus" placeholder="Backend status value" /></label>
          </div>
          {formError && <p className="admin-error" role="alert">{formError}</p>}
          <button className="admin-primary-link" type="submit" disabled={submitting}>{submitting ? "Creating..." : "Create match"}</button>
        </form>
      )}
      <div className="admin-toolbar">
        <label><Search size={16} /><span className="visually-hidden">Search matches</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search match or status" /></label>
        <span>{visible.length} of {matches.length}</span>
      </div>
      <section className="admin-table-wrap" aria-label="Match records">
        {visible.length === 0 ? <p className="admin-empty">No matches match this view.</p> : (
          <table className="admin-table">
            <thead><tr><th>Match</th><th>Date</th><th>Sales period</th><th>Status</th></tr></thead>
            <tbody>{visible.map((match) => (
              <tr key={match.matchId}>
                <td><Link className="text-link" to={`/admin/matches/${match.id ?? match.matchId}`}><strong>{match.matchTitle ?? match.title}</strong></Link><span>{match.description || "No description supplied"}</span></td>
                <td>{match.matchDate || "Not supplied"}<span>{match.kickoffTime || "Time not supplied"}</span></td>
                <td>{match.salesOpenAt ? new Date(match.salesOpenAt).toLocaleString() : "Not supplied"}<span>{match.salesCloseAt ? `to ${new Date(match.salesCloseAt).toLocaleString()}` : ""}</span></td>
                <td><span className="admin-status">{match.matchStatus || "Not supplied"}</span></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>
    </>
  );
}
