import { ArrowRight, Ticket } from "lucide-react";
import { Link } from "react-router-dom";
import { formatKES } from "../../utils/format.js";

const classTone = {
  vvip: "ticket-class--gold",
  vip: "ticket-class--navy",
  premium: "ticket-class--teal",
  regular: "ticket-class--slate",
};

export default function TicketClassCard({
  price,
  available,
  matchId,
  match,
  salesOpen,
}) {
  const ticketClass = price.ticketClass || "Ticket class";
  const tone = classTone[ticketClass.toLowerCase()] || "ticket-class--slate";

  return (
    <article className={`ticket-class ${tone}`}>
      <div className="ticket-class__top">
        <span className="ticket-class__icon"><Ticket size={18} aria-hidden="true" /></span>
        <span className="ticket-class__label">EVENT TICKET CLASS</span>
      </div>
      <h3>{ticketClass}</h3>
      <p className="ticket-class__price">{formatKES(Number(price.price))}</p>
      <p className="ticket-class__currency">{price.currency || "Currency as provided by event pricing"}</p>
      {available != null && (
        <p className="ticket-class__availability">{Number(available).toLocaleString()} seats available across the event</p>
      )}
      {salesOpen ? (
        <Link
          className="ticket-class__action"
          to={`/customer/matches/${encodeURIComponent(matchId)}/seats`}
          state={{ match }}
        >
          Choose a seat <ArrowRight size={16} aria-hidden="true" />
        </Link>
      ) : (
        <span className="ticket-class__action ticket-class__action--disabled" aria-disabled="true">
          Seat selection unavailable
        </span>
      )}
    </article>
  );
}
