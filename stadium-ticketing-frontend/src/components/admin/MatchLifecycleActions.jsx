import { useEffect, useState } from "react";
import { fromStadiumDateTimeInput, toStadiumDateTimeInput } from "../../utils/matchDateTime.js";

const confirmations = {
  publish: "Publish this scheduled match? It will appear in customer listings. Customers can book only while sales are open and inventory is available.",
  unpublish: "Unpublish this match? It will leave customer listings and new reservations will be blocked. Existing reservations, payments, tickets, and history are preserved.",
  postpone: "Postpone this match? It will leave customer listings and new reservations will be blocked. Existing reservations, payments, tickets, and history are preserved.",
  complete: "Mark this match complete? It will leave customer listings. Existing reservations, payments, tickets, and history are preserved.",
  cancel: "Cancel this match? New reservations will be blocked. Existing reservations, payments, tickets, and history are preserved; this action does not automatically issue refunds.",
};

function canComplete(match) {
  const kickoffAt = new Date(match.kickoffAt);
  return match.matchStatus === "SCHEDULED" &&
    !Number.isNaN(kickoffAt.getTime()) &&
    kickoffAt <= new Date();
}

export default function MatchLifecycleActions({ match, busy = false, onAction }) {
  const [showReschedule, setShowReschedule] = useState(false);
  const [rescheduleValues, setRescheduleValues] = useState({
    kickoffAt: "",
    salesOpenAt: toStadiumDateTimeInput(match.salesOpenAt),
    salesCloseAt: toStadiumDateTimeInput(match.salesCloseAt),
  });
  const [rescheduleError, setRescheduleError] = useState("");

  useEffect(() => {
    setShowReschedule(false);
    setRescheduleError("");
    setRescheduleValues({
      kickoffAt: "",
      salesOpenAt: toStadiumDateTimeInput(match.salesOpenAt),
      salesCloseAt: toStadiumDateTimeInput(match.salesCloseAt),
    });
  }, [match.id, match.salesOpenAt, match.salesCloseAt]);

  function confirmAction(action) {
    if (window.confirm(confirmations[action])) onAction(action);
  }

  function submitReschedule(event) {
    event.preventDefault();
    setRescheduleError("");
    try {
      const kickoffAt = fromStadiumDateTimeInput(rescheduleValues.kickoffAt);
      if (new Date(kickoffAt) <= new Date()) {
        setRescheduleError("Choose a future kickoff date and time.");
        return;
      }
      const salesOpenAt = fromStadiumDateTimeInput(rescheduleValues.salesOpenAt);
      const salesCloseAt = fromStadiumDateTimeInput(rescheduleValues.salesCloseAt);
      if (salesOpenAt && salesCloseAt && new Date(salesOpenAt) >= new Date(salesCloseAt)) {
        setRescheduleError("Sales must open before they close.");
        return;
      }
      const visibilityEffect = match.publicationStatus === "PUBLISHED"
        ? " This match will return to customer listings."
        : " This match will remain unpublished.";
      if (!window.confirm(`Save the new schedule for this postponed match?${visibilityEffect}`)) return;
      onAction("reschedule", { kickoffAt, salesOpenAt, salesCloseAt });
      setShowReschedule(false);
    } catch (validationFailure) {
      setRescheduleError(validationFailure.message);
    }
  }

  const isScheduled = match.matchStatus === "SCHEDULED";
  const canCancel = isScheduled || match.matchStatus === "POSTPONED";

  return (
    <div className="match-lifecycle-actions">
      {match.publicationStatus === "PUBLISHED" ? (
        <button type="button" disabled={busy} onClick={() => confirmAction("unpublish")}>Unpublish</button>
      ) : isScheduled ? (
        <button type="button" disabled={busy} onClick={() => confirmAction("publish")}>Publish</button>
      ) : null}
      {isScheduled && (
        <button type="button" disabled={busy} onClick={() => confirmAction("postpone")}>Postpone</button>
      )}
      {match.matchStatus === "POSTPONED" && (
        <button
          type="button"
          disabled={busy}
          aria-expanded={showReschedule}
          onClick={() => {
            setShowReschedule((visible) => !visible);
            setRescheduleError("");
          }}
        >
          Reschedule
        </button>
      )}
      {canComplete(match) && (
        <button type="button" disabled={busy} onClick={() => confirmAction("complete")}>Complete</button>
      )}
      {canCancel && (
        <button type="button" disabled={busy} onClick={() => confirmAction("cancel")}>Cancel match</button>
      )}
      {showReschedule && match.matchStatus === "POSTPONED" && (
        <form className="match-reschedule-form" onSubmit={submitReschedule}>
          <label>
            <span>New kickoff (Africa/Nairobi)</span>
            <input
              type="datetime-local"
              name="kickoffAt"
              required
              value={rescheduleValues.kickoffAt}
              onChange={(event) => setRescheduleValues((current) => ({
                ...current,
                kickoffAt: event.target.value,
              }))}
            />
          </label>
          <label>
            <span>Sales open (optional)</span>
            <input
              type="datetime-local"
              name="salesOpenAt"
              value={rescheduleValues.salesOpenAt}
              onChange={(event) => setRescheduleValues((current) => ({
                ...current,
                salesOpenAt: event.target.value,
              }))}
            />
          </label>
          <label>
            <span>Sales close (optional)</span>
            <input
              type="datetime-local"
              name="salesCloseAt"
              value={rescheduleValues.salesCloseAt}
              onChange={(event) => setRescheduleValues((current) => ({
                ...current,
                salesCloseAt: event.target.value,
              }))}
            />
          </label>
          {rescheduleError && <p className="admin-error" role="alert">{rescheduleError}</p>}
          <button type="submit" disabled={busy}>Save schedule</button>
          <button type="button" disabled={busy} onClick={() => setShowReschedule(false)}>Close</button>
        </form>
      )}
    </div>
  );
}
