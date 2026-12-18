import { Fragment, useEffect, useMemo, useState } from "react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { reservations } from "../../services/adminOperations.js";
import {
  formatStadiumDateTime,
  toStadiumDateTimeInput,
} from "../../utils/matchDateTime.js";
import "./AdminReservationsPage.css";

const RESERVATION_STATUS_LABELS = {
  HELD: "Held",
  PAYMENT_PENDING: "Payment pending",
  CONFIRMED: "Confirmed",
  EXPIRED: "Expired",
  CANCELLED: "Cancelled",
};

const KNOWN_RESERVATION_STATUSES = Object.keys(RESERVATION_STATUS_LABELS);

function isValidReservationRecord(item) {
  return Boolean(
    item &&
    item.reservationId != null &&
    String(item.reservationId).trim() &&
    typeof item.reference === "string" &&
    item.reference.trim() &&
    typeof item.status === "string" &&
    item.status.trim() &&
    (item.customerName == null || typeof item.customerName === "string") &&
    (item.matchId == null || ["string", "number"].includes(typeof item.matchId)) &&
    (item.matchTitle == null || typeof item.matchTitle === "string") &&
    (item.seatCode == null || typeof item.seatCode === "string") &&
    (item.expiresAt == null ||
      (typeof item.expiresAt === "string" && Number.isFinite(Date.parse(item.expiresAt)))) &&
    ["originalPrice", "discountAmount", "finalPrice"].every(
      (field) =>
        item[field] == null ||
        typeof item[field] === "number" ||
        (typeof item[field] === "string" && Number.isFinite(Number(item[field]))),
    )
  );
}

function formatStatus(status) {
  const normalized = String(status || "").trim().toUpperCase();
  if (RESERVATION_STATUS_LABELS[normalized]) return RESERVATION_STATUS_LABELS[normalized];
  return normalized
    ? normalized.toLowerCase().replace(/(^|_)([a-z])/g, (_, separator, letter) =>
        `${separator ? " " : ""}${letter.toUpperCase()}`,
      )
    : "Unknown";
}

function statusClass(status) {
  return String(status || "unknown")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
}

function formatKes(value) {
  if (value == null || value === "") return "Not supplied";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "Not supplied";
  return `KES ${amount.toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatTimestamp(value) {
  return value ? formatStadiumDateTime(value) : "Not returned by endpoint";
}

function getLocalDate(value) {
  return value ? toStadiumDateTimeInput(value).slice(0, 10) : "";
}

function getPaymentStatus(item) {
  return typeof item.paymentStatus === "string" && item.paymentStatus.trim()
    ? formatStatus(item.paymentStatus)
    : "Payment status not returned";
}

function getTicketClass(item) {
  return item.ticketClass || item.ticketClassName || "Ticket class not returned by the reservations endpoint";
}

function detailId(reservationId) {
  return `reservation-details-${String(reservationId).replace(/[^a-zA-Z0-9_-]/g, "-")}`;
}

export default function AdminReservationsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [referenceSearch, setReferenceSearch] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [matchFilter, setMatchFilter] = useState("");
  const [expiryDateFilter, setExpiryDateFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [attempt, setAttempt] = useState(0);
  usePageTitle("Reservations");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    reservations.list({ signal: controller.signal })
      .then((response) => {
        if (!Array.isArray(response) || response.some((item) => !isValidReservationRecord(item))) {
          throw new Error("The reservations service returned an unexpected response.");
        }
        if (!controller.signal.aborted) {
          setItems(response);
          setSelectedId(null);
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

  const matches = useMemo(() => {
    const uniqueMatches = new Map();
    for (const item of items) {
      if (item.matchId == null) continue;
      uniqueMatches.set(String(item.matchId), item.matchTitle || `Match ${item.matchId}`);
    }
    return [...uniqueMatches.entries()]
      .map(([id, title]) => ({ id, title }))
      .sort((left, right) => left.title.localeCompare(right.title));
  }, [items]);

  const statuses = useMemo(() => {
    const known = new Set(KNOWN_RESERVATION_STATUSES);
    const additional = items
      .map((item) => String(item.status).trim().toUpperCase())
      .filter((status) => status && !known.has(status));
    return [...KNOWN_RESERVATION_STATUSES, ...new Set(additional)];
  }, [items]);

  const visible = useMemo(() => {
    const referenceQuery = referenceSearch.trim().toLocaleLowerCase();
    const customerQuery = customerSearch.trim().toLocaleLowerCase();
    return items.filter((item) =>
      (!referenceQuery || item.reference.toLocaleLowerCase().includes(referenceQuery)) &&
      (!customerQuery || String(item.customerName || "").toLocaleLowerCase().includes(customerQuery)) &&
      (!matchFilter || String(item.matchId) === matchFilter) &&
      (!expiryDateFilter || getLocalDate(item.expiresAt) === expiryDateFilter) &&
      (!statusFilter || String(item.status).toUpperCase() === statusFilter),
    );
  }, [customerSearch, expiryDateFilter, items, matchFilter, referenceSearch, statusFilter]);

  function clearFilters() {
    setReferenceSearch("");
    setCustomerSearch("");
    setMatchFilter("");
    setExpiryDateFilter("");
    setStatusFilter("");
  }

  if (loading) {
    return <LoadingSkeleton count={4} variant="detail" label="Loading reservations" />;
  }
  if (error) {
    return (
      <>
        <PageHeader title="Reservations" />
        <ErrorState
          title="Reservations unavailable"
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
        title="Reservations"
        description="Read-only view of customer holds and confirmed reservations returned by the reservation service."
      />

      <div className="admin-reservation-filters" aria-label="Reservation filters">
        <label>
          <span>Reservation reference</span>
          <input
            aria-label="Reservation reference"
            value={referenceSearch}
            onChange={(event) => setReferenceSearch(event.target.value)}
            placeholder="Search reference"
          />
        </label>
        <label>
          <span>Customer</span>
          <input
            aria-label="Customer"
            value={customerSearch}
            onChange={(event) => setCustomerSearch(event.target.value)}
            placeholder="Search customer name"
          />
        </label>
        <label>
          <span>Match</span>
          <select
            aria-label="Match"
            value={matchFilter}
            onChange={(event) => setMatchFilter(event.target.value)}
          >
            <option value="">All matches</option>
            {matches.map((match) => (
              <option key={match.id} value={match.id}>{match.title}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Expiry date</span>
          <input
            aria-label="Expiry date"
            type="date"
            value={expiryDateFilter}
            onChange={(event) => setExpiryDateFilter(event.target.value)}
          />
        </label>
        <label>
          <span>Reservation status</span>
          <select
            aria-label="Reservation status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="">All statuses</option>
            {statuses.map((status) => (
              <option key={status} value={status}>{formatStatus(status)}</option>
            ))}
          </select>
        </label>
        <button type="button" className="admin-secondary-link" onClick={clearFilters}>
          Clear filters
        </button>
      </div>
      <p className="admin-reservation-filter-note">
        The expiry date filter uses the hold expiry timestamp; the reservations endpoint does not return a creation timestamp.
      </p>

      <p className="admin-reservation-count" role="status">
        Showing {visible.length} of {items.length} returned reservations. The API returns at most 1,000 newest records; no server pagination is available.
      </p>

      <section className="admin-table-wrap" aria-label="Reservation records">
        {visible.length === 0 ? (
          <p className="admin-empty" role="status">
            {items.length === 0
              ? "No reservations have been returned."
              : "No reservations match these filters."}
          </p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Customer</th>
                <th>Match</th>
                <th>Seat</th>
                <th>Reservation status</th>
                <th>Payment status</th>
                <th>Final amount</th>
                <th>Hold expires</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => {
                const isSelected = String(selectedId) === String(item.reservationId);
                const detailsId = detailId(item.reservationId);
                return (
                  <Fragment key={item.reservationId}>
                    <tr>
                      <td><strong>{item.reference}</strong></td>
                      <td>{item.customerName || "Customer name unavailable"}</td>
                      <td>{item.matchTitle || "Match unavailable"}</td>
                      <td>{item.seatCode || "Seat unavailable"}</td>
                      <td>
                        <span className={`reservation-status reservation-status--${statusClass(item.status)}`}>
                          {formatStatus(item.status)}
                        </span>
                      </td>
                      <td>{getPaymentStatus(item)}</td>
                      <td>{formatKes(item.finalPrice)}</td>
                      <td>{formatTimestamp(item.expiresAt)}</td>
                      <td>
                        <button
                          type="button"
                          className="admin-secondary-link"
                          aria-expanded={isSelected}
                          aria-controls={detailsId}
                          aria-label={`${isSelected ? "Hide" : "View"} reservation ${item.reference}`}
                          onClick={() =>
                            setSelectedId(isSelected ? null : item.reservationId)
                          }
                        >
                          {isSelected ? "Hide" : "View"}
                        </button>
                      </td>
                    </tr>
                    {isSelected && (
                      <tr>
                        <td colSpan={9} className="admin-reservation-details-cell">
                          <section
                            id={detailsId}
                            className="admin-reservation-details"
                            aria-label={`Reservation details ${item.reference}`}
                          >
                            <h2>Reservation details</h2>
                            <dl>
                              <div><dt>Reference</dt><dd>{item.reference}</dd></div>
                              <div><dt>Customer</dt><dd>{item.customerName || "Customer name unavailable"}</dd></div>
                              <div><dt>Match</dt><dd>{item.matchTitle || "Match unavailable"}</dd></div>
                              <div><dt>Seat</dt><dd>{item.seatCode || "Seat unavailable"}</dd></div>
                              <div><dt>Ticket class</dt><dd>{getTicketClass(item)}</dd></div>
                              <div>
                                <dt>Reservation status</dt>
                                <dd>
                                  <span className={`reservation-status reservation-status--${statusClass(item.status)}`}>
                                    {formatStatus(item.status)}
                                  </span>
                                </dd>
                              </div>
                              <div>
                                <dt>Payment status</dt>
                                <dd>
                                  {item.paymentStatus
                                    ? formatStatus(item.paymentStatus)
                                    : "Payment status not returned by the reservations endpoint"}
                                </dd>
                              </div>
                              <div><dt>Original amount</dt><dd>{formatKes(item.originalPrice)}</dd></div>
                              <div><dt>Discount amount</dt><dd>{formatKes(item.discountAmount)}</dd></div>
                              <div><dt>Backend-confirmed final amount</dt><dd>{formatKes(item.finalPrice)}</dd></div>
                              <div><dt>Created at</dt><dd>{formatTimestamp(item.createdAt)}</dd></div>
                              <div><dt>Hold expires</dt><dd>{formatTimestamp(item.expiresAt)}</dd></div>
                            </dl>
                            <p>This is a read-only view. Reservation state and payment behavior are not changed here.</p>
                          </section>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
