import { useEffect, useState } from "react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { configureTicketPrice, getMatchPrices, getMatches, getTicketClasses } from "../../services/admin.js";

export default function AdminPricingPage() {
  const [classes, setClasses] = useState([]);
  const [prices, setPrices] = useState([]);
  const [matches, setMatches] = useState([]);
  const [matchId, setMatchId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState("");
  const [submittingId, setSubmittingId] = useState(null);
  const [attempt, setAttempt] = useState(0);
  usePageTitle("Ticket pricing");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      getTicketClasses({ signal: controller.signal }),
      getMatches({ signal: controller.signal }),
    ])
      .then(([ticketClasses, matchList]) => {
        if (!Array.isArray(ticketClasses) || !Array.isArray(matchList)) throw new Error("The ticket-pricing service returned an unexpected response.");
        if (!controller.signal.aborted) {
          setClasses(ticketClasses);
          setMatches(matchList);
          if (matchList.length > 0) setMatchId(String(matchList[0].id ?? matchList[0].matchId));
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

  useEffect(() => {
    if (!matchId) {
      setPrices([]);
      return;
    }
    const controller = new AbortController();
    getMatchPrices(matchId, { signal: controller.signal })
      .then((response) => setPrices(Array.isArray(response) ? response : []))
      .catch((requestError) => setMessage(requestError.message || "Match prices could not be loaded."));
    return () => controller.abort();
  }, [matchId]);

  async function submit(event, price) {
    event.preventDefault();
    setMessage("");
    const data = new FormData(event.currentTarget);
    const ticketPrice = String(data.get("ticketPrice")).trim();
    if (!ticketPrice || Number(ticketPrice) <= 0) {
      setMessage("Ticket price must be greater than zero.");
      return;
    }
    setSubmittingId(price.ticketClassId);
    try {
      const updated = await configureTicketPrice(matchId, price.ticketClassId, {
        ticketPrice,
      });
      setPrices((current) => current.map((item) => item.ticketClassId === updated.ticketClassId ? updated : item));
      setMessage(`${updated.ticketClass} pricing updated successfully.`);
    } catch (requestError) {
      setMessage(requestError.message || "Ticket pricing could not be updated.");
    } finally {
      setSubmittingId(null);
    }
  }

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading ticket pricing" />;
  if (error) return (
    <>
      <PageHeader eyebrow="TICKET OPERATIONS" title="Ticket pricing" description="Configure backend ticket-class prices." />
      <ErrorState title="We couldn't load ticket pricing" message={error.message} onRetry={() => setAttempt((value) => value + 1)} />
    </>
  );

  return (
    <>
      <PageHeader eyebrow="TICKET OPERATIONS" title="Ticket pricing" description="Effective prices are controlled by the backend." />
      {message && <p className={message.includes("successfully") ? "admin-success" : "admin-error"} role="status">{message}</p>}
      <label className="admin-form"><span>Match</span><select value={matchId} onChange={(event) => setMatchId(event.target.value)}>{matches.map((match) => <option key={match.id ?? match.matchId} value={match.id ?? match.matchId}>{match.title ?? match.matchTitle}</option>)}</select></label>
      {classes.length > 0 && <div className="admin-class-strip">{classes.map((item) => <span key={item.classId || item.ticketClassId || item.id}>{item.className || item.name}</span>)}</div>}
      {prices.length === 0 ? <p className="admin-empty">No ticket-class prices have been returned by the backend.</p> : (
        <div className="admin-pricing-grid">
          {prices.map((price) => (
            <form className="admin-panel admin-pricing-card" key={price.ticketClassId} onSubmit={(event) => submit(event, price)}>
              <p className="eyebrow">{price.ticketClass}</p>
              <h2>{Number(price.price ?? 0).toLocaleString("en-KE", { style: "currency", currency: "KES" })}</h2>
              <label><span>Price (KES)</span><input name="ticketPrice" type="number" min="0.01" step="0.01" defaultValue={price.price ?? ""} required /></label>
              <button className="admin-primary-link" type="submit" disabled={submittingId === price.ticketClassId}>{submittingId === price.ticketClassId ? "Saving..." : "Save price"}</button>
            </form>
          ))}
        </div>
      )}
    </>
  );
}
