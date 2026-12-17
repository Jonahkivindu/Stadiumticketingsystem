import { ArrowUpRight, CalendarDays, MapPin, Ticket } from "lucide-react";
import { Link } from "react-router-dom";
import { formatMatchDate } from "../../utils/format.js";
import { getMatchSalesState, getVenueLabel } from "../../utils/matchSales.js";
import StadiumImage from "./StadiumImage.jsx";

const statusLabels = {
  open: "Tickets on sale",
  upcoming: "Sales open soon",
  closed: "Sales closed",
};

export default function MatchCard({ match }) {
  const saleState = getMatchSalesState(match);
  const eventUrl = `/customer/matches/${encodeURIComponent(match.id)}`;

  return (
    <article className="match-card">
      <Link to={eventUrl} className="match-card__image-link" aria-label={`View ${match.title}`}>
        <StadiumImage
          index={match.id}
          alt="Stadium photography for the match listing"
          className="match-card__image"
        />
        <span className={`match-card__status match-card__status--${saleState}`}>
          <i />{statusLabels[saleState] || "Sales information unavailable"}
        </span>
        <span className="match-card__image-arrow"><ArrowUpRight size={17} /></span>
      </Link>

      <div className="match-card__body">
        <span className="match-card__eyebrow">{match.matchStatus || "MATCH EVENT"}</span>
        <h3><Link to={eventUrl}>{match.title || "Event details unavailable"}</Link></h3>
        <div className="match-card__meta">
          <span><CalendarDays size={15} />{formatMatchDate(match.kickoffAt)}</span>
          <span><MapPin size={15} />{getVenueLabel(match)}</span>
        </div>
        {match.description && <p className="match-card__description">{match.description}</p>}
        <div className="match-card__details">
          <div className="match-card__price">
            <span>Official pricing</span>
            <strong>View ticket classes</strong>
          </div>
          <div className="match-card__availability">
            <span>Ticket status</span>
            <strong>{saleState === "open" ? "Check live availability" : statusLabels[saleState]}</strong>
          </div>
        </div>
        <div className="match-card__actions">
          <Link className="customer-button customer-button--secondary" to={eventUrl}>
            <Ticket size={15} aria-hidden="true" />
            {saleState === "open" ? "View ticket classes" : "View event details"}
          </Link>
        </div>
      </div>
    </article>
  );
}
