import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { customers, refunds } from "../../services/adminOperations.js";
import "./AdminRefundsPage.css";

const REFUND_STATUSES = ["REQUESTED", "PROCESSING", "COMPLETED", "FAILED", "REJECTED"];
const MANUAL_RESOLUTIONS = [
  "CONFIRMED_COMPLETED",
  "CONFIRMED_FAILED",
  "UNRESOLVED",
];
const MAX_LONG_ID = "9223372036854775807";

function isIdentifier(value) {
  return (
    (typeof value === "number" && Number.isFinite(value) && value > 0) ||
    (typeof value === "string" && value.trim() !== "")
  );
}

function normalizeRefund(value) {
  const id = value?.id ?? value?.refundId;
  const status = typeof value?.status === "string" ? value.status.trim().toUpperCase() : "";
  if (!value || typeof value !== "object" || !isIdentifier(id) || !status) {
    throw new Error("The refunds endpoint returned an unexpected refund record.");
  }

  return {
    id,
    paymentId: value.paymentId ?? null,
    ticketId: value.ticketId ?? null,
    customerId: value.customerId ?? null,
    status,
    amount: value.amount ?? null,
    walletAmountToReturn: value.walletAmountToReturn ?? null,
    pointsToReturn: value.pointsToReturn ?? null,
    reason: typeof value.reason === "string" ? value.reason : "",
    reviewNote: typeof value.reviewNote === "string" ? value.reviewNote : "",
    failureReason: typeof value.failureReason === "string" ? value.failureReason : "",
    providerTransactionId: typeof value.providerTransactionId === "string"
      ? value.providerTransactionId
      : "",
    requestedAt: value.requestedAt ?? null,
    reviewedAt: value.reviewedAt ?? null,
    completedAt: value.completedAt ?? null,
  };
}

function normalizeRefundList(response) {
  if (!Array.isArray(response)) {
    throw new Error("The refunds endpoint returned an unexpected response.");
  }
  return response.map(normalizeRefund);
}

function normalizeCustomer(value) {
  if (
    !value ||
    typeof value !== "object" ||
    !isIdentifier(value.id) ||
    typeof value.fullName !== "string" ||
    typeof value.email !== "string"
  ) {
    throw new Error("The customer search endpoint returned an unexpected record.");
  }
  return {
    id: value.id,
    fullName: value.fullName,
    email: value.email,
  };
}

function normalizeCustomerList(response) {
  if (!Array.isArray(response)) {
    throw new Error("The customer search endpoint returned an unexpected response.");
  }
  return response.map(normalizeCustomer);
}

function formatStatus(status) {
  return status || "Status not returned";
}

function formatAmount(value) {
  if (value == null || value === "") return "Amount not returned";
  const amount = Number(value);
  return Number.isFinite(amount)
    ? amount.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : "Amount not returned";
}

function formatDateTime(value) {
  if (!value) return "Not returned";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
}

function validLongId(value) {
  const trimmed = value.trim();
  if (!/^[1-9]\d{0,18}$/.test(trimmed)) return false;
  return trimmed.length < MAX_LONG_ID.length || trimmed <= MAX_LONG_ID;
}

function normalizeActionResult(response, expectedId) {
  const id = response?.id ?? response?.refundId;
  const status = typeof response?.status === "string" ? response.status.trim().toUpperCase() : "";
  if (
    !isIdentifier(id) ||
    String(id) !== String(expectedId) ||
    !REFUND_STATUSES.includes(status)
  ) {
    throw new Error("The refund operation returned an unexpected response.");
  }
  return status;
}

function normalizeReview(value, expectedId) {
  const id = value?.refundId ?? value?.id;
  if (
    !isIdentifier(id) ||
    String(id) !== String(expectedId) ||
    typeof value.status !== "string" ||
    !Array.isArray(value.history)
  ) {
    throw new Error("The refund review endpoint returned an unexpected response.");
  }
  return {
    ...normalizeRefund(value),
    providerConversationId: value.providerConversationId ?? "",
    originatorConversationId: value.originatorConversationId ?? "",
    callbackStatus: value.callbackStatus ?? "Not returned",
    history: value.history,
  };
}

function CustomerSupportRefunds() {
  const [query, setQuery] = useState("");
  const [customerResults, setCustomerResults] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerSearchLoading, setCustomerSearchLoading] = useState(false);
  const [customerSearchError, setCustomerSearchError] = useState("");
  const [customerRefunds, setCustomerRefunds] = useState([]);
  const [refundsLoading, setRefundsLoading] = useState(false);
  const [refundsError, setRefundsError] = useState("");
  const [paymentId, setPaymentId] = useState("");
  const [reason, setReason] = useState("");
  const [requestDialog, setRequestDialog] = useState(null);
  const [requestError, setRequestError] = useState("");
  const [requestSuccess, setRequestSuccess] = useState("");
  const [requesting, setRequesting] = useState(false);
  const requestLock = useRef(false);
  const historyRequestId = useRef(0);

  async function searchCustomers(event) {
    event.preventDefault();
    if (requestDialog) return;
    const searchTerm = query.trim();
    if (!searchTerm) {
      setCustomerSearchError("Enter a customer name, email or phone number to search.");
      return;
    }

    setCustomerSearchLoading(true);
    setCustomerSearchError("");
    setSelectedCustomer(null);
    setCustomerRefunds([]);
    setRefundsError("");
    try {
      setCustomerResults(normalizeCustomerList(await customers.search(searchTerm)));
    } catch (error) {
      setCustomerResults([]);
      setCustomerSearchError(error?.message || "Customer search could not be completed.");
    } finally {
      setCustomerSearchLoading(false);
    }
  }

  async function loadCustomerRefunds(customer) {
    const currentRequestId = historyRequestId.current + 1;
    historyRequestId.current = currentRequestId;
    setSelectedCustomer(customer);
    setCustomerRefunds([]);
    setRefundsLoading(true);
    setRefundsError("");
    setRequestSuccess("");
    try {
      const response = await refunds.forCustomer(customer.id, {
        signal: new AbortController().signal,
      });
      if (historyRequestId.current === currentRequestId) {
        setCustomerRefunds(normalizeRefundList(response));
      }
    } catch (error) {
      if (historyRequestId.current === currentRequestId) {
        setRefundsError(error?.message || "Customer refund records could not be loaded.");
      }
    } finally {
      if (historyRequestId.current === currentRequestId) setRefundsLoading(false);
    }
  }

  function prepareRequest(event) {
    event.preventDefault();
    setRequestError("");
    setRequestSuccess("");
    if (!selectedCustomer) {
      setRequestError("Select a customer before submitting a refund request.");
      return;
    }
    if (!validLongId(paymentId)) {
      setRequestError("Enter a valid positive payment ID.");
      return;
    }
    if (!reason.trim() || reason.trim().length > 1000) {
      setRequestError("Enter a refund reason of 1 to 1,000 characters.");
      return;
    }
    setRequestDialog({
      customer: selectedCustomer,
      paymentId: paymentId.trim(),
      reason: reason.trim(),
    });
  }

  async function confirmRequest() {
    if (!requestDialog || requestLock.current) return;
    requestLock.current = true;
    setRequesting(true);
    setRequestError("");
    try {
      const created = normalizeRefund(await refunds.requestForCustomer(
        requestDialog.customer.id,
        requestDialog.paymentId,
        requestDialog.reason,
      ));
      if (
        String(created.customerId) !== String(requestDialog.customer.id) ||
        String(created.paymentId) !== String(requestDialog.paymentId) ||
        created.status !== "REQUESTED"
      ) {
        throw new Error("The refund request endpoint returned an unexpected response.");
      }
      setCustomerRefunds((current) => [
        created,
        ...current.filter((item) => String(item.id) !== String(created.id)),
      ]);
      setPaymentId("");
      setReason("");
      setRequestDialog(null);
      setRequestSuccess(`Refund request submitted for ${requestDialog.customer.fullName}.`);
    } catch (error) {
      setRequestDialog(null);
      setRequestError(
        `The request result could not be confirmed: ${error?.message || "Unknown error"}. Refresh the customer's refund records before retrying.`,
      );
      if (selectedCustomer) void loadCustomerRefunds(selectedCustomer);
    } finally {
      requestLock.current = false;
      setRequesting(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="CUSTOMER SUPPORT"
        title="Refund requests"
        description="Search for a customer to submit a refund request or track their existing requests. This view cannot approve or execute refunds."
      />

      {customerSearchError && <p className="admin-error" role="alert">{customerSearchError}</p>}
      <form className="admin-refund-toolbar admin-refund-toolbar--support" onSubmit={searchCustomers}>
        <label>
          <span>Find a customer</span>
          <span className="admin-refund-search-input">
            <Search size={16} aria-hidden="true" />
            <input
              aria-label="Find customer"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name, email or phone"
            />
          </span>
        </label>
        <button type="submit" className="admin-primary-link" disabled={customerSearchLoading || Boolean(requestDialog)}>
          {customerSearchLoading ? "Searching..." : "Search customers"}
        </button>
      </form>

      {customerResults.length > 0 && (
        <section className="admin-refund-customer-results" aria-label="Customer search results">
          <h2>Customers</h2>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr><th>Customer ID</th><th>Name</th><th>Email</th><th /></tr>
              </thead>
              <tbody>
                {customerResults.map((customer) => (
                  <tr key={customer.id}>
                    <td>{customer.id}</td>
                    <td><strong>{customer.fullName}</strong></td>
                    <td>{customer.email}</td>
                    <td>
                      <button
                        type="button"
                        className="admin-secondary-link"
                        disabled={Boolean(requestDialog)}
                        onClick={() => void loadCustomerRefunds(customer)}
                      >
                        View refunds for {customer.fullName}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {customerResults.length === 0 && !customerSearchLoading && !customerSearchError && query.trim() && (
        <p className="admin-empty" role="status">No customers match this search.</p>
      )}

      {selectedCustomer && (
        <section className="admin-refund-customer-panel" aria-label="Selected customer refunds">
          <div className="admin-refund-customer-panel__heading">
            <div>
              <h2>{selectedCustomer.fullName}</h2>
              <p>Customer ID {selectedCustomer.id} · {selectedCustomer.email}</p>
            </div>
            <button
              type="button"
              className="admin-secondary-link"
              disabled={refundsLoading || Boolean(requestDialog)}
              onClick={() => void loadCustomerRefunds(selectedCustomer)}
            >
              Refresh refunds
            </button>
          </div>

          {requestSuccess && <p className="admin-success" role="status">{requestSuccess}</p>}
          {requestError && <p className="admin-error" role="alert">{requestError}</p>}
          {refundsError && <p className="admin-error" role="alert">{refundsError}</p>}
          {refundsLoading ? (
            <p className="admin-refund-inline-status" role="status">Loading customer refunds…</p>
          ) : refundsError ? null : customerRefunds.length === 0 ? (
            <p className="admin-empty" role="status">No refund requests have been returned for this customer.</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr><th>Refund ID</th><th>Payment ID</th><th>Status</th><th>Amount</th><th>Reason</th><th>Requested</th></tr>
                </thead>
                <tbody>
                  {customerRefunds.map((refund) => (
                    <tr key={refund.id}>
                      <td><strong>{refund.id}</strong></td>
                      <td>{refund.paymentId ?? "Not returned"}</td>
                      <td><span className={`refund-status refund-status--${refund.status.toLowerCase()}`}>{formatStatus(refund.status)}</span></td>
                      <td>
                        {formatAmount(refund.amount)}
                        <small className="admin-refund-currency">Currency not returned</small>
                      </td>
                      <td>{refund.reason || "Reason not returned"}</td>
                      <td>{formatDateTime(refund.requestedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <form className="admin-refund-request-form" onSubmit={prepareRequest}>
            <h3>Submit a refund request</h3>
            <p>Enter the payment ID provided for the customer's payment. The backend verifies that it belongs to this customer and is refundable.</p>
            <label>
              <span>Payment ID</span>
              <input
                aria-label="Payment ID"
                inputMode="numeric"
                autoComplete="off"
                value={paymentId}
                onChange={(event) => setPaymentId(event.target.value)}
                maxLength={19}
              />
            </label>
            <label>
              <span>Reason</span>
              <textarea
                aria-label="Refund reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={1000}
                rows={3}
              />
            </label>
            <button type="submit" className="admin-primary-link" disabled={requesting || Boolean(requestDialog)}>
              Review refund request
            </button>
          </form>
        </section>
      )}

      {requestDialog && (
        <div className="admin-refund-dialog-backdrop">
          <section
            className="admin-refund-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="support-refund-confirm-title"
            aria-describedby="support-refund-confirm-description"
          >
            <p className="admin-refund-dialog__eyebrow">CUSTOMER SUPPORT REQUEST</p>
            <h2 id="support-refund-confirm-title">Confirm refund request</h2>
            <p id="support-refund-confirm-description">
              Submit a refund request for payment {requestDialog.paymentId} belonging to{" "}
              {requestDialog.customer.fullName}? The backend will verify the payment and may
              mark its ticket refund-pending.
            </p>
            <p className="admin-refund-dialog__warning">
              This creates a request for finance review. It does not submit an M-Pesa reversal
              or issue money or points.
            </p>
            <p><strong>Reason:</strong> {requestDialog.reason}</p>
            <div className="admin-refund-dialog__actions">
              <button
                type="button"
                className="admin-secondary-link"
                disabled={requesting}
                onClick={() => setRequestDialog(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-primary-link"
                disabled={requesting}
                onClick={confirmRequest}
              >
                {requesting ? "Submitting request..." : "Confirm refund request"}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function FinanceRefunds() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [pendingAction, setPendingAction] = useState(null);
  const [actionPending, setActionPending] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [resolution, setResolution] = useState("");
  const [resolutionNote, setResolutionNote] = useState("");
  const [evidenceReference, setEvidenceReference] = useState("");
  const [providerTransactionId, setProviderTransactionId] = useState("");
  const [actionFormError, setActionFormError] = useState("");
  const [detailsId, setDetailsId] = useState(null);
  const [reviewDetails, setReviewDetails] = useState(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const actionLock = useRef(false);
  const reviewController = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    refunds.list({ signal: controller.signal })
      .then((response) => {
        if (!controller.signal.aborted) setItems(normalizeRefundList(response));
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(error?.message || "Refund records could not be loaded.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => () => reviewController.current?.abort(), []);

  const statuses = useMemo(
    () => [...new Set([...REFUND_STATUSES, ...items.map((item) => item.status)])],
    [items],
  );
  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return items.filter((item) => {
      const searchable = [
        item.id,
        item.paymentId,
        item.ticketId,
        item.customerId,
        item.status,
        item.reason,
        item.reviewNote,
        item.failureReason,
        item.providerTransactionId,
      ].filter((value) => value != null).join(" ").toLocaleLowerCase();
      return (
        (!query || searchable.includes(query)) &&
        (!statusFilter || item.status === statusFilter)
      );
    });
  }, [items, search, statusFilter]);

  function openAction(type, refund) {
    if (actionLock.current || pendingAction) return;
    setActionError("");
    setActionFormError("");
    setRejectReason("");
    setResolution("");
    setResolutionNote("");
    setEvidenceReference("");
    setProviderTransactionId("");
    setPendingAction({ type, refund });
  }

  function validateAction() {
    if (!pendingAction) return false;
    if (pendingAction.type === "approve") return true;
    if (pendingAction.type === "reject") {
      if (!rejectReason.trim() || rejectReason.trim().length > 1000) {
        setActionFormError("Enter a rejection reason of 1 to 1,000 characters.");
        return false;
      }
      return true;
    }
    if (!MANUAL_RESOLUTIONS.includes(resolution)) {
      setActionFormError("Select a supported manual-resolution outcome.");
      return false;
    }
    if (!resolutionNote.trim() || resolutionNote.trim().length > 1000) {
      setActionFormError("Enter a review note of 1 to 1,000 characters.");
      return false;
    }
    if (!evidenceReference.trim() || evidenceReference.trim().length > 300) {
      setActionFormError("Enter an evidence reference of 1 to 300 characters.");
      return false;
    }
    if (
      resolution === "CONFIRMED_COMPLETED" &&
      (!providerTransactionId.trim() || providerTransactionId.trim().length > 120)
    ) {
      setActionFormError("Enter the provider transaction ID required to confirm completion.");
      return false;
    }
    if (providerTransactionId.trim().length > 120) {
      setActionFormError("Provider transaction ID must be 120 characters or fewer.");
      return false;
    }
    return true;
  }

  async function submitAction(event) {
    event.preventDefault();
    if (!pendingAction || actionLock.current || !validateAction()) return;

    actionLock.current = true;
    setActionPending(true);
    setActionError("");
    try {
      let response;
      if (pendingAction.type === "approve") {
        response = await refunds.approve(pendingAction.refund.id);
      } else if (pendingAction.type === "reject") {
        response = await refunds.reject(
          pendingAction.refund.id,
          rejectReason.trim(),
        );
      } else {
        response = await refunds.resolve(pendingAction.refund.id, {
          resolution,
          note: resolutionNote.trim(),
          evidenceReference: evidenceReference.trim(),
          providerTransactionId: providerTransactionId.trim() || null,
        });
      }

      const currentStatus = normalizeActionResult(response, pendingAction.refund.id);
      const id = pendingAction.refund.id;
      const actionType = pendingAction.type;
      if (actionType === "reject" && currentStatus !== "REJECTED") {
        throw new Error("The refund was not returned in the rejected state.");
      }
      if (actionType === "resolve") {
        const expectedStatus = {
          CONFIRMED_COMPLETED: "COMPLETED",
          CONFIRMED_FAILED: "FAILED",
          UNRESOLVED: "PROCESSING",
        }[resolution];
        if (currentStatus !== expectedStatus) {
          throw new Error("The refund did not return the status requested by the resolution.");
        }
      }
      setSuccessMessage(
        actionType === "reject"
          ? `Refund ${id} rejected.`
          : actionType === "resolve"
            ? `Manual resolution recorded for refund ${id}. Current status: ${currentStatus}.`
            : `Refund ${id} is now ${currentStatus}.`,
      );
      setActionError("");
      setPendingAction(null);
      setDetailsId(null);
      setReviewDetails(null);
      setReloadKey((key) => key + 1);
    } catch (error) {
      setPendingAction(null);
      setActionFormError("");
      setActionError(
        `The refund operation could not be confirmed: ${error?.message || "Unknown error"}. Refresh and review the current status before retrying; the provider or financial outcome may be unknown.`,
      );
      setReloadKey((key) => key + 1);
    } finally {
      actionLock.current = false;
      setActionPending(false);
    }
  }

  async function toggleDetails(refund) {
    if (detailsId === String(refund.id)) {
      setDetailsId(null);
      return;
    }
    reviewController.current?.abort();
    const controller = new AbortController();
    reviewController.current = controller;
    setDetailsId(String(refund.id));
    setReviewDetails(null);
    setReviewError("");
    setReviewLoading(true);
    try {
      const response = await refunds.review(refund.id, { signal: controller.signal });
      if (!controller.signal.aborted) {
        setReviewDetails(normalizeReview(response, refund.id));
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setReviewError(error?.message || "Refund review details could not be loaded.");
      }
    } finally {
      if (!controller.signal.aborted) setReviewLoading(false);
    }
  }

  if (loading) {
    return <LoadingSkeleton count={4} variant="detail" label="Loading refunds" />;
  }
  if (loadError) {
    return (
      <>
        <PageHeader title="Refunds" />
        <ErrorState
          title="Refunds unavailable"
          message={loadError}
          onRetry={() => setReloadKey((key) => key + 1)}
        />
      </>
    );
  }

  const manualOutcomeDescription = resolution === "CONFIRMED_COMPLETED"
    ? "Recording completion credits wallet balances and reverses loyalty points, and marks any linked ticket refunded. Use only after independent evidence confirms the provider transaction."
    : resolution === "CONFIRMED_FAILED"
      ? "Recording failure marks the refund failed and releases its linked ticket from refund-pending."
      : resolution === "UNRESOLVED"
        ? "Recording an unresolved result keeps the refund processing and records the evidence and review note."
        : "Choose the outcome only after checking independent finance evidence.";

  return (
    <>
      <PageHeader
        eyebrow="FINANCE"
        title="Refunds"
        description="Review backend refund records and verify outcomes. Customer names and payment or reservation reference strings are not returned by the admin refund list; IDs are shown instead."
      />
      {successMessage && <p className="admin-success" role="status">{successMessage}</p>}
      {actionError && <p className="admin-error" role="alert">{actionError}</p>}

      <p className="admin-refund-safety-note">
        Approval immediately submits an M-Pesa reversal where applicable; it is not a separate
        approval-only step. A processing refund requires independent finance verification.
      </p>

      <div className="admin-refund-toolbar">
        <label>
          <span>Search refunds</span>
          <span className="admin-refund-search-input">
            <Search size={16} aria-hidden="true" />
            <input
              aria-label="Search refunds"
              value={search}
              disabled={Boolean(pendingAction)}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Refund, customer or payment ID, reason"
            />
          </span>
        </label>
        <label>
          <span>Status</span>
          <select
            aria-label="Refund status"
            value={statusFilter}
            disabled={Boolean(pendingAction)}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="">All statuses</option>
            {statuses.map((status) => (
              <option key={status} value={status}>{formatStatus(status)}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="admin-secondary-link"
          disabled={Boolean(pendingAction)}
          onClick={() => {
            setSearch("");
            setStatusFilter("");
          }}
        >
          Clear filters
        </button>
      </div>

      <p className="admin-refund-count" role="status">
        Showing {visible.length} of {items.length} refunds returned by the backend.
      </p>

      <section className="admin-table-wrap" aria-label="Refund records">
        {visible.length === 0 ? (
          <p className="admin-empty" role="status">
            {items.length === 0 ? "No refunds have been returned." : "No refunds match these filters."}
          </p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Refund ID</th>
                <th scope="col">Customer ID</th>
                <th scope="col">Payment ID</th>
                <th scope="col">Amount</th>
                <th scope="col">Status</th>
                <th scope="col">Reason</th>
                <th scope="col">Requested</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((refund) => {
                const isOpen = detailsId === String(refund.id);
                const canApproveOrReject = ["REQUESTED", "FAILED"].includes(refund.status);
                return (
                  <Fragment key={`refund-${refund.id}`}>
                    <tr>
                      <td><strong>{refund.id}</strong></td>
                      <td>{refund.customerId ?? "Not returned"}</td>
                      <td>{refund.paymentId ?? "Not returned"}</td>
                      <td>
                        <strong>{formatAmount(refund.amount)}</strong>
                        <small className="admin-refund-currency">Currency not returned</small>
                      </td>
                      <td>
                        <span className={`refund-status refund-status--${refund.status.toLowerCase()}`}>
                          {formatStatus(refund.status)}
                        </span>
                      </td>
                      <td className="admin-refund-reason">{refund.reason || "Reason not returned"}</td>
                      <td>{formatDateTime(refund.requestedAt)}</td>
                      <td>
                        <div className="admin-refund-actions">
                          <button
                            type="button"
                            className="admin-secondary-link"
                            aria-label={`${isOpen ? "Hide" : "View"} details for refund ${refund.id}`}
                            aria-expanded={isOpen}
                            disabled={actionPending || Boolean(pendingAction)}
                            aria-controls={`refund-details-${refund.id}`}
                            onClick={() => void toggleDetails(refund)}
                          >
                            {isOpen ? "Hide details" : "View details"}
                          </button>
                          {canApproveOrReject && (
                            <>
                              <button
                                type="button"
                                className="admin-primary-link"
                                aria-label={`${refund.status === "FAILED" ? "Retry and submit reversal" : "Approve and submit reversal"} for refund ${refund.id}`}
                                disabled={actionPending || Boolean(pendingAction)}
                                onClick={() => openAction("approve", refund)}
                              >
                                {refund.status === "FAILED" ? "Retry reversal" : "Approve & submit"}
                              </button>
                              <button
                                type="button"
                                className="admin-secondary-link"
                                aria-label={`Reject refund ${refund.id}`}
                                disabled={actionPending || Boolean(pendingAction)}
                                onClick={() => openAction("reject", refund)}
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {refund.status === "PROCESSING" && (
                            <button
                              type="button"
                              className="admin-secondary-link"
                              aria-label={`Manual resolution for refund ${refund.id}`}
                              disabled={actionPending || Boolean(pendingAction)}
                              onClick={() => openAction("resolve", refund)}
                            >
                              Manual resolution
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr key={`refund-details-row-${refund.id}`}>
                        <td colSpan={8} className="admin-refund-details-cell">
                          <section
                            id={`refund-details-${refund.id}`}
                            className="admin-refund-details"
                            aria-label={`Details for refund ${refund.id}`}
                          >
                            {reviewLoading && <p role="status">Loading refund details…</p>}
                            {reviewError && <p className="admin-error" role="alert">{reviewError}</p>}
                            {reviewDetails && String(reviewDetails.id) === String(refund.id) && (
                              <>
                                <h2>Refund details</h2>
                                <dl>
                                  <div><dt>Refund status</dt><dd>{formatStatus(reviewDetails.status)}</dd></div>
                                  <div><dt>Ticket ID</dt><dd>{reviewDetails.ticketId ?? "Not returned"}</dd></div>
                                  <div><dt>Wallet amount to return</dt><dd>{formatAmount(reviewDetails.walletAmountToReturn)}</dd></div>
                                  <div><dt>Points to return</dt><dd>{reviewDetails.pointsToReturn ?? "Not returned"}</dd></div>
                                  <div><dt>Review note</dt><dd>{reviewDetails.reviewNote || "Not returned"}</dd></div>
                                  <div><dt>Failure or callback note</dt><dd>{reviewDetails.failureReason || "Not returned"}</dd></div>
                                  <div><dt>Provider transaction ID</dt><dd>{reviewDetails.providerTransactionId || "Not returned"}</dd></div>
                                  <div><dt>Provider conversation ID</dt><dd>{reviewDetails.providerConversationId || "Not returned"}</dd></div>
                                  <div><dt>Originator conversation ID</dt><dd>{reviewDetails.originatorConversationId || "Not returned"}</dd></div>
                                  <div><dt>Callback status</dt><dd>{reviewDetails.callbackStatus}</dd></div>
                                  <div><dt>Reviewed at</dt><dd>{formatDateTime(reviewDetails.reviewedAt)}</dd></div>
                                  <div><dt>Completed at</dt><dd>{formatDateTime(reviewDetails.completedAt)}</dd></div>
                                </dl>
                                <h3>Audit history</h3>
                                {reviewDetails.history.length === 0 ? (
                                  <p>No audit history was returned.</p>
                                ) : (
                                  <ul className="admin-refund-history">
                                    {reviewDetails.history.map((entry) => (
                                      <li key={entry.auditId}>
                                        <strong>{entry.action}</strong>
                                        <span>{entry.description}</span>
                                        <small>{formatDateTime(entry.createdAt)}</small>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </>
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

      {pendingAction && (
        <div className="admin-refund-dialog-backdrop">
          <form
            className="admin-refund-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="finance-refund-action-title"
            onSubmit={submitAction}
          >
            <p className="admin-refund-dialog__eyebrow">FINANCE ACTION · REFUND {pendingAction.refund.id}</p>
            <h2 id="finance-refund-action-title">
              {pendingAction.type === "approve"
                ? "Confirm reversal submission"
                : pendingAction.type === "reject"
                  ? "Confirm refund rejection"
                  : "Confirm manual refund resolution"}
            </h2>

            {pendingAction.type === "approve" && (
              <>
                <p>
                  This immediately submits an M-Pesa reversal request for payment {pendingAction.refund.paymentId}.
                  The backend may complete a wallet/points-only refund directly when the M-Pesa refund amount is zero.
                </p>
                <p className="admin-refund-dialog__warning">
                  This is a consequential financial action, not approval followed by a separate execution step.
                  Verify the refund and payment evidence before continuing. A network error may leave the provider outcome unknown.
                </p>
              </>
            )}

            {pendingAction.type === "reject" && (
              <>
                <p>
                  Rejection records a finance decision and releases any linked ticket from refund-pending.
                  It does not send an M-Pesa request.
                </p>
                <label>
                  <span>Rejection reason</span>
                  <textarea
                    aria-label="Rejection reason"
                    value={rejectReason}
                    onChange={(event) => setRejectReason(event.target.value)}
                    maxLength={1000}
                    rows={3}
                  />
                </label>
              </>
            )}

            {pendingAction.type === "resolve" && (
              <>
                <p className="admin-refund-dialog__warning">{manualOutcomeDescription}</p>
                <label>
                  <span>Resolution outcome</span>
                  <select
                    aria-label="Manual resolution outcome"
                    value={resolution}
                    onChange={(event) => setResolution(event.target.value)}
                  >
                    <option value="">Choose an outcome</option>
                    {MANUAL_RESOLUTIONS.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
                <label>
                  <span>Review note</span>
                  <textarea
                    aria-label="Resolution note"
                    value={resolutionNote}
                    onChange={(event) => setResolutionNote(event.target.value)}
                    maxLength={1000}
                    rows={3}
                  />
                </label>
                <label>
                  <span>Independent evidence reference</span>
                  <input
                    aria-label="Evidence reference"
                    value={evidenceReference}
                    onChange={(event) => setEvidenceReference(event.target.value)}
                    maxLength={300}
                  />
                </label>
                {resolution === "CONFIRMED_COMPLETED" && (
                  <label>
                    <span>Provider transaction ID</span>
                    <input
                      aria-label="Provider transaction ID"
                      value={providerTransactionId}
                      onChange={(event) => setProviderTransactionId(event.target.value)}
                      maxLength={120}
                    />
                  </label>
                )}
              </>
            )}

            {actionFormError && <p className="admin-error" role="alert">{actionFormError}</p>}
            <div className="admin-refund-dialog__actions">
              <button
                type="button"
                className="admin-secondary-link"
                disabled={actionPending}
                onClick={() => setPendingAction(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={pendingAction.type === "reject" ? "admin-danger-link" : "admin-primary-link"}
                disabled={actionPending}
              >
                {actionPending
                  ? "Submitting..."
                  : pendingAction.type === "approve"
                    ? "Confirm and submit reversal"
                    : pendingAction.type === "reject"
                      ? "Confirm rejection"
                      : "Confirm manual resolution"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

export default function AdminRefundsPage() {
  const { user } = useAuth();
  const roles = Array.isArray(user?.roles) ? user.roles : [];
  const hasFinanceAccess = roles.some((role) => ["SUPER_ADMIN", "FINANCE_OFFICER"].includes(role));
  const hasSupportAccess = roles.includes("CUSTOMER_SUPPORT");

  if (hasFinanceAccess) return <FinanceRefunds />;
  if (hasSupportAccess) return <CustomerSupportRefunds />;

  return (
    <>
      <PageHeader title="Refunds" />
      <ErrorState title="Access restricted" message="Your staff role cannot access refund operations." />
    </>
  );
}
