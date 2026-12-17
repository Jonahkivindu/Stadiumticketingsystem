import { ArrowUpRight, CalendarDays, Clock3, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import ReservationStatusBadge from "../booking/ReservationStatusBadge.jsx";
import { formatBookingCurrency } from "../../utils/booking.js";
import { formatMatchDate } from "../../utils/format.js";
import { getReservationGroup } from "../../utils/reservationViews.js";

function displayDate(value) {
  return value && Number.isFinite(Date.parse(value))
    ? formatMatchDate(value)
    : "Date unavailable";
}

function seatDescription(seat) {
  if (!seat) return "Seat location unavailable from current match data";
  return [
    seat.standName,
    seat.sectionName,
    seat.row ? `Row ${seat.row}` : null,
    seat.seatCode,
  ].filter(Boolean).join(" · ") || "Seat location unavailable";
}

export default function ReservationHistoryItem({
  reservation,
  match,
  seat,
  payment,
  paymentLookupError,
  ticket,
  ticketLookupError,
}) {
  const statusGroup = getReservationGroup(reservation.status);
  const hasActiveExpiry = ["HELD", "PAYMENT_PENDING"].includes(
    String(reservation.status).toUpperCase(),
  );
  const matchTitle = match?.title || "Event details unavailable";

  return (
    <article className={`reservation-history-item reservation-history-item--${statusGroup}`}>
      <div className="reservation-history-item__heading">
        <div>
          <p className="customer-eyebrow">RESERVATION</p>
          <h2>{matchTitle}</h2>
        </div>
        <ReservationStatusBadge status={reservation.status} />
      </div>
      <div className="reservation-history-item__event">
        <span><CalendarDays size={15} aria-hidden="true" />{displayDate(match?.kickoffAt)}</span>
        <span><MapPin size={15} aria-hidden="true" />{match?.stadium ? `${match.stadium.name || ""}${match.stadium.location ? ` · ${match.stadium.location}` : ""}`.trim() : "Venue unavailable"}</span>
      </div>
      <dl className="reservation-history-item__details">
        <div><dt>Reference</dt><dd>{reservation.reference}</dd></div>
        <div><dt>Seat</dt><dd>{seatDescription(seat)}</dd></div>
        <div><dt>Ticket class</dt><dd>{seat?.ticketClass || "Ticket class unavailable"}</dd></div>
        <div><dt>Final price</dt><dd>{reservation.finalPrice == null ? "Not provided" : formatBookingCurrency(reservation.finalPrice)}</dd></div>
        {hasActiveExpiry && reservation.expiresAt && (
          <div className="reservation-history-item__expiry">
            <dt><Clock3 size={13} aria-hidden="true" /> Hold expiry</dt>
            <dd>{displayDate(reservation.expiresAt)}</dd>
          </div>
        )}
      </dl>
      <div className="reservation-history-item__footer">
        <span className="reservation-history-item__payment">
          Payment:{" "}
          {payment
            ? <strong className={`payment-status-pill payment-status-pill--${String(payment.status).toLowerCase()}`}>{String(payment.status).replaceAll("_", " ")}</strong>
            : paymentLookupError
              ? <span>Unavailable</span>
              : <span>No payment record</span>}
        </span>
        <div className="reservation-history-item__actions">
          {payment && (
            <Link to={`/customer/payment-status/${encodeURIComponent(payment.id)}`}>
              Payment status <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          )}
          {ticket && (
            <Link to={`/customer/tickets/${encodeURIComponent(ticket.id)}`}>
              View ticket <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          )}
          {!ticket && ticketLookupError && <span className="reservation-history-item__unavailable">Ticket lookup unavailable</span>}
          <Link to={`/customer/reservations/${encodeURIComponent(reservation.id)}`}>
            Reservation details <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
