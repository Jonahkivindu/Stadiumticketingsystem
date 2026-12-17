import { CalendarDays, ChevronRight, MapPin, Ticket } from "lucide-react";
import { Link } from "react-router-dom";
import { formatBookingCurrency } from "../../utils/booking.js";
import { formatMatchDate } from "../../utils/format.js";
import TicketStatusBadge from "./TicketStatusBadge.jsx";

function formattedKickoff(value) {
  return value && Number.isFinite(Date.parse(value))
    ? formatMatchDate(value)
    : "Event time unavailable";
}

function seatLabel(ticket) {
  return ticket.seatCode || [
    ticket.row ? `Row ${ticket.row}` : null,
    ticket.seatNumber != null ? `Seat ${ticket.seatNumber}` : null,
  ].filter(Boolean).join(" · ") || "Seat details unavailable";
}

export default function TicketListItem({ ticket }) {
  return (
    <article className="ticket-list-item">
      <span className="ticket-list-item__mark"><Ticket size={20} aria-hidden="true" /></span>
      <div className="ticket-list-item__event">
        <p className="customer-eyebrow">{ticket.ticketClass || "MATCH TICKET"}</p>
        <h2>{ticket.matchTitle || "Event details unavailable"}</h2>
        <div className="ticket-list-item__meta">
          <span><CalendarDays size={14} aria-hidden="true" />{formattedKickoff(ticket.kickoffAt)}</span>
          <span><MapPin size={14} aria-hidden="true" />{ticket.stadium || "Venue unavailable"}</span>
        </div>
      </div>
      <div className="ticket-list-item__seat">
        <small>YOUR SEAT</small>
        <strong>{seatLabel(ticket)}</strong>
        <span>{[ticket.stand, ticket.section].filter(Boolean).join(" · ") || "Location details unavailable"}</span>
      </div>
      <div className="ticket-list-item__record">
        <strong>{ticket.ticketNumber}</strong>
        <TicketStatusBadge status={ticket.status} />
        <span>{ticket.finalPrice == null ? "Price unavailable" : formatBookingCurrency(ticket.finalPrice)}</span>
      </div>
      <Link
        className="ticket-list-item__open"
        to={`/customer/tickets/${encodeURIComponent(ticket.id)}`}
        aria-label={`View ticket ${ticket.ticketNumber}`}
      >
        <span>View ticket</span><ChevronRight size={17} aria-hidden="true" />
      </Link>
    </article>
  );
}
