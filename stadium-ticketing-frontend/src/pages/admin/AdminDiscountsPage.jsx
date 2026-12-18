import { useEffect, useMemo, useState } from "react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { discounts } from "../../services/adminOperations.js";
import { getMatches, getTicketClasses } from "../../services/admin.js";
import {
  fromStadiumDateTimeInput,
  formatStadiumDateTime,
  toStadiumDateTimeInput,
} from "../../utils/matchDateTime.js";
import "./AdminDiscountsPage.css";

const DISCOUNT_TYPES = [
  { value: "PERCENTAGE", label: "Percentage" },
  { value: "FIXED_AMOUNT", label: "Fixed amount (KES)" },
  { value: "EARLY_BIRD", label: "Early bird (percentage)" },
  { value: "LATE_PURCHASE", label: "Late purchase (percentage)" },
];
const MAX_MONEY_AMOUNT = 9_999_999_999.99;
const MAX_TICKETS = 2_147_483_647;

function emptyForm() {
  return {
    name: "",
    description: "",
    type: "PERCENTAGE",
    value: "",
    maximumDiscountAmount: "",
    maximumTickets: "",
    startsAt: "",
    endsAt: "",
    active: true,
    allowStacking: false,
    matchIds: [],
    ticketClassIds: [],
  };
}

function discountToForm(discount) {
  return {
    name: discount.name || "",
    description: discount.description || "",
    type: discount.type || "PERCENTAGE",
    value: String(discount.value ?? ""),
    maximumDiscountAmount:
      discount.maximumDiscountAmount == null
        ? ""
        : String(discount.maximumDiscountAmount),
    maximumTickets:
      discount.maximumTickets == null ? "" : String(discount.maximumTickets),
    startsAt: toStadiumDateTimeInput(discount.startsAt),
    endsAt: toStadiumDateTimeInput(discount.endsAt),
    active: Boolean(discount.active),
    allowStacking: Boolean(discount.allowStacking),
    matchIds: Array.isArray(discount.matchIds)
      ? discount.matchIds.map(String)
      : [],
    ticketClassIds: Array.isArray(discount.ticketClassIds)
      ? discount.ticketClassIds.map(String)
      : [],
  };
}

function validatePositiveDecimal(value, label) {
  const trimmed = String(value ?? "").trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed) || !Number.isFinite(Number(trimmed)) || Number(trimmed) <= 0) {
    throw new Error(`${label} must be a positive amount with no more than two decimal places.`);
  }
  const amount = Number(trimmed);
  if (amount > MAX_MONEY_AMOUNT) {
    throw new Error(`${label} cannot exceed the maximum supported decimal value of 9,999,999,999.99.`);
  }
  return amount;
}

function parseSelectedIds(values, label) {
  const ids = values.map(Number);
  if (ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
    throw new Error(`Select valid ${label}.`);
  }
  return [...new Set(ids)];
}

function buildDiscountRequest(form) {
  const name = form.name.trim();
  if (!name) throw new Error("Enter a discount name.");
  if (name.length > 150) throw new Error("Discount name must be 150 characters or fewer.");
  if (!DISCOUNT_TYPES.some((type) => type.value === form.type)) {
    throw new Error("Select a supported discount type.");
  }

  const value = validatePositiveDecimal(form.value, "Discount value");
  if (form.type !== "FIXED_AMOUNT" && value > 100) {
    throw new Error("Percentage-based discounts cannot exceed 100%.");
  }
  const maximumDiscountAmount = form.maximumDiscountAmount.trim()
    ? validatePositiveDecimal(form.maximumDiscountAmount, "Maximum discount amount")
    : null;

  let maximumTickets = null;
  if (form.maximumTickets.trim()) {
    if (
      !/^\d+$/.test(form.maximumTickets) ||
      !Number.isSafeInteger(Number(form.maximumTickets)) ||
      Number(form.maximumTickets) < 1 ||
      Number(form.maximumTickets) > MAX_TICKETS
    ) {
      throw new Error("Maximum tickets must be a whole number between 1 and 2,147,483,647.");
    }
    maximumTickets = Number(form.maximumTickets);
  }

  let startsAt;
  let endsAt;
  try {
    startsAt = fromStadiumDateTimeInput(form.startsAt);
    endsAt = fromStadiumDateTimeInput(form.endsAt);
  } catch {
    throw new Error("Enter valid discount start and end date-times.");
  }
  const startsAtMilliseconds = startsAt ? Date.parse(startsAt) : Number.NaN;
  const endsAtMilliseconds = endsAt ? Date.parse(endsAt) : Number.NaN;
  if (!Number.isFinite(startsAtMilliseconds) || !Number.isFinite(endsAtMilliseconds)) {
    throw new Error("Enter valid discount start and end date-times.");
  }
  if (endsAtMilliseconds <= startsAtMilliseconds) {
    throw new Error("The end time must be after the start time.");
  }

  return {
    name,
    description: form.description.trim() || null,
    type: form.type,
    value,
    maximumDiscountAmount,
    maximumTickets,
    startsAt,
    endsAt,
    active: Boolean(form.active),
    allowStacking: Boolean(form.allowStacking),
    matchIds: parseSelectedIds(form.matchIds, "matches"),
    ticketClassIds: parseSelectedIds(form.ticketClassIds, "ticket classes"),
  };
}

function discountToRequest(discount, active = discount.active) {
  return {
    name: discount.name,
    description: discount.description || null,
    type: discount.type,
    value: discount.value,
    maximumDiscountAmount: discount.maximumDiscountAmount ?? null,
    maximumTickets: discount.maximumTickets ?? null,
    startsAt: discount.startsAt,
    endsAt: discount.endsAt,
    active,
    allowStacking: Boolean(discount.allowStacking),
    matchIds: Array.isArray(discount.matchIds) ? discount.matchIds : [],
    ticketClassIds: Array.isArray(discount.ticketClassIds) ? discount.ticketClassIds : [],
  };
}

function isDiscountResponse(value) {
  return (
    value &&
    value.id != null &&
    typeof value.name === "string" &&
    typeof value.type === "string" &&
    value.value != null &&
    typeof value.startsAt === "string" &&
    typeof value.endsAt === "string" &&
    typeof value.active === "boolean" &&
    Array.isArray(value.matchIds) &&
    Array.isArray(value.ticketClassIds)
  );
}

function getDiscountStatus(discount, now = Date.now()) {
  if (!discount.active) return "INACTIVE";
  const startsAt = Date.parse(discount.startsAt);
  const endsAt = Date.parse(discount.endsAt);
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt)) return "INVALID DATES";
  if (startsAt > now) return "UPCOMING";
  if (endsAt <= now) return "EXPIRED";
  if (
    discount.maximumTickets != null &&
    Number(discount.ticketsReserved || 0) + Number(discount.ticketsSold || 0) >=
      Number(discount.maximumTickets)
  ) {
    return "LIMIT REACHED";
  }
  return "ACTIVE";
}

function formatDiscountValue(discount) {
  const value = Number(discount.value);
  if (!Number.isFinite(value)) return "Value unavailable";
  if (discount.type === "FIXED_AMOUNT") {
    return `KES ${value.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `${value}%`;
}

function getScopeLabels(ids, records, idField, nameField, allLabel) {
  if (!Array.isArray(ids) || ids.length === 0) return allLabel;
  return ids
    .map((id) => records.find((record) => String(record[idField]) === String(id))?.[nameField] || `ID ${id}`)
    .join(", ");
}

export default function AdminDiscountsPage() {
  const [items, setItems] = useState([]);
  const [matches, setMatches] = useState([]);
  const [classes, setClasses] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [formError, setFormError] = useState("");
  const [statusError, setStatusError] = useState("");
  const [success, setSuccess] = useState("");
  const [editing, setEditing] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [attempt, setAttempt] = useState(0);
  usePageTitle("Discounts");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      discounts.list({ signal: controller.signal }),
      getMatches({ signal: controller.signal }),
      getTicketClasses({ signal: controller.signal }),
    ])
      .then(([discountList, matchList, classList]) => {
        if (
          !Array.isArray(discountList) ||
          !Array.isArray(matchList) ||
          !Array.isArray(classList)
        ) {
          throw new Error("The discount setup data returned an unexpected response.");
        }
        if (discountList.some((item) => !isDiscountResponse(item))) {
          throw new Error("The discount service returned an unexpected discount record.");
        }
        if (
          matchList.some((match) => match?.id == null || typeof match.title !== "string") ||
          classList.some((item) => item?.ticketClassId == null || typeof item.name !== "string")
        ) {
          throw new Error("The discount setup data returned incomplete match or class records.");
        }
        if (controller.signal.aborted) return;
        setItems(discountList);
        setMatches(matchList);
        setClasses(classList);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    setForm(editing ? discountToForm(editing) : emptyForm());
    setFormError("");
    setStatusError("");
  }, [editing]);

  const matchById = useMemo(
    () => new Map(matches.map((match) => [String(match.id), match])),
    [matches],
  );
  const classById = useMemo(
    () => new Map(classes.map((item) => [String(item.ticketClassId), item])),
    [classes],
  );

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFormError("");
    setSuccess("");
  }

  async function submit(event) {
    event.preventDefault();
    setFormError("");
    setStatusError("");
    setSuccess("");
    let body;
    try {
      body = buildDiscountRequest(form);
    } catch (validationError) {
      setFormError(validationError.message);
      return;
    }

    setSubmitting(true);
    try {
      const saved = editing
        ? await discounts.update(editing.id, body)
        : await discounts.create(body);
      if (!isDiscountResponse(saved) || (editing && String(saved.id) !== String(editing.id))) {
        throw new Error("The discount service did not confirm the requested save.");
      }
      setItems((current) =>
        editing
          ? current.map((item) => String(item.id) === String(saved.id) ? saved : item)
          : [saved, ...current],
      );
      setSuccess(editing ? "Discount updated." : "Discount created.");
      setEditing(null);
      setForm(emptyForm());
    } catch (requestError) {
      setFormError(requestError?.message || "The discount could not be saved.");
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleActive(discount) {
    const nextActive = !discount.active;
    setUpdatingId(discount.id);
    setStatusError("");
    setFormError("");
    setSuccess("");
    try {
      const updated = await discounts.update(
        discount.id,
        discountToRequest(discount, nextActive),
      );
      if (!isDiscountResponse(updated) || String(updated.id) !== String(discount.id)) {
        throw new Error("The discount service did not confirm the status change.");
      }
      setItems((current) =>
        current.map((item) => String(item.id) === String(updated.id) ? updated : item),
      );
      setSuccess(`${updated.name} ${nextActive ? "activated" : "deactivated"}.`);
    } catch (requestError) {
      setStatusError(requestError?.message || "The discount status could not be updated.");
    } finally {
      setUpdatingId(null);
    }
  }

  if (loading) {
    return <LoadingSkeleton count={4} variant="detail" label="Loading discounts" />;
  }
  if (error) {
    return (
      <>
        <PageHeader eyebrow="TICKET OPERATIONS" title="Discounts" />
        <ErrorState
          title="Discounts unavailable"
          message={error.message}
          onRetry={() => setAttempt((value) => value + 1)}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="TICKET OPERATIONS"
        title="Discounts"
        description="Manage automatic discount rules applied by the reservation service."
      />
      {success && <p className="admin-success" role="status">{success}</p>}
      {formError && <p className="admin-error" role="alert">{formError}</p>}
      {statusError && <p className="admin-error" role="alert">{statusError}</p>}

      <form
        className="admin-form admin-form--wide admin-discount-form"
        aria-label={editing ? "Edit discount" : "Create discount"}
        noValidate
        onSubmit={submit}
      >
        <div className="admin-form-grid">
          <label>
            <span>Name</span>
            <input
              name="name"
              maxLength={150}
              required
              value={form.name}
              onChange={(event) => updateForm("name", event.target.value)}
              disabled={submitting}
            />
          </label>
          <label>
            <span>Description</span>
            <input
              name="description"
              value={form.description}
              onChange={(event) => updateForm("description", event.target.value)}
              disabled={submitting}
            />
          </label>
          <label>
            <span>Discount type</span>
            <select
              name="type"
              value={form.type}
              onChange={(event) => updateForm("type", event.target.value)}
              disabled={submitting}
            >
              {DISCOUNT_TYPES.map((type) => (
                <option key={type.value} value={type.value}>{type.label}</option>
              ))}
            </select>
            <small>
              All types except fixed amount are calculated as percentages by the reservation service.
            </small>
          </label>
          <label>
            <span>{form.type === "FIXED_AMOUNT" ? "Value (KES)" : "Value (%)"}</span>
            <input
              name="value"
              type="number"
              min="0.01"
              max={form.type === "FIXED_AMOUNT" ? MAX_MONEY_AMOUNT : "100"}
              step="0.01"
              required
              value={form.value}
              onChange={(event) => updateForm("value", event.target.value)}
              disabled={submitting}
            />
          </label>
          <label>
            <span>Maximum discount amount (KES, optional)</span>
            <input
              name="maximumDiscountAmount"
              type="number"
              min="0.01"
              max={MAX_MONEY_AMOUNT}
              step="0.01"
              value={form.maximumDiscountAmount}
              onChange={(event) => updateForm("maximumDiscountAmount", event.target.value)}
              disabled={submitting}
            />
          </label>
          <label>
            <span>Maximum tickets (optional)</span>
            <input
              name="maximumTickets"
              type="number"
              min="1"
              max={MAX_TICKETS}
              step="1"
              value={form.maximumTickets}
              onChange={(event) => updateForm("maximumTickets", event.target.value)}
              disabled={submitting}
            />
          </label>
          <label>
            <span>Starts (Africa/Nairobi)</span>
            <input
              name="startsAt"
              type="datetime-local"
              required
              value={form.startsAt}
              onChange={(event) => updateForm("startsAt", event.target.value)}
              disabled={submitting}
            />
          </label>
          <label>
            <span>Ends (Africa/Nairobi)</span>
            <input
              name="endsAt"
              type="datetime-local"
              required
              value={form.endsAt}
              onChange={(event) => updateForm("endsAt", event.target.value)}
              disabled={submitting}
            />
          </label>
        </div>

        <div className="admin-form-grid admin-discount-scopes">
          <label>
            <span>Eligible matches (empty means all matches)</span>
            <select
              name="matchIds"
              multiple
              size={Math.min(5, Math.max(2, matches.length))}
              value={form.matchIds}
              onChange={(event) =>
                updateForm(
                  "matchIds",
                  [...event.target.selectedOptions].map((option) => option.value),
                )
              }
              disabled={submitting}
            >
              {matches.map((match) => (
                <option key={match.id} value={String(match.id)}>{match.title}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Eligible ticket classes (empty means all classes)</span>
            <select
              name="ticketClassIds"
              multiple
              size={Math.min(5, Math.max(2, classes.length))}
              value={form.ticketClassIds}
              onChange={(event) =>
                updateForm(
                  "ticketClassIds",
                  [...event.target.selectedOptions].map((option) => option.value),
                )
              }
              disabled={submitting}
            >
              {classes.map((ticketClass) => (
                <option key={ticketClass.ticketClassId} value={String(ticketClass.ticketClassId)}>
                  {ticketClass.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="admin-discount-flags">
          <label className="admin-checkbox">
            <input
              name="active"
              type="checkbox"
              checked={form.active}
              onChange={(event) => updateForm("active", event.target.checked)}
              disabled={submitting}
            />
            Active
          </label>
          <label className="admin-checkbox">
            <input
              name="allowStacking"
              type="checkbox"
              checked={form.allowStacking}
              onChange={(event) => updateForm("allowStacking", event.target.checked)}
              disabled={submitting}
            />
            Allow stacking
          </label>
        </div>
        <p className="admin-form-hint">
          The stacking flag is saved, but reservations currently apply one eligible discount.
          Discount rules are automatically evaluated at reservation; customers do not enter a code.
          The current API has no minimum-purchase field.
        </p>
        <div className="admin-form-actions">
          <button className="admin-primary-link" type="submit" disabled={submitting}>
            {submitting ? "Saving..." : editing ? "Save discount" : "Create discount"}
          </button>
          {editing && (
            <button
              type="button"
              className="admin-secondary-link"
              onClick={() => {
                setSuccess("");
                setEditing(null);
              }}
              disabled={submitting}
            >
              Cancel edit
            </button>
          )}
        </div>
      </form>

      <section className="admin-table-wrap" aria-label="Discount records">
        {items.length === 0 ? (
          <p className="admin-empty" role="status">No discounts have been created.</p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Name and eligibility</th>
                <th>Type and value</th>
                <th>Validity</th>
                <th>Ticket use</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const status = getDiscountStatus(item);
                return (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.name}</strong>
                      <span>{item.description || "No description"}</span>
                      <span>
                        Matches: {getScopeLabels(item.matchIds, matches, "id", "title", "All matches")}
                      </span>
                      <span>
                        Classes: {getScopeLabels(item.ticketClassIds, classes, "ticketClassId", "name", "All classes")}
                      </span>
                    </td>
                    <td>
                      <strong>{item.type}</strong>
                      <span>{formatDiscountValue(item)}</span>
                      <span>
                        {item.maximumDiscountAmount == null
                          ? "No maximum discount cap"
                          : `Maximum cap: KES ${Number(item.maximumDiscountAmount).toFixed(2)}`}
                      </span>
                    </td>
                    <td>
                      <span>Starts {formatStadiumDateTime(item.startsAt)}</span>
                      <span>Ends {formatStadiumDateTime(item.endsAt)}</span>
                    </td>
                    <td>
                      <span>
                        Reserved {item.ticketsReserved ?? 0} | Sold {item.ticketsSold ?? 0}
                      </span>
                      <span>
                        {item.maximumTickets == null
                          ? "No ticket limit"
                          : `Limit ${item.maximumTickets}`}
                      </span>
                    </td>
                    <td>
                      <span className={`discount-status discount-status--${status.toLowerCase().replaceAll(" ", "-")}`}>
                        {item.active ? "ACTIVE" : "INACTIVE"}
                      </span>
                      <span>{status}</span>
                      <span>{item.allowStacking ? "Stacking flag on" : "Stacking flag off"}</span>
                    </td>
                    <td>
                      <div className="admin-table-actions discount-actions">
                        <button
                          type="button"
                          onClick={() => {
                            setSuccess("");
                            setEditing(item);
                          }}
                          disabled={submitting || updatingId != null}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          aria-label={`${item.active ? "Deactivate" : "Activate"} ${item.name}`}
                          onClick={() => toggleActive(item)}
                          disabled={
                            submitting ||
                            updatingId === item.id ||
                            updatingId != null ||
                            String(editing?.id) === String(item.id)
                          }
                        >
                          {updatingId === item.id
                            ? "Saving..."
                            : item.active
                              ? "Deactivate"
                              : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
