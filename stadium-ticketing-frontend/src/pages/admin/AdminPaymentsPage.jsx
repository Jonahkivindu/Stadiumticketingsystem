import { Fragment, useEffect, useMemo, useState } from "react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { payments } from "../../services/adminOperations.js";
import { formatStadiumDateTime, toStadiumDateTimeInput } from "../../utils/matchDateTime.js";
import "./AdminPaymentsPage.css";

const PAYMENT_STATUS_LABELS = {
  INITIATED: "Initiated",
  PENDING: "Pending",
  SUCCESSFUL: "Successful",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};

const PAYMENT_METHOD_LABELS = {
  MPESA: "M-Pesa",
  WALLET: "Wallet",
  COMBINED: "Combined",
};

function isOptionalString(value) {
  return value == null || typeof value === "string";
}

function isOptionalNumber(value) {
  return (
    value == null ||
    (typeof value === "number" && Number.isFinite(value)) ||
    (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value)))
  );
}

function isPresentNumber(value) {
  return value != null && isOptionalNumber(value);
}

function isOptionalTimestamp(value) {
  return value == null || (typeof value === "string" && Number.isFinite(Date.parse(value)));
}

function isValidPaymentRecord(item) {
  return Boolean(
    item &&
    item.paymentId != null &&
    String(item.paymentId).trim() &&
    typeof item.reference === "string" &&
    item.reference.trim() &&
    typeof item.status === "string" &&
    item.status.trim() &&
    typeof item.method === "string" &&
    item.method.trim() &&
    ["amount", "walletAmount", "pointsUsed", "pointsValue", "mpesaAmount"].every(
      (field) => isPresentNumber(item[field]),
    ) &&
    ["currency", "receiptNumber", "checkoutRequestId", "merchantRequestId", "failureReason", "customerName", "matchTitle"]
      .every((field) => isOptionalString(item[field])) &&
    item.createdAt != null &&
    isOptionalTimestamp(item.createdAt) &&
    ["callbackReceivedAt", "lastReconciliationAttemptAt"]
      .every((field) => isOptionalTimestamp(item[field]))
  );
}

function isValidUnresolvedRecord(item) {
  return Boolean(
    item &&
    item.paymentId != null &&
    String(item.paymentId).trim() &&
    typeof item.status === "string" &&
    item.status.trim() &&
    (item.history == null || Array.isArray(item.history))
  );
}

function formatStatus(status) {
  const normalized = String(status || "").trim().toUpperCase();
  if (PAYMENT_STATUS_LABELS[normalized]) return PAYMENT_STATUS_LABELS[normalized];
  return normalized
    ? normalized.toLowerCase().replace(/(^|_)([a-z])/g, (_, separator, letter) =>
        `${separator ? " " : ""}${letter.toUpperCase()}`,
      )
    : "Unknown";
}

function statusClass(status) {
  return String(status || "unknown").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function formatMethod(method) {
  const normalized = String(method || "").trim().toUpperCase();
  return PAYMENT_METHOD_LABELS[normalized] || (normalized || "Not supplied");
}

function formatAmount(value) {
  if (value == null || value === "") return "Not supplied";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "Not supplied";
  return amount.toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatCount(value) {
  if (value == null || value === "") return "Not supplied";
  const count = Number(value);
  if (!Number.isSafeInteger(count)) return "Not supplied";
  return count.toLocaleString("en-KE");
}

function formatTimestamp(value) {
  return value ? formatStadiumDateTime(value) : "Not returned by endpoint";
}

function getLocalDate(value) {
  return value ? toStadiumDateTimeInput(value).slice(0, 10) : "";
}

function getPaymentId(payment) {
  return payment.paymentId ?? payment.id;
}

function isUnresolved(payment) {
  return Boolean(
    payment.unresolvedRecord ||
    (String(payment.status).toUpperCase() === "PENDING" &&
      !String(payment.checkoutRequestId || "").trim()),
  );
}

function canReconcile(payment) {
  return (
    String(payment.status).toUpperCase() === "PENDING" &&
    Boolean(String(payment.checkoutRequestId || "").trim()) &&
    !payment.unresolvedRecord
  );
}

function detailId(paymentId) {
  return `payment-details-${String(paymentId).replace(/[^a-zA-Z0-9_-]/g, "-")}`;
}

export default function AdminPaymentsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [createdDateFilter, setCreatedDateFilter] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [pendingReconciliation, setPendingReconciliation] = useState(null);
  const [isReconciling, setIsReconciling] = useState(false);
  const [reconciliationError, setReconciliationError] = useState("");
  const [reconciliationSuccess, setReconciliationSuccess] = useState("");
  const [attempt, setAttempt] = useState(0);
  usePageTitle("Payments");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      payments.list({ signal: controller.signal }),
      payments.unresolved({ signal: controller.signal }),
    ])
      .then(([allPayments, unresolvedPayments]) => {
        if (
          !Array.isArray(allPayments) ||
          allPayments.some((payment) => !isValidPaymentRecord(payment)) ||
          !Array.isArray(unresolvedPayments) ||
          unresolvedPayments.some((payment) => !isValidUnresolvedRecord(payment))
        ) {
          throw new Error("The payments service returned an unexpected response.");
        }
        if (controller.signal.aborted) return;
        const unresolvedById = new Map(
          unresolvedPayments.map((payment) => [String(payment.paymentId), payment]),
        );
        setItems(allPayments.map((payment) => {
          const review = unresolvedById.get(String(getPaymentId(payment)));
          return {
            ...payment,
            merchantRequestId: payment.merchantRequestId ?? review?.merchantRequestId ?? null,
            checkoutRequestId: payment.checkoutRequestId ?? review?.checkoutRequestId ?? null,
            receiptNumber: payment.receiptNumber ?? review?.receiptNumber ?? null,
            callbackReceivedAt: payment.callbackReceivedAt ?? review?.callbackReceivedAt ?? null,
            lastReconciliationAttemptAt:
              payment.lastReconciliationAttemptAt ?? review?.lastReconciliationAttemptAt ?? null,
            failureReason: payment.failureReason ?? review?.failureReason ?? null,
            unresolvedRecord: review || null,
          };
        }));
        setSelectedId(null);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  const statuses = useMemo(() => {
    const known = new Set(Object.keys(PAYMENT_STATUS_LABELS));
    const additional = items
      .map((item) => String(item.status).trim().toUpperCase())
      .filter((status) => status && !known.has(status));
    return [...Object.keys(PAYMENT_STATUS_LABELS), ...new Set(additional)];
  }, [items]);

  const methods = useMemo(
    () => [...new Set(items.map((item) => String(item.method).trim().toUpperCase()).filter(Boolean))],
    [items],
  );

  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return items.filter((item) => {
      const searchable = [
        item.reference,
        item.status,
        item.method,
        item.customerName,
        item.matchTitle,
        item.checkoutRequestId,
        item.merchantRequestId,
        item.receiptNumber,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase();
      return (
        (!query || searchable.includes(query)) &&
        (!statusFilter || String(item.status).toUpperCase() === statusFilter) &&
        (!methodFilter || String(item.method).toUpperCase() === methodFilter) &&
        (!createdDateFilter || getLocalDate(item.createdAt) === createdDateFilter)
      );
    });
  }, [createdDateFilter, items, methodFilter, search, statusFilter]);

  async function requestReconciliation() {
    if (!pendingReconciliation || isReconciling) return;
    const payment = pendingReconciliation;
    setIsReconciling(true);
    setReconciliationError("");
    try {
      const response = await payments.reconcile(getPaymentId(payment));
      const responseId = response?.id ?? response?.paymentId;
      if (
        responseId == null ||
        String(responseId) !== String(getPaymentId(payment)) ||
        typeof response.status !== "string"
      ) {
        throw new Error("The reconciliation endpoint returned an unexpected payment response.");
      }
      setReconciliationSuccess(
        `${payment.reference}: provider query returned ${formatStatus(response.status)}. Payment records are refreshing.`,
      );
      setPendingReconciliation(null);
      setAttempt((value) => value + 1);
    } catch (requestError) {
      setReconciliationError(requestError?.message || "Payment status could not be reconciled.");
    } finally {
      setIsReconciling(false);
    }
  }

  function clearFilters() {
    setSearch("");
    setStatusFilter("");
    setMethodFilter("");
    setCreatedDateFilter("");
  }

  if (loading) {
    return <LoadingSkeleton count={4} variant="detail" label="Loading payments" />;
  }
  if (error) {
    return (
      <>
        <PageHeader title="Payments" />
        <ErrorState
          title="Payments unavailable"
          message={error.message}
          onRetry={() => setAttempt((value) => value + 1)}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="FINANCE"
        title="Payments"
        description="Payment records with payment status shown separately from reservation status. Reservation status and reservation references are not included in this response."
      />
      {reconciliationSuccess && (
        <p className="admin-success" role="status">{reconciliationSuccess}</p>
      )}

      <div className="admin-payment-filters" aria-label="Payment filters">
        <label>
          <span>Search payments</span>
          <input
            aria-label="Search payments"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Reference, customer, match, provider reference"
          />
        </label>
        <label>
          <span>Payment status</span>
          <select
            aria-label="Payment status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="">All statuses</option>
            {statuses.map((status) => (
              <option key={status} value={status}>{formatStatus(status)}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Payment method</span>
          <select
            aria-label="Payment method"
            value={methodFilter}
            onChange={(event) => setMethodFilter(event.target.value)}
          >
            <option value="">All methods</option>
            {methods.map((method) => (
              <option key={method} value={method}>{formatMethod(method)}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Created date</span>
          <input
            aria-label="Created date"
            type="date"
            value={createdDateFilter}
            onChange={(event) => setCreatedDateFilter(event.target.value)}
          />
        </label>
        <button type="button" className="admin-secondary-link" onClick={clearFilters}>
          Clear filters
        </button>
      </div>

      <p className="admin-payment-count" role="status">
        Showing {visible.length} of {items.length} returned payments. The API returns at most 1,000 newest records; no server pagination is available.
      </p>

      <section className="admin-table-wrap" aria-label="Payment records">
        {visible.length === 0 ? (
          <p className="admin-empty" role="status">
            {items.length === 0
              ? "No payment records have been returned."
              : "No payments match these filters."}
          </p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Payment reference</th>
                <th>Customer</th>
                <th>Match</th>
                <th>Method</th>
                <th>Payment status</th>
                <th>Total amount</th>
                <th>M-Pesa amount</th>
                <th>Created</th>
                <th>Details / actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => {
                const paymentId = getPaymentId(item);
                const selected = String(selectedId) === String(paymentId);
                const detailsId = detailId(paymentId);
                const canQuery = canReconcile(item);
                return (
                  <Fragment key={paymentId}>
                    <tr>
                      <td><strong>{item.reference}</strong></td>
                      <td>{item.customerName || "Customer name not returned"}</td>
                      <td>{item.matchTitle || "Match not returned"}</td>
                      <td>{formatMethod(item.method)}</td>
                      <td>
                        <span className={`payment-status payment-status--${statusClass(item.status)}`}>
                          {formatStatus(item.status)}
                        </span>
                        {isUnresolved(item) && (
                          <span className="payment-review-note">Unresolved; manual review required</span>
                        )}
                      </td>
                      <td>
                        <strong>{formatAmount(item.amount)}</strong>
                        <span className="payment-currency">
                          {item.currency || "Currency not returned"}
                        </span>
                      </td>
                      <td>{formatAmount(item.mpesaAmount)}</td>
                      <td>{formatTimestamp(item.createdAt)}</td>
                      <td>
                        <div className="admin-table-actions payment-row-actions">
                          <button
                            type="button"
                            aria-expanded={selected}
                            aria-controls={detailsId}
                            aria-label={`${selected ? "Hide" : "View"} payment ${item.reference}`}
                            onClick={() => setSelectedId(selected ? null : paymentId)}
                          >
                            {selected ? "Hide" : "View"}
                          </button>
                          {canQuery && (
                            <button
                              type="button"
                              aria-label={`Query M-Pesa status for ${item.reference}`}
                              onClick={() => {
                                setReconciliationError("");
                                setPendingReconciliation(item);
                              }}
                            >
                              Query M-Pesa status
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {selected && (
                      <tr>
                        <td colSpan={9} className="admin-payment-details-cell">
                          <section
                            id={detailsId}
                            className="admin-payment-details"
                            aria-label={`Payment details ${item.reference}`}
                          >
                            <h2>Payment details</h2>
                            <dl>
                              <div><dt>Payment reference</dt><dd>{item.reference}</dd></div>
                              <div><dt>Customer</dt><dd>{item.customerName || "Customer name not returned"}</dd></div>
                              <div><dt>Match</dt><dd>{item.matchTitle || "Match not returned"}</dd></div>
                              <div><dt>Payment method</dt><dd>{formatMethod(item.method)}</dd></div>
                              <div>
                                <dt>Payment status</dt>
                                <dd>{formatStatus(item.status)}</dd>
                              </div>
                              <div>
                                <dt>Reservation status</dt>
                                <dd>Reservation status not returned by the payments endpoint</dd>
                              </div>
                              <div>
                                <dt>Reservation reference</dt>
                                <dd>Reservation reference not returned by the payments endpoint</dd>
                              </div>
                              <div>
                                <dt>Currency</dt>
                                <dd>{item.currency || "Currency not returned by the payments endpoint"}</dd>
                              </div>
                              <div><dt>Total amount</dt><dd>{formatAmount(item.amount)}</dd></div>
                              <div><dt>Wallet amount</dt><dd>{formatAmount(item.walletAmount)}</dd></div>
                              <div><dt>Points used</dt><dd>{formatCount(item.pointsUsed)}</dd></div>
                              <div><dt>Points value</dt><dd>{formatAmount(item.pointsValue)}</dd></div>
                              <div><dt>M-Pesa amount</dt><dd>{formatAmount(item.mpesaAmount)}</dd></div>
                              <div><dt>Merchant request ID</dt><dd>{item.merchantRequestId || "Not returned by endpoint"}</dd></div>
                              <div><dt>Checkout request ID</dt><dd>{item.checkoutRequestId || "Not returned by endpoint"}</dd></div>
                              <div><dt>M-Pesa receipt number</dt><dd>{item.receiptNumber || "Not returned by endpoint"}</dd></div>
                              <div><dt>Created at</dt><dd>{formatTimestamp(item.createdAt)}</dd></div>
                              <div><dt>Callback received</dt><dd>{formatTimestamp(item.callbackReceivedAt)}</dd></div>
                              <div><dt>Last reconciliation attempt</dt><dd>{formatTimestamp(item.lastReconciliationAttemptAt)}</dd></div>
                            </dl>
                            {item.failureReason && (
                              <p className="payment-failure-reason">
                                <strong>Failure or unresolved reason:</strong> {item.failureReason}
                              </p>
                            )}
                            {isUnresolved(item) && (
                              <p className="payment-review-note">
                                This pending payment has no queryable checkout reference. Review it through approved finance procedures; no review action is available on this page.
                              </p>
                            )}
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

      {pendingReconciliation && (
        <div className="admin-payment-dialog-backdrop">
          <section
            className="admin-payment-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-reconcile-title"
            aria-describedby="payment-reconcile-description"
          >
            <p className="admin-payment-dialog__eyebrow">EXTERNAL PROVIDER QUERY</p>
            <h2 id="payment-reconcile-title">Confirm M-Pesa status query</h2>
            <p id="payment-reconcile-description">
              This sends a status query to M-Pesa Daraja for payment {pendingReconciliation.reference}.
              It may change the payment status and related reservation or ticket state. If payment succeeded
              after the reservation hold expired, the result may require separate refund review.
            </p>
            <p className="admin-payment-dialog__warning">
              This is not a read-only refresh and should only be used by an authorized finance officer or super admin after review.
            </p>
            {reconciliationError && (
              <p className="admin-error" role="alert">{reconciliationError}</p>
            )}
            <div className="admin-form-actions">
              <button
                type="button"
                className="admin-secondary-link"
                disabled={isReconciling}
                autoFocus
                onClick={() => setPendingReconciliation(null)}
              >
                Cancel query
              </button>
              <button
                type="button"
                className="admin-danger-link"
                disabled={isReconciling}
                onClick={requestReconciliation}
              >
                {isReconciling ? "Querying provider..." : "Confirm and query Daraja"}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
