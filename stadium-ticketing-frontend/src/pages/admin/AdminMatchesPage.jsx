import { useEffect, useMemo, useState } from "react";
import { CalendarPlus, RefreshCw, Search } from "lucide-react";
import { Link } from "react-router-dom";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import MatchForm from "../../components/admin/MatchForm.jsx";
import MatchLifecycleActions from "../../components/admin/MatchLifecycleActions.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import {
  cancelMatch,
  completeMatch,
  createMatch,
  getMatches,
  publishMatch,
  postponeMatch,
  rescheduleMatch,
  unpublishMatch,
  updateMatch,
} from "../../services/admin.js";
import { formatStadiumDateTime } from "../../utils/matchDateTime.js";

const lifecycleCalls = {
  publish: publishMatch,
  unpublish: unpublishMatch,
  postpone: postponeMatch,
  reschedule: rescheduleMatch,
  complete: completeMatch,
  cancel: cancelMatch,
};

const lifecycleMessages = {
  publish: "Match published. It is now available in customer listings.",
  unpublish: "Match unpublished. It is no longer available in customer listings.",
  postpone: "Match postponed. New reservations are blocked until it is rescheduled.",
  reschedule: "Match rescheduled and returned to scheduled status.",
  complete: "Match marked as complete.",
  cancel: "Match cancelled. Existing payment and ticket records are preserved; refunds are not automatic.",
};

function displayStatus(value) {
  return value ? value.replaceAll("_", " ") : "Not supplied";
}

export default function AdminMatchesPage() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [matchStatusFilter, setMatchStatusFilter] = useState("ALL");
  const [publicationFilter, setPublicationFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("kickoff-asc");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingMatch, setEditingMatch] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyMatchId, setBusyMatchId] = useState(null);
  const [success, setSuccess] = useState("");
  const [attempt, setAttempt] = useState(0);
  usePageTitle("Matches");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getMatches({ signal: controller.signal })
      .then((response) => {
        if (!Array.isArray(response) || response.some((match) => !match || match.id == null)) {
          throw new Error("The match service returned an unexpected response.");
        }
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

  async function submit(values) {
    setFormError("");
    setSuccess("");
    setSubmitting(true);
    try {
      const saved = editingMatch
        ? await updateMatch(editingMatch.id, values)
        : await createMatch(values);
      setMatches((current) => editingMatch
        ? current.map((match) => match.id === saved.id ? saved : match)
        : [saved, ...current]);
      setSuccess(editingMatch
        ? "Match details updated."
        : "Match created as a draft. It will not appear in customer listings until published.");
      setEditorOpen(false);
      setEditingMatch(null);
    } catch (requestError) {
      setFormError(requestError.message || "The match could not be created.");
    } finally {
      setSubmitting(false);
    }
  }

  async function runLifecycleAction(match, action, payload) {
    setActionError("");
    setSuccess("");
    setBusyMatchId(match.id);
    try {
      const updated = action === "reschedule"
        ? await rescheduleMatch(match.id, payload)
        : await lifecycleCalls[action](match.id);
      setMatches((current) => current.map((item) => item.id === match.id ? updated : item));
      setSuccess(lifecycleMessages[action]);
    } catch (requestError) {
      setActionError(requestError.message || "The match action could not be completed.");
    } finally {
      setBusyMatchId(null);
    }
  }

  const visibleMatches = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const filtered = matches.filter((match) => {
      const searchable = [
        match.id,
        match.title,
        match.description,
        match.matchStatus,
        match.publicationStatus,
        match.kickoffAt,
      ].filter(Boolean).join(" ").toLocaleLowerCase();
      return (!query || searchable.includes(query)) &&
        (matchStatusFilter === "ALL" || match.matchStatus === matchStatusFilter) &&
        (publicationFilter === "ALL" || match.publicationStatus === publicationFilter);
    });

    return filtered.sort((first, second) => {
      if (sortBy === "title-asc" || sortBy === "title-desc") {
        const order = String(first.title).localeCompare(String(second.title));
        return sortBy === "title-asc" ? order : -order;
      }
      const order = new Date(first.kickoffAt) - new Date(second.kickoffAt);
      return sortBy === "kickoff-asc" ? order : -order;
    });
  }, [matches, matchStatusFilter, publicationFilter, search, sortBy]);

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading matches" />;
  if (error) return (
    <>
      <PageHeader eyebrow="MATCH OPERATIONS" title="Matches" description="Create and inspect match records." />
      <ErrorState title="We couldn't load matches" message={error.message} onRetry={() => setAttempt((value) => value + 1)} />
    </>
  );

  return (
    <>
      <PageHeader
        eyebrow="MATCH OPERATIONS"
        title="Matches"
        description="Manage match schedules, customer publication, and lifecycle using the backend match record."
        action={
          <div className="match-page-actions">
            <button type="button" className="admin-secondary-link" onClick={() => setAttempt((value) => value + 1)}>
              <RefreshCw size={15} /> Refresh
            </button>
            <button
              className="admin-primary-link"
              type="button"
              onClick={() => {
                if (editorOpen) {
                  setEditorOpen(false);
                  setEditingMatch(null);
                  setFormError("");
                  return;
                }
                setEditingMatch(null);
                setFormError("");
                setEditorOpen(true);
              }}
            >
              <CalendarPlus size={16} /> {editorOpen ? "Close form" : "Create match"}
            </button>
          </div>
        }
      />
      {success && <p className="admin-success" role="status">{success}</p>}
      {actionError && <p className="admin-error" role="alert">{actionError}</p>}
      {editorOpen && (
        <MatchForm
          key={editingMatch?.id ?? "new"}
          match={editingMatch}
          isSubmitting={submitting}
          error={formError}
          onSubmit={submit}
          onCancel={() => {
            setEditorOpen(false);
            setEditingMatch(null);
            setFormError("");
          }}
        />
      )}
      <div className="admin-toolbar">
        <label>
          <Search size={16} />
          <span className="visually-hidden">Search matches</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, description, or ID" />
        </label>
        <label>
          <span className="visually-hidden">Filter by match status</span>
          <select value={matchStatusFilter} onChange={(event) => setMatchStatusFilter(event.target.value)}>
            <option value="ALL">All match statuses</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="POSTPONED">Postponed</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </label>
        <label>
          <span className="visually-hidden">Filter by publication status</span>
          <select value={publicationFilter} onChange={(event) => setPublicationFilter(event.target.value)}>
            <option value="ALL">All publication statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PUBLISHED">Published</option>
            <option value="UNPUBLISHED">Unpublished</option>
          </select>
        </label>
        <label>
          <span className="visually-hidden">Sort matches</span>
          <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
            <option value="kickoff-asc">Kickoff: earliest first</option>
            <option value="kickoff-desc">Kickoff: latest first</option>
            <option value="title-asc">Title: A to Z</option>
            <option value="title-desc">Title: Z to A</option>
          </select>
        </label>
        <span>{visibleMatches.length} of {matches.length} matches</span>
      </div>
      <section className="admin-table-wrap" aria-label="Match records">
        {visibleMatches.length === 0 ? <p className="admin-empty">{matches.length ? "No matches match these filters." : "No matches have been created yet."}</p> : (
          <table className="admin-table">
            <thead><tr><th>Match</th><th>Kickoff</th><th>Sales window</th><th>Match status</th><th>Publication</th><th>Actions</th></tr></thead>
            <tbody>{visibleMatches.map((match) => (
              <tr key={match.id}>
                <td><strong>{match.title}</strong><span>Match #{match.id}{match.description ? ` · ${match.description}` : ""}</span></td>
                <td>{formatStadiumDateTime(match.kickoffAt)}</td>
                <td>{match.salesOpenAt ? formatStadiumDateTime(match.salesOpenAt) : "Not set"}<span>{match.salesCloseAt ? `to ${formatStadiumDateTime(match.salesCloseAt)}` : "No closing time"}</span></td>
                <td><span className="admin-status">{displayStatus(match.matchStatus)}</span></td>
                <td><span className="admin-status">{displayStatus(match.publicationStatus)}</span></td>
                <td>
                  <div className="admin-table-actions match-row-actions">
                    <Link className="admin-secondary-link" to={`/admin/matches/${encodeURIComponent(match.id)}`}>View</Link>
                    {!["COMPLETED", "CANCELLED"].includes(match.matchStatus) && (
                      <button
                        type="button"
                        disabled={submitting || busyMatchId === match.id}
                        onClick={() => {
                          setEditingMatch(match);
                          setEditorOpen(true);
                          setFormError("");
                        }}
                      >
                        Edit
                      </button>
                    )}
                    <MatchLifecycleActions
                      match={match}
                      busy={busyMatchId === match.id}
                      onAction={(action, payload) => runLifecycleAction(match, action, payload)}
                    />
                  </div>
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>
    </>
  );
}
