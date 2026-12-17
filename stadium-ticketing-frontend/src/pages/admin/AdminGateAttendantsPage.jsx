import { useEffect, useState } from "react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { gateAttendants } from "../../services/adminOperations.js";

export default function AdminGateAttendantsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    gateAttendants.list({ signal: controller.signal })
      .then((response) => setItems(Array.isArray(response) ? response : []))
      .catch(setError)
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [attempt]);

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    const data = new FormData(event.currentTarget);
    const body = {
      fullName: data.get("fullName").trim(),
      email: data.get("email").trim(),
      phoneNumber: data.get("phoneNumber").trim(),
      password: data.get("password"),
    };
    if (!body.fullName || !body.email || !body.phoneNumber || body.password.length < 12) {
      setMessage("Complete all fields; the password must contain at least 12 characters.");
      return;
    }
    try {
      const created = await gateAttendants.create(body);
      setItems((current) => [created, ...current]);
      setMessage("Gate attendant created.");
      event.currentTarget.reset();
    } catch (requestError) {
      setMessage(requestError.message || "Gate attendant could not be created.");
    }
  }

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading gate attendants" />;
  if (error) return <><PageHeader title="Gate attendants" /><ErrorState title="Gate attendants unavailable" message={error.message} onRetry={() => setAttempt((v) => v + 1)} /></>;

  return <>
    <PageHeader eyebrow="USER ADMINISTRATION" title="Gate attendants" description="Create and inspect accounts authorized for QR gate scans." />
    {message && <p className="admin-success" role="status">{message}</p>}
    <form className="admin-form" onSubmit={submit}>
      <div className="admin-form-grid">
        <label><span>Full name</span><input name="fullName" required maxLength={150} /></label>
        <label><span>Email</span><input name="email" type="email" required maxLength={180} /></label>
        <label><span>Phone number</span><input name="phoneNumber" required pattern="\+?[0-9]{9,20}" /></label>
        <label><span>Temporary password</span><input name="password" type="password" minLength={12} maxLength={72} required /></label>
      </div>
      <button className="admin-primary-link" type="submit">Create gate attendant</button>
    </form>
    <section className="admin-table-wrap">{items.length === 0 ? <p className="admin-empty">No gate attendants are configured.</p> : (
      <table className="admin-table"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Status</th></tr></thead>
        <tbody>{items.map((item) => <tr key={item.id}><td><strong>{item.fullName}</strong></td><td>{item.email}</td><td>{item.phoneNumber}</td><td><span className="admin-status">{item.accountStatus}</span></td></tr>)}</tbody>
      </table>
    )}</section>
  </>;
}
