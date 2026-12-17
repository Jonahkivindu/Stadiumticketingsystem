import { ChevronDown, ChevronUp, Ticket } from "lucide-react";
import { formatMatchDate } from "../../utils/format.js";
import { formatBookingCurrency } from "../../utils/booking.js";

function BookingDetails({ match, stand, section, seat, price }) {
  const lines = [
    ["Event", match?.title || "Event details unavailable"],
    ["Date", match?.kickoffAt ? formatMatchDate(match.kickoffAt) : "Date unavailable"],
    ["Stand", stand?.standName || "Choose a stand"],
    ["Section", section?.sectionName || "Choose a section"],
    ["Row", seat?.row || "—"],
    ["Seat", seat?.seatCode || "Choose one available seat"],
    ["Ticket class", section?.ticketClass || "—"],
    ["Ticket price", price ? formatBookingCurrency(price.price, price.currency) : "Price unavailable"],
    ["Discount", "Confirmed by the stadium when reserved"],
  ];

  return (
    <dl className="booking-summary__details">
      {lines.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
      <div className="booking-summary__total">
        <dt>Estimated total</dt>
        <dd>{price ? formatBookingCurrency(price.price, price.currency) : "—"}</dd>
      </div>
    </dl>
  );
}

export default function BookingSummary({
  match,
  stand,
  section,
  seat,
  price,
  onContinue,
  isDisabled,
  isSubmitting,
  expanded,
  onToggleExpanded,
}) {
  return (
    <>
      <aside className="booking-summary booking-summary--desktop" aria-labelledby="booking-summary-title">
        <div className="booking-summary__heading">
          <span><Ticket size={17} aria-hidden="true" /></span>
          <div>
            <p className="customer-eyebrow">YOUR SELECTION</p>
            <h2 id="booking-summary-title">Booking summary</h2>
          </div>
        </div>
        <BookingDetails match={match} stand={stand} section={section} seat={seat} price={price} />
        <p className="booking-summary__note">
          One seat per reservation. Selecting a seat does not hold it; a 10-minute hold begins only after the backend confirms your reservation.
        </p>
        <button
          className="customer-button customer-button--teal customer-button--wide"
          type="button"
          onClick={onContinue}
          disabled={isDisabled || isSubmitting}
        >
          {isSubmitting ? "Confirming your seat…" : "Create 10-minute hold"}
        </button>
        <p className="booking-summary__fine-print">
          The final price and any eligible discount are confirmed by the stadium.
        </p>
      </aside>

      <div className="booking-summary booking-summary--mobile">
        <button
          className="booking-summary__toggle"
          type="button"
          aria-expanded={expanded}
          onClick={onToggleExpanded}
        >
          <span>
            <strong>{seat?.seatCode || "Choose a seat"}</strong>
            <small>{price ? formatBookingCurrency(price.price, price.currency) : "Price shown after section selection"}</small>
          </span>
          {expanded ? <ChevronDown size={19} aria-hidden="true" /> : <ChevronUp size={19} aria-hidden="true" />}
        </button>
        {expanded && (
          <BookingDetails match={match} stand={stand} section={section} seat={seat} price={price} />
        )}
        <button
          className="customer-button customer-button--teal customer-button--wide"
          type="button"
          onClick={onContinue}
          disabled={isDisabled || isSubmitting}
        >
          {isSubmitting ? "Confirming…" : "Create 10-minute hold"}
        </button>
      </div>
    </>
  );
}
