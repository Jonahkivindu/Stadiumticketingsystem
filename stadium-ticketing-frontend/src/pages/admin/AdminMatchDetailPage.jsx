import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { getMatch, getMatchPrices } from "../../services/admin.js";

export default function AdminMatchDetailPage() {
  const { matchId } = useParams();
  const [match, setMatch] = useState(null);
  const [prices, setPrices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    Promise.all([
      getMatch(matchId, { signal: controller.signal }),
      getMatchPrices(matchId, { signal: controller.signal }),
    ]).then(([matchResponse, priceResponse]) => {
      if (!matchResponse) throw new Error("This match could not be found.");
      setMatch(matchResponse);
      setPrices(Array.isArray(priceResponse) ? priceResponse : []);
    }).catch(setError).finally(() => setLoading(false));
    return () => controller.abort();
  }, [matchId, attempt]);

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading match" />;
  if (error) return <><PageHeader title="Match details" /><ErrorState title="Match unavailable" message={error.message} onRetry={() => setAttempt((v) => v + 1)} /></>;

  return <>
    <PageHeader eyebrow="MATCH OPERATIONS" title={match.title ?? match.matchTitle ?? "Match"} description="Backend match record and effective ticket prices." action={<Link className="admin-primary-link" to="/admin/matches">Back to matches</Link>} />
    <section className="admin-panel">
      <dl className="profile-readonly">
        <div><dt>Status</dt><dd>{match.matchStatus ?? "Not supplied"}</dd></div>
        <div><dt>Publication</dt><dd>{match.publicationStatus ?? "Not supplied"}</dd></div>
        <div><dt>Kickoff</dt><dd>{match.kickoffAt ? new Date(match.kickoffAt).toLocaleString() : "Not supplied"}</dd></div>
        <div><dt>Sales open</dt><dd>{match.salesOpenAt ? new Date(match.salesOpenAt).toLocaleString() : "Not supplied"}</dd></div>
        <div><dt>Sales close</dt><dd>{match.salesCloseAt ? new Date(match.salesCloseAt).toLocaleString() : "Not supplied"}</dd></div>
      </dl>
    </section>
    <section className="admin-panel">
      <p className="eyebrow">TICKET PRICES</p>
      {prices.length === 0 ? <p className="admin-empty">No match-specific prices are configured.</p> : (
        <table className="admin-table"><thead><tr><th>Ticket class</th><th>Price</th><th>Currency</th></tr></thead><tbody>{prices.map((price) => <tr key={price.ticketClassId}><td>{price.ticketClass}</td><td>{price.price}</td><td>{price.currency}</td></tr>)}</tbody></table>
      )}
    </section>
  </>;
}
