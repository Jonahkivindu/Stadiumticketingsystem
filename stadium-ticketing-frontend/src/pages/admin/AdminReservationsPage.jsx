import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { reservations } from "../../services/adminOperations.js";

export default function AdminReservationsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    reservations.list({ signal: controller.signal })
      .then((response) => setItems(Array.isArray(response) ? response : []))
      .catch(setError)
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [attempt]);

  const visible = useMemo(() => items.filter((item) =>
    [item.reference, item.status, item.customerName, item.matchTitle, item.seatCode]
      .filter(Boolean).join(" ").toLowerCase().includes(search.trim().toLowerCase()),
  ), [items, search]);

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading reservations" />;
  if (error) return <><PageHeader title="Reservations" /><ErrorState title="Reservations unavailable" message={error.message} onRetry={() => setAttempt((v) => v + 1)} /></>;

  return <>
    <PageHeader eyebrow="TICKET OPERATIONS" title="Reservations" description="Customer seat holds and confirmed reservations." />
    <div className="admin-toolbar"><label><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search reservations" /></label><span>{visible.length} records</span></div>
    <section className="admin-table-wrap">{visible.length === 0 ? <p className="admin-empty">No reservations match this view.</p> : (
      <table className="admin-table"><thead><tr><th>Reference</th><th>Customer</th><th>Match</th><th>Seat</th><th>Status</th><th>Final price</th></tr></thead>
        <tbody>{visible.map((item) => <tr key={item.reservationId}><td><strong>{item.reference}</strong></td><td>{item.customerName}</td><td>{item.matchTitle}</td><td>{item.seatCode}</td><td><span className="admin-status">{item.status}</span></td><td>{item.finalPrice == null ? "Not supplied" : item.finalPrice}</td></tr>)}</tbody>
      </table>
    )}</section>
  </>;
}
