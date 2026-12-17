import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { payments } from "../../services/adminOperations.js";

export default function AdminPaymentsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);

  async function load() {
    setLoading(true);
    try {
      const [all, unresolved] = await Promise.all([
        payments.list(),
        payments.unresolved(),
      ]);
      setItems(Array.isArray(all) ? all.map((item) => ({
        ...item,
        unresolved: Array.isArray(unresolved) && unresolved.some((u) => u.paymentId === (item.paymentId ?? item.id)),
      })) : []);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [attempt]);

  async function reconcile(item) {
    if (!window.confirm(`Reconcile payment ${item.reference || item.paymentId}? This queries the provider.`)) return;
    setMessage("");
    try {
      await payments.reconcile(item.paymentId ?? item.id);
      setMessage("Payment reconciliation requested.");
      await load();
    } catch (requestError) {
      setMessage(requestError.message || "Payment reconciliation could not be requested.");
    }
  }

  const visible = useMemo(() => items.filter((item) =>
    [item.reference, item.status, item.method, item.customerName, item.matchTitle]
      .filter(Boolean).join(" ").toLowerCase().includes(search.trim().toLowerCase()),
  ), [items, search]);

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading payments" />;
  if (error) return <><PageHeader title="Payments" /><ErrorState title="Payments unavailable" message={error.message} onRetry={() => setAttempt((v) => v + 1)} /></>;

  return <>
    <PageHeader eyebrow="FINANCE" title="Payments" description="Payment records and unresolved Daraja reconciliation." />
    {message && <p className="admin-success" role="status">{message}</p>}
    <div className="admin-toolbar"><label><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search payments" /></label><span>{visible.length} records</span></div>
    <section className="admin-table-wrap">{visible.length === 0 ? <p className="admin-empty">No payments match this view.</p> : (
      <table className="admin-table"><thead><tr><th>Reference</th><th>Customer</th><th>Match</th><th>Method</th><th>Status</th><th>Amount</th><th /></tr></thead>
        <tbody>{visible.map((item) => <tr key={item.paymentId ?? item.id}><td><strong>{item.reference}</strong></td><td>{item.customerName}</td><td>{item.matchTitle}</td><td>{item.method}</td><td><span className="admin-status">{item.status}</span></td><td>{item.amount ?? item.mpesaAmount}</td><td>{item.status === "PENDING" && item.unresolved !== false && <button type="button" className="admin-secondary-link" onClick={() => reconcile(item)}>Reconcile</button>}</td></tr>)}</tbody>
      </table>
    )}</section>
  </>;
}
