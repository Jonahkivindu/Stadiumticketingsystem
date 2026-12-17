import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { refunds } from "../../services/adminOperations.js";

export default function AdminRefundsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);

  async function load() {
    setLoading(true);
    try {
      const response = await refunds.list();
      setItems(Array.isArray(response) ? response : []);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [attempt]);

  async function approve(item) {
    if (!window.confirm(`Approve and submit refund ${item.id}? Financial approval is irreversible.`)) return;
    try {
      await refunds.approve(item.id);
      setMessage("Refund approval submitted.");
      await load();
    } catch (requestError) {
      setMessage(requestError.message || "Refund could not be approved.");
    }
  }

  async function reject(item) {
    const reason = window.prompt("Enter a rejection reason:");
    if (!reason?.trim()) return;
    try {
      await refunds.reject(item.id, reason.trim());
      setMessage("Refund rejected.");
      await load();
    } catch (requestError) {
      setMessage(requestError.message || "Refund could not be rejected.");
    }
  }

  async function resolve(item) {
    const resolution = window.prompt("Resolution: CONFIRMED_COMPLETED, CONFIRMED_FAILED or UNRESOLVED");
    if (!["CONFIRMED_COMPLETED", "CONFIRMED_FAILED", "UNRESOLVED"].includes(resolution)) return;
    const note = window.prompt("Independent evidence note:");
    if (!note?.trim()) return;
    const evidenceReference = window.prompt("Evidence reference:");
    if (!evidenceReference?.trim()) return;
    let providerTransactionId = null;
    if (resolution === "CONFIRMED_COMPLETED") {
      providerTransactionId = window.prompt("Provider transaction ID:");
      if (!providerTransactionId?.trim()) return;
    }
    try {
      await refunds.resolve(item.id, { resolution, note: note.trim(), evidenceReference: evidenceReference.trim(), providerTransactionId });
      setMessage("Manual refund resolution recorded.");
      await load();
    } catch (requestError) {
      setMessage(requestError.message || "Refund resolution could not be recorded.");
    }
  }

  const visible = useMemo(() => items.filter((item) =>
    [item.id, item.status, item.reason, item.providerTransactionId]
      .filter((value) => value != null).join(" ").toLowerCase().includes(search.trim().toLowerCase()),
  ), [items, search]);

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading refunds" />;
  if (error) return <><PageHeader title="Refunds" /><ErrorState title="Refunds unavailable" message={error.message} onRetry={() => setAttempt((v) => v + 1)} /></>;

  return <>
    <PageHeader eyebrow="FINANCE" title="Refunds" description="Review, approve, reject and independently resolve refund outcomes." />
    {message && <p className="admin-success" role="status">{message}</p>}
    <div className="admin-toolbar"><label><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search refunds" /></label><span>{visible.length} records</span></div>
    <section className="admin-table-wrap">{visible.length === 0 ? <p className="admin-empty">No refunds match this view.</p> : (
      <table className="admin-table"><thead><tr><th>ID</th><th>Status</th><th>Amount</th><th>Wallet</th><th>Points</th><th>Reason</th><th /></tr></thead>
        <tbody>{visible.map((item) => <tr key={item.id}><td><strong>{item.id}</strong></td><td><span className="admin-status">{item.status}</span></td><td>{item.amount}</td><td>{item.walletAmountToReturn}</td><td>{item.pointsToReturn}</td><td>{item.reason}</td><td>
          {item.status === "REQUESTED" && <><button type="button" className="admin-primary-link" onClick={() => approve(item)}>Approve</button><button type="button" className="admin-secondary-link" onClick={() => reject(item)}>Reject</button></>}
          {item.status === "PROCESSING" && <button type="button" className="admin-secondary-link" onClick={() => resolve(item)}>Manual resolution</button>}
        </td></tr>)}</tbody>
      </table>
    )}</section>
  </>;
}
