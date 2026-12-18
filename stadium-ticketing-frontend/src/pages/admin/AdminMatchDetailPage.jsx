import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import MatchForm from "../../components/admin/MatchForm.jsx";
import MatchLifecycleActions from "../../components/admin/MatchLifecycleActions.jsx";
import {
  cancelMatch,
  completeMatch,
  getMatch,
  getMatchPrices,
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
  complete: completeMatch,
  cancel: cancelMatch,
};

const lifecycleMessages = {
  publish: "Match published to customer listings.",
  unpublish: "Match unpublished. Existing records are preserved.",
  postpone: "Match postponed. New reservations are blocked until rescheduled.",
  reschedule: "Match rescheduled.",
  complete: "Match marked as complete.",
  cancel: "Match cancelled. Existing payment and ticket records are preserved; refunds are not automatic.",
};

export default function AdminMatchDetailPage() {
  const { matchId } = useParams();
  const [match, setMatch] = useState(null);
  const [prices, setPrices] = useState([]);
  const [priceError, setPriceError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState("");
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setPriceError("");
    setEditing(false);
    setMatch(null);
    setPrices([]);

    async function loadMatch() {
      try {
        const matchResponse = await getMatch(matchId, { signal: controller.signal });
        if (!matchResponse) throw new Error("This match could not be found.");
        if (controller.signal.aborted) return;
        setMatch(matchResponse);

        if (
          matchResponse.publicationStatus === "PUBLISHED" &&
          matchResponse.matchStatus === "SCHEDULED"
        ) {
          try {
            const priceResponse = await getMatchPrices(matchId, { signal: controller.signal });
            if (!controller.signal.aborted) {
              setPrices(Array.isArray(priceResponse) ? priceResponse : []);
            }
          } catch (requestError) {
            if (!controller.signal.aborted) setPriceError(requestError.message);
          }
        }
      } catch (requestError) {
        if (!controller.signal.aborted) setError(requestError);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadMatch();
    return () => controller.abort();
  }, [matchId, attempt]);

  async function saveMatch(values) {
    setSubmitting(true);
    setFormError("");
    setSuccess("");
    try {
      const updated = await updateMatch(match.id, values);
      setMatch(updated);
      setEditing(false);
      setSuccess("Match details updated.");
      setAttempt((value) => value + 1);
    } catch (requestError) {
      setFormError(requestError.message || "Match details could not be updated.");
    } finally {
      setSubmitting(false);
    }
  }

  async function runLifecycleAction(action, payload) {
    setBusy(true);
    setActionError("");
    setSuccess("");
    try {
      const updated = action === "reschedule"
        ? await rescheduleMatch(match.id, payload)
        : await lifecycleCalls[action](match.id);
      setMatch(updated);
      setSuccess(lifecycleMessages[action]);
      setAttempt((value) => value + 1);
    } catch (requestError) {
      setActionError(requestError.message || "The match action could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading match" />;
  if (error) return <><PageHeader title="Match details" /><ErrorState title="Match unavailable" message={error.message} onRetry={() => setAttempt((v) => v + 1)} /></>;
  if (!match) return <><PageHeader title="Match details" /><ErrorState title="Match unavailable" message="This match could not be found." onRetry={() => setAttempt((v) => v + 1)} /></>;

  const editable = !["COMPLETED", "CANCELLED"].includes(match.matchStatus);

  return <>
    <PageHeader
      eyebrow="MATCH OPERATIONS"
      title={match.title}
      description="Backend match record, customer publication, and lifecycle."
      action={<Link className="admin-primary-link" to="/admin/matches">Back to matches</Link>}
    />
    {success && <p className="admin-success" role="status">{success}</p>}
    {actionError && <p className="admin-error" role="alert">{actionError}</p>}
    <section className="admin-panel">
      <div className="admin-panel__heading">
        <div>
          <p className="eyebrow">MATCH ACTIONS</p>
          <p>Lifecycle changes preserve reservation, payment, ticket, and audit history. Cancellation does not automatically refund customers.</p>
        </div>
        {editable && (
          <button type="button" className="admin-secondary-link" onClick={() => setEditing((value) => !value)}>
            {editing ? "Close editor" : "Edit match"}
          </button>
        )}
      </div>
      {editing && (
        <MatchForm
          key={match.id}
          match={match}
          isSubmitting={submitting}
          error={formError}
          onSubmit={saveMatch}
          onCancel={() => {
            setEditing(false);
            setFormError("");
          }}
        />
      )}
      <MatchLifecycleActions match={match} busy={busy} onAction={runLifecycleAction} />
    </section>
    <section className="admin-panel">
      <dl className="profile-readonly">
        <div><dt>Match ID</dt><dd>{match.id}</dd></div>
        <div><dt>Match status</dt><dd>{match.matchStatus}</dd></div>
        <div><dt>Publication status</dt><dd>{match.publicationStatus}</dd></div>
        <div><dt>Kickoff</dt><dd>{formatStadiumDateTime(match.kickoffAt)}</dd></div>
        <div><dt>Sales open</dt><dd>{formatStadiumDateTime(match.salesOpenAt)}</dd></div>
        <div><dt>Sales close</dt><dd>{formatStadiumDateTime(match.salesCloseAt)}</dd></div>
        <div><dt>Description</dt><dd>{match.description || "No description supplied"}</dd></div>
      </dl>
    </section>
    <section className="admin-panel">
      <p className="eyebrow">TICKET PRICES</p>
      {match.publicationStatus !== "PUBLISHED" || match.matchStatus !== "SCHEDULED" ? (
        <p className="admin-empty">Customer prices are available here after this match is published and scheduled.</p>
      ) : priceError ? (
        <ErrorState title="Prices could not be loaded" message={priceError} onRetry={() => setAttempt((value) => value + 1)} />
      ) : prices.length === 0 ? <p className="admin-empty">No match-specific prices are configured.</p> : (
        <table className="admin-table"><thead><tr><th>Ticket class</th><th>Price</th><th>Currency</th></tr></thead><tbody>{prices.map((price) => <tr key={price.ticketClassId}><td>{price.ticketClass}</td><td>{price.price}</td><td>{price.currency}</td></tr>)}</tbody></table>
      )}
    </section>
  </>;
}
