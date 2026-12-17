import { useEffect, useState } from "react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { discounts } from "../../services/adminOperations.js";
import { getMatches, getTicketClasses } from "../../services/admin.js";

export default function AdminDiscountsPage() {
  const [items, setItems] = useState([]);
  const [matches, setMatches] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState(null);
  const [attempt, setAttempt] = useState(0);
  usePageTitle("Discounts");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    Promise.all([
      discounts.list({ signal: controller.signal }),
      getMatches({ signal: controller.signal }),
      getTicketClasses({ signal: controller.signal }),
    ]).then(([discountList, matchList, classList]) => {
      if (!Array.isArray(discountList) || !Array.isArray(matchList) || !Array.isArray(classList)) {
        throw new Error("The discount setup data returned an unexpected response.");
      }
      setItems(discountList);
      setMatches(matchList);
      setClasses(classList);
    }).catch(setError).finally(() => setLoading(false));
    return () => controller.abort();
  }, [attempt]);

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    const data = new FormData(event.currentTarget);
    const body = {
      name: data.get("name").trim(),
      description: data.get("description").trim() || null,
      type: data.get("type"),
      value: Number(data.get("value")),
      maximumDiscountAmount: data.get("maximumDiscountAmount") ? Number(data.get("maximumDiscountAmount")) : null,
      maximumTickets: data.get("maximumTickets") ? Number(data.get("maximumTickets")) : null,
      startsAt: new Date(data.get("startsAt")).toISOString(),
      endsAt: new Date(data.get("endsAt")).toISOString(),
      active: data.get("active") === "on",
      allowStacking: data.get("allowStacking") === "on",
      matchIds: data.getAll("matchIds").map(Number).filter(Number.isFinite),
      ticketClassIds: data.getAll("ticketClassIds").map(Number).filter(Number.isFinite),
    };
    if (!body.name || Date.parse(body.endsAt) <= Date.parse(body.startsAt)) {
      setMessage("Provide a name and an end time after the start time.");
      return;
    }
    try {
      const saved = editing
        ? await discounts.update(editing.id, body)
        : await discounts.create(body);
      setItems((current) => editing
        ? current.map((item) => item.id === saved.id ? saved : item)
        : [saved, ...current]);
      setEditing(null);
      setMessage(editing ? "Discount updated." : "Discount created.");
      event.currentTarget.reset();
    } catch (requestError) {
      setMessage(requestError.message || "The discount could not be saved.");
    }
  }

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading discounts" />;
  if (error) return <><PageHeader title="Discounts" /><ErrorState title="Discounts unavailable" message={error.message} onRetry={() => setAttempt((v) => v + 1)} /></>;

  return (
    <>
      <PageHeader eyebrow="TICKET OPERATIONS" title="Discounts" description="Create and update backend discount rules." />
      {message && <p className={message.toLowerCase().includes("could") || message.startsWith("Provide") ? "admin-error" : "admin-success"} role="status">{message}</p>}
      <form className="admin-form admin-form--wide" onSubmit={submit}>
        <div className="admin-form-grid">
          <label><span>Name</span><input name="name" defaultValue={editing?.name || ""} required maxLength={150} /></label>
          <label><span>Description</span><input name="description" defaultValue={editing?.description || ""} /></label>
          <label><span>Type</span><select name="type" defaultValue={editing?.type || "PERCENTAGE"}><option value="PERCENTAGE">PERCENTAGE</option><option value="FIXED_AMOUNT">FIXED_AMOUNT</option></select></label>
          <label><span>Value</span><input name="value" type="number" min="0.01" step="0.01" defaultValue={editing?.value || ""} required /></label>
          <label><span>Maximum discount amount</span><input name="maximumDiscountAmount" type="number" min="0.01" step="0.01" defaultValue={editing?.maximumDiscountAmount || ""} /></label>
          <label><span>Maximum tickets</span><input name="maximumTickets" type="number" min="1" defaultValue={editing?.maximumTickets || ""} /></label>
          <label><span>Starts</span><input name="startsAt" type="datetime-local" defaultValue={editing?.startsAt?.slice(0,16) || ""} required /></label>
          <label><span>Ends</span><input name="endsAt" type="datetime-local" defaultValue={editing?.endsAt?.slice(0,16) || ""} required /></label>
        </div>
        <div className="admin-form-grid">
          <label><span>Matches</span><select name="matchIds" multiple size={4}>{matches.map((match) => <option key={match.id ?? match.matchId} value={match.id ?? match.matchId}>{match.title ?? match.matchTitle}</option>)}</select></label>
          <label><span>Ticket classes</span><select name="ticketClassIds" multiple size={4}>{classes.map((item) => <option key={item.ticketClassId ?? item.classId ?? item.id} value={item.ticketClassId ?? item.classId ?? item.id}>{item.name ?? item.className}</option>)}</select></label>
        </div>
        <label className="admin-checkbox"><input name="active" type="checkbox" defaultChecked={editing?.active ?? true} /> Active</label>
        <label className="admin-checkbox"><input name="allowStacking" type="checkbox" defaultChecked={editing?.allowStacking ?? false} /> Allow stacking</label>
        <button className="admin-primary-link" type="submit">{editing ? "Save discount" : "Create discount"}</button>
        {editing && <button type="button" className="admin-secondary-link" onClick={() => setEditing(null)}>Cancel edit</button>}
      </form>
      <section className="admin-table-wrap">
        {items.length === 0 ? <p className="admin-empty">No discounts have been created.</p> : (
          <table className="admin-table"><thead><tr><th>Name</th><th>Type</th><th>Value</th><th>Tickets</th><th>Status</th><th /></tr></thead>
            <tbody>{items.map((item) => <tr key={item.id}><td><strong>{item.name}</strong><span>{item.description || ""}</span></td><td>{item.type}</td><td>{item.value}</td><td>{item.ticketsSold ?? 0}/{item.maximumTickets ?? "Unlimited"}</td><td>{item.active ? "ACTIVE" : "INACTIVE"}</td><td><button type="button" className="admin-secondary-link" onClick={() => setEditing(item)}>Edit</button></td></tr>)}</tbody>
          </table>
        )}
      </section>
    </>
  );
}
