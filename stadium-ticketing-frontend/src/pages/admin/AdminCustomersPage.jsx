import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { customers } from "../../services/adminOperations.js";
import "./AdminCustomersPage.css";

const ACCOUNT_STATUSES = ["ACTIVE", "INACTIVE", "SUSPENDED"];
const STATUS_LABELS = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  SUSPENDED: "Suspended",
};

function normalizeCustomer(customer) {
  const validId =
    (typeof customer?.id === "string" && customer.id.trim() !== "") ||
    (typeof customer?.id === "number" && Number.isFinite(customer.id) && customer.id > 0);
  if (
    !customer ||
    typeof customer !== "object" ||
    !validId ||
    typeof customer.fullName !== "string" ||
    typeof customer.email !== "string" ||
    typeof customer.accountStatus !== "string" ||
    !customer.accountStatus.trim()
  ) {
    throw new Error("The customer endpoint returned an unexpected customer record.");
  }

  return {
    id: customer.id,
    fullName: customer.fullName,
    email: customer.email,
    phoneNumber: typeof customer.phoneNumber === "string" ? customer.phoneNumber : "",
    accountStatus: customer.accountStatus.trim().toUpperCase(),
  };
}

function normalizeCustomers(response) {
  if (!Array.isArray(response)) {
    throw new Error("The customer endpoint returned an unexpected response.");
  }
  return response.map(normalizeCustomer);
}

function formatStatus(status) {
  return STATUS_LABELS[status] || status;
}

function statusClass(status) {
  return ACCOUNT_STATUSES.includes(status) ? status.toLowerCase() : "other";
}

export default function AdminCustomersPage() {
  const { user } = useAuth();
  const canManageStatus = Array.isArray(user?.roles) && user.roles.includes("SUPER_ADMIN");
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [mutationError, setMutationError] = useState("");
  const [pendingCustomer, setPendingCustomer] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");

    customers.search(appliedQuery, { signal: controller.signal })
      .then((response) => {
        const records = normalizeCustomers(response);
        if (!controller.signal.aborted) setItems(records);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setLoadError(requestError?.message || "Customer records could not be loaded.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [appliedQuery, searchAttempt]);

  const statuses = useMemo(
    () => [...new Set([...ACCOUNT_STATUSES, ...items.map((item) => item.accountStatus)])],
    [items],
  );
  const visible = useMemo(
    () => items.filter((item) => !statusFilter || item.accountStatus === statusFilter),
    [items, statusFilter],
  );

  function submitSearch(event) {
    event.preventDefault();
    setAppliedQuery(query.trim());
    setSearchAttempt((attempt) => attempt + 1);
    setSuccessMessage("");
    setMutationError("");
  }

  function clearFilters() {
    setQuery("");
    setAppliedQuery("");
    setStatusFilter("");
    setSearchAttempt((attempt) => attempt + 1);
    setSuccessMessage("");
    setMutationError("");
  }

  function startStatusChange(customer) {
    if (!canManageStatus || saving) return;
    setMutationError("");
    setPendingCustomer(customer);
  }

  async function confirmStatusChange() {
    if (!canManageStatus || !pendingCustomer || saving) return;

    const targetStatus =
      pendingCustomer.accountStatus === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    setSaving(true);
    setMutationError("");
    setSuccessMessage("");

    try {
      const updated = normalizeCustomer(
        await customers.updateStatus(pendingCustomer.id, targetStatus),
      );
      if (
        String(updated.id) !== String(pendingCustomer.id) ||
        updated.accountStatus !== targetStatus
      ) {
        throw new Error("The customer status endpoint returned an unexpected response.");
      }

      setItems((current) =>
        current.map((item) =>
          String(item.id) === String(updated.id) ? updated : item,
        ),
      );
      setPendingCustomer(null);
      setSuccessMessage(`Customer status changed to ${formatStatus(targetStatus)}.`);
    } catch (requestError) {
      setMutationError(
        requestError?.message || "Customer status could not be changed.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <LoadingSkeleton count={4} variant="detail" label="Loading customers" />;
  }

  if (loadError) {
    return (
      <>
        <PageHeader title="Customers" />
        <ErrorState
          title="Customers unavailable"
          message={loadError}
          onRetry={() => setSearchAttempt((attempt) => attempt + 1)}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="CUSTOMER OPERATIONS"
        title="Customers"
        description={
          canManageStatus
            ? "Search customer accounts and manage account status."
            : "Search and view customer accounts."
        }
      />

      {successMessage && (
        <p className="admin-success" role="status">{successMessage}</p>
      )}
      {mutationError && (
        <p className="admin-error" role="alert">{mutationError}</p>
      )}

      <form className="admin-customer-toolbar" onSubmit={submitSearch}>
        <label className="admin-customer-search">
          <span>Search customers</span>
          <span className="admin-customer-search__input">
            <Search size={16} aria-hidden="true" />
            <input
              aria-label="Search customers"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name, email or phone"
            />
          </span>
        </label>
        <label className="admin-customer-status-filter">
          <span>Account status</span>
          <select
            aria-label="Account status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="">All statuses</option>
            {statuses.map((status) => (
              <option key={status} value={status}>{formatStatus(status)}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="admin-primary-link">Search</button>
        <button
          type="button"
          className="admin-secondary-link"
          onClick={clearFilters}
        >
          Clear filters
        </button>
      </form>

      <p className="admin-customer-count" role="status">
        Showing {visible.length} of {items.length} customer records returned by the backend.
      </p>

      <section className="admin-table-wrap" aria-label="Customer accounts">
        {visible.length === 0 ? (
          <p className="admin-empty" role="status">
            {items.length === 0
              ? "No customers match this search."
              : "No customers match the selected account status."}
          </p>
        ) : (
          <table className="admin-table" aria-label="Customer accounts">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Phone</th>
                <th scope="col">Account status</th>
                {canManageStatus && <th scope="col">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.fullName}</strong></td>
                  <td>{item.email}</td>
                  <td>{item.phoneNumber || "Phone number not returned"}</td>
                  <td>
                    <span className={`customer-account-status customer-account-status--${statusClass(item.accountStatus)}`}>
                      {formatStatus(item.accountStatus)}
                    </span>
                  </td>
                  {canManageStatus && (
                    <td>
                      <button
                        type="button"
                        className={item.accountStatus === "ACTIVE" ? "admin-danger-link" : "admin-secondary-link"}
                        aria-label={`${item.accountStatus === "ACTIVE" ? "Suspend" : "Activate"} ${item.fullName}`}
                        disabled={saving}
                        onClick={() => startStatusChange(item)}
                      >
                        {item.accountStatus === "ACTIVE" ? "Suspend" : "Activate"}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {pendingCustomer && (
        <div className="admin-customer-dialog-backdrop">
          <section
            className="admin-customer-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-status-title"
            aria-describedby="customer-status-description"
          >
            <p className="admin-customer-dialog__eyebrow">CUSTOMER ACCOUNT</p>
            <h2 id="customer-status-title">Confirm account status change</h2>
            <p id="customer-status-description">
              Change {pendingCustomer.fullName} ({pendingCustomer.email}) from{" "}
              {formatStatus(pendingCustomer.accountStatus)} to{" "}
              {formatStatus(pendingCustomer.accountStatus === "ACTIVE" ? "SUSPENDED" : "ACTIVE")}?
            </p>
            <p className="admin-customer-dialog__warning">
              This status change increments the account token version and invalidates existing
              access and refresh tokens. The customer may need to authenticate again if the
              account is active.
            </p>
            <div className="admin-customer-dialog__actions">
              <button
                type="button"
                className="admin-secondary-link"
                disabled={saving}
                autoFocus
                onClick={() => setPendingCustomer(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-danger-link"
                disabled={saving}
                onClick={confirmStatusChange}
              >
                {saving
                  ? "Saving status..."
                  : `Confirm ${pendingCustomer.accountStatus === "ACTIVE" ? "SUSPENDED" : "ACTIVE"}`}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
