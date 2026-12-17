import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { audit } from "../../services/adminOperations.js";

export default function AdminAuditLogsPage() {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    audit.list({ signal: controller.signal })
      .then((response) => setItems(Array.isArray(response) ? response : []))
      .catch(setError)
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  const visible = useMemo(() => items.filter((item) =>
    [item.action, item.entityType, item.description, item.userName]
      .filter(Boolean).join(" ").toLowerCase().includes(search.trim().toLowerCase()),
  ), [items, search]);

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading audit logs" />;
  if (error) return <><PageHeader title="Audit logs" /><ErrorState title="Audit logs unavailable" message={error.message} /></>;

  return <>
    <PageHeader eyebrow="SECURITY" title="Audit logs" description="Backend audit records." />
    <div className="admin-toolbar"><label><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search audit records" /></label><span>{visible.length} records</span></div>
    <section className="admin-table-wrap">{visible.length === 0 ? <p className="admin-empty">No audit records match this view.</p> : (
      <table className="admin-table"><thead><tr><th>Time</th><th>User</th><th>Action</th><th>Entity</th><th>Description</th></tr></thead>
        <tbody>{visible.map((item) => <tr key={item.auditId}><td>{item.createdAt ? new Date(item.createdAt).toLocaleString() : "Not supplied"}</td><td>{item.userName || "System"}</td><td><strong>{item.action}</strong></td><td>{item.entityType} {item.entityId ?? ""}</td><td>{item.description}</td></tr>)}</tbody>
      </table>
    )}</section>
  </>;
}
