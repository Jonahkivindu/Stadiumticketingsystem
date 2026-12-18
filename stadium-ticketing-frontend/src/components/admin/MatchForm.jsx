import { useEffect, useState } from "react";
import {
  formatStadiumDateTime,
  fromStadiumDateTimeInput,
  toStadiumDateTimeInput,
} from "../../utils/matchDateTime.js";

function getInitialValues(match) {
  return {
    title: match?.title ?? "",
    description: match?.description ?? "",
    kickoffAt: toStadiumDateTimeInput(match?.kickoffAt),
    salesOpenAt: toStadiumDateTimeInput(match?.salesOpenAt),
    salesCloseAt: toStadiumDateTimeInput(match?.salesCloseAt),
  };
}

export default function MatchForm({
  match = null,
  isSubmitting = false,
  error = "",
  onSubmit,
  onCancel,
}) {
  const [values, setValues] = useState(() => getInitialValues(match));
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    setValues(getInitialValues(match));
    setValidationError("");
  }, [match]);

  function updateField(event) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
    setValidationError("");
  }

  function submit(event) {
    event.preventDefault();
    setValidationError("");

    if (!values.title.trim()) {
      setValidationError("Enter a match title.");
      return;
    }

    try {
      if (!values.kickoffAt) {
        setValidationError("Enter a kickoff date and time.");
        return;
      }
      fromStadiumDateTimeInput(values.kickoffAt);
      const salesOpenAt = fromStadiumDateTimeInput(values.salesOpenAt);
      const salesCloseAt = fromStadiumDateTimeInput(values.salesCloseAt);

      if (salesOpenAt && salesCloseAt && new Date(salesOpenAt) >= new Date(salesCloseAt)) {
        setValidationError("Sales must open before they close.");
        return;
      }

      onSubmit(values);
    } catch (validationFailure) {
      setValidationError(validationFailure.message);
    }
  }

  return (
    <form
      className="admin-form admin-form--wide"
      aria-label={match ? "Edit match details" : "Create match"}
      onSubmit={submit}
    >
      <div className="admin-form-grid">
        <label>
          <span>Match title</span>
          <input
            name="title"
            value={values.title}
            onChange={updateField}
            maxLength={200}
            required
          />
        </label>
        <label>
          <span>Kickoff date and time (Africa/Nairobi)</span>
          <input
            name="kickoffAt"
            type="datetime-local"
            value={values.kickoffAt}
            onChange={updateField}
            required
          />
        </label>
        <label>
          <span>Sales open (optional)</span>
          <input
            name="salesOpenAt"
            type="datetime-local"
            value={values.salesOpenAt}
            onChange={updateField}
          />
        </label>
        <label>
          <span>Sales close (optional)</span>
          <input
            name="salesCloseAt"
            type="datetime-local"
            value={values.salesCloseAt}
            onChange={updateField}
          />
        </label>
        <label className="admin-form-grid__full">
          <span>Description (optional)</span>
          <textarea
            name="description"
            value={values.description}
            onChange={updateField}
            rows={3}
          />
        </label>
      </div>
      <p className="admin-form-hint">
        Times are saved in the stadium time zone. {match
          ? `Current kickoff: ${formatStadiumDateTime(match.kickoffAt)}.`
          : "New matches are created as drafts and are not listed to customers until published."}
      </p>
      {(validationError || error) && (
        <p className="admin-error" role="alert">{validationError || error}</p>
      )}
      <div className="admin-form-actions">
        <button className="admin-primary-link" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving..." : match ? "Save changes" : "Create draft"}
        </button>
        {onCancel && (
          <button
            className="admin-secondary-link"
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
