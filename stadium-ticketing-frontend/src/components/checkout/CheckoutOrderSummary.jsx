import { ShieldCheck } from "lucide-react";
import ReservationDetails from "../booking/ReservationDetails.jsx";
import ReservationExpiryWarning from "./ReservationExpiryWarning.jsx";

export default function CheckoutOrderSummary({
  reservation,
  match,
  seat,
  stand,
  section,
  currency,
}) {
  return (
    <aside className="checkout-order-panel" aria-label="Reservation and ticket summary">
      <div className="checkout-order-panel__top">
        <div>
          <p className="customer-eyebrow">YOUR RESERVATION</p>
          <h2>Order summary</h2>
        </div>
        <span><ShieldCheck size={18} aria-hidden="true" /></span>
      </div>
      <p className="checkout-order-panel__reference">
        Reference <strong>{reservation.reference}</strong>
      </p>
      <ReservationDetails
        reservation={reservation}
        match={match}
        seat={seat}
        stand={stand}
        section={section}
        currency={currency}
      />
      <ReservationExpiryWarning expiresAt={reservation.expiresAt} />
      <p className="checkout-order-panel__note">
        Ticket price, discounts and reservation status come from the backend. The payment service confirms the final contributions.
      </p>
    </aside>
  );
}
