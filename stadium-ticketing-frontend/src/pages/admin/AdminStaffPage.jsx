import { useEffect, useState } from "react";
import { Search, UserPlus } from "lucide-react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import {
  createStaff,
  getStaff,
  getStaffRoles,
  resetStaffPassword,
  updateStaffRole,
  updateStaffStatus,
} from "../../services/admin.js";

export default function AdminStaffPage() {
  const [staff, setStaff] = useState([]);
  const [roles, setRoles] = useState([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  usePageTitle("Staff management");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      getStaff({ signal: controller.signal }),
      getStaffRoles({ signal: controller.signal }),
    ])
      .then(([accounts, roleList]) => {
        if (!Array.isArray(accounts) || !Array.isArray(roleList)) throw new Error("The staff service returned an unexpected response.");
        if (!controller.signal.aborted) {
          setStaff(accounts.map((account) => ({
            ...account,
            id: account.id ?? account.userId,
            fullName: account.fullName || [
              account.firstName,
              account.lastName,
            ].filter(Boolean).join(" "),
          })));
          setRoles(roleList);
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

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    const data = new FormData(event.currentTarget);
    const payload = {
      firstName: String(data.get("firstName")).trim(),
      lastName: String(data.get("lastName")).trim(),
      email: String(data.get("email")).trim(),
      phoneNumber: String(data.get("phoneNumber")).trim() || null,
      password: String(data.get("password")),
      staffRole: String(data.get("roleId")),
    };
    if (!payload.firstName || !payload.lastName || !payload.email || payload.password.length < 12 || !payload.staffRole) {
      setMessage("Complete the required fields and use a password of at least 12 characters.");
      return;
    }

    async function changeStatus(account) {
      const status = account.accountStatus === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
      if (!window.confirm(`Set ${account.email} to ${status}?`)) return;
      try {
        const updated = await updateStaffStatus(account.id, status);
        setStaff((current) => current.map((item) => item.id === account.id ? updated : item));
        setMessage(`Staff status changed to ${status}.`);
      } catch (requestError) {
        setMessage(requestError.message || "Staff status could not be changed.");
      }
    }

    async function changePassword(account) {
      const newPassword = window.prompt("Enter a new password (12 to 72 characters):");
      if (!newPassword) return;
      if (!window.confirm(`Reset password for ${account.email}?`)) return;
      try {
        await resetStaffPassword(account.id, newPassword);
        setMessage("Staff password reset successfully.");
      } catch (requestError) {
        setMessage(requestError.message || "Staff password could not be reset.");
      }
    }

    async function changeRole(account) {
      const staffRole = window.prompt(
        "Enter role:",
        account.staffRole || "",
      );
      if (!staffRole || !roles.some((role) => role.roleId === staffRole)) return;
      if (!window.confirm(`Change ${account.email} role to ${staffRole}?`)) return;
      try {
        const updated = await updateStaffRole(account.id, staffRole);
        setStaff((current) => current.map((item) => item.id === account.id ? updated : item));
        setMessage("Staff role updated successfully.");
      } catch (requestError) {
        setMessage(requestError.message || "Staff role could not be changed.");
      }
    }
    setSubmitting(true);
    try {
      const created = await createStaff(payload);
      setStaff((current) => [
        {
          ...created,
          id: created.id ?? created.userId,
          fullName: created.fullName || payload.fullName,
        },
        ...current.filter((item) => item.id !== (created.id ?? created.userId)),
      ]);
      setMessage("Staff account created successfully.");
      setShowForm(false);
      event.currentTarget.reset();
    } catch (requestError) {
      setMessage(requestError.message || "The staff account could not be created.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading staff accounts" />;
  if (error) return (
    <>
      <PageHeader eyebrow="USER ADMINISTRATION" title="Staff" description="Provision and manage authorized staff accounts." />
      <ErrorState title="We couldn't load staff" message={error.message} onRetry={() => setAttempt((value) => value + 1)} />
    </>
  );

  const visible = staff.filter((account) =>
    [account.fullName, account.email, account.accountStatus, account.staffRole, ...(account.roles || [])]
      .filter(Boolean).join(" ").toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <>
      <PageHeader eyebrow="USER ADMINISTRATION" title="Staff" description="Create and inspect staff accounts using verified backend operations." action={<button className="admin-primary-link" type="button" onClick={() => setShowForm((value) => !value)}><UserPlus size={16} /> {showForm ? "Close form" : "Create staff"}</button>} />
      {message && <p className={message.includes("successfully") ? "admin-success" : "admin-error"} role="status">{message}</p>}
      {showForm && (
        <form className="admin-form" onSubmit={submit}>
          <div className="admin-form-grid">
            <label><span>First name</span><input name="firstName" required /></label>
            <label><span>Last name</span><input name="lastName" required /></label>
            <label><span>Email</span><input name="email" type="email" required /></label>
            <label><span>Phone number</span><input name="phoneNumber" /></label>
            <label><span>Temporary password</span><input name="password" type="password" minLength={12} maxLength={72} required /></label>
            <label><span>Role</span><select name="roleId" required><option value="">Select role</option>{roles.map((role) => <option key={role.roleId} value={role.roleId}>{role.roleName}</option>)}</select></label>
          </div>
          <button className="admin-primary-link" type="submit" disabled={submitting}>{submitting ? "Creating..." : "Create staff account"}</button>
        </form>
      )}
      <div className="admin-toolbar">
        <label><Search size={16} /><span className="visually-hidden">Search staff</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email or role" /></label>
        <span>{visible.length} accounts</span>
      </div>
      <section className="admin-table-wrap">
        {visible.length === 0 ? <p className="admin-empty">No staff accounts match this view.</p> : (
          <table className="admin-table">
            <thead><tr><th>Account</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{visible.map((account) => (
              <tr key={account.id}>
                <td><strong>{account.fullName || "Unnamed account"}</strong><span>{account.phoneNumber || "Phone not supplied"}</span></td>
                <td>{account.email}</td>
                <td>{account.staffRole || account.roles?.join(", ") || "No role"}</td>
                <td><span className="admin-status">{account.accountStatus || "Not supplied"}</span></td>
                <td>
                  <button type="button" className="admin-secondary-link" onClick={() => changeStatus(account)}>Status</button>
                  <button type="button" className="admin-secondary-link" onClick={() => changePassword(account)}>Password</button>
                  <button type="button" className="admin-secondary-link" onClick={() => changeRole(account)}>Role</button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>
    </>
  );
}
