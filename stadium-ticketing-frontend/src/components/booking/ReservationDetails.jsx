import { CalendarDays, MapPin, Ticket } from "lucide-react";
import { formatBookingCurrency } from "../../utils/booking.js";
import { formatMatchDate } from "../../utils/format.js";
import { getVenueLabel } from "../../utils/matchSales.js";
import ReservationStatusBadge from "./ReservationStatusBadge.jsx";

export default function ReservationDetails({
  reservation,
  match,
  seat,
  stand,
  section,
  currency = "KES",
}) {
  const discountAmount = Number(reservation.discountAmount || 0);

  return (
    <section className="reservation-details" aria-labelledby="reservation-details-title">
      <div className="reservation-details__heading">
        <div>
          <p className="customer-eyebrow">RESERVATION SUMMARY</p>
          <h2 id="reservation-details-title">{match?.title || `Match ${reservation.matchId}`}</h2>
        </div>
        <ReservationStatusBadge status={reservation.status} />
      </div>
      <div className="reservation-details__event">
        <span><CalendarDays size={16} aria-hidden="true" />{match?.kickoffAt ? formatMatchDate(match.kickoffAt) : "Event date unavailable"}</span>
        <span><MapPin size={16} aria-hidden="true" />{match ? getVenueLabel(match) : "Venue details unavailable"}</span>
      </div>
      <div className="reservation-details__ticket">
        <span className="reservation-details__ticket-icon"><Ticket size={20} aria-hidden="true" /></span>
        <div>
          <small>YOUR SEAT</small>
          <strong>{seat?.seatCode || `Seat ID ${reservation.seatId}`}</strong>
          <span>
            {[stand?.standName, section?.sectionName, seat?.row ? `Row ${seat.row}` : null, section?.ticketClass]
              .filter(Boolean)
              .join(" · ") || "Layout details unavailable"}
          </span>
        </div>
      </div>
      <dl className="reservation-details__prices">
        <div>
          <dt>Original price</dt>
          <dd>{formatBookingCurrency(reservation.originalPrice, currency)}</dd>
        </div>
        <div>
          <dt>{reservation.discountName || "Discount"}</dt>
          <dd>
            {discountAmount > 0
              ? `−${formatBookingCurrency(discountAmount, currency)}`
              : "No discount applied"}
          </dd>
        </div>
        <div className="reservation-details__total">
          <dt>Final amount</dt>
          <dd>{formatBookingCurrency(reservation.finalPrice, currency)}</dd>
        </div>
      </dl>
    </section>
  );
}
