import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { customers } from "../../services/adminOperations.js";

export default function AdminCustomersPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);

  async function load() {
    setLoading(true);
    try { const response = await customers.search(query); setItems(Array.isArray(response) ? response : []); }
    catch (requestError) { setError(requestError); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, [attempt]);
  const visible = useMemo(() => items, [items]);

  async function changeStatus(item) {
    const status = item.accountStatus === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    if (!window.confirm(`Set ${item.email} to ${status}?`)) return;
    try {
      const updated = await customers.updateStatus(item.id, status);
      setItems((current) => current.map((entry) => entry.id === updated.id ? updated : entry));
      setMessage(`Customer status changed to ${status}.`);
    } catch (requestError) {
      setMessage(requestError.message || "Customer status could not be changed.");
    }
  }

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading customers" />;
  if (error) return <><PageHeader title="Customers" /><ErrorState title="Customers unavailable" message={error.message} onRetry={() => setAttempt((v) => v + 1)} /></>;

  return <>
    <PageHeader eyebrow="CUSTOMER OPERATIONS" title="Customers" description="Search customer accounts and manage account status." />
    {message && <p className="admin-success" role="status">{message}</p>}
    <form className="admin-toolbar" onSubmit={(event) => { event.preventDefault(); void load(); }}>
      <label><Search size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, email or phone" /></label>
      <button type="submit" className="admin-primary-link">Search</button>
    </form>
    <section className="admin-table-wrap">{visible.length === 0 ? <p className="admin-empty">No customers match this search.</p> : (
      <table className="admin-table"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Status</th><th /></tr></thead>
        <tbody>{visible.map((item) => <tr key={item.id}><td><strong>{item.fullName}</strong></td><td>{item.email}</td><td>{item.phoneNumber}</td><td><span className="admin-status">{item.accountStatus}</span></td><td><button type="button" className="admin-secondary-link" onClick={() => changeStatus(item)}>{item.accountStatus === "ACTIVE" ? "Suspend" : "Activate"}</button></td></tr>)}</tbody>
      </table>
    )}</section>
  </>;
}
