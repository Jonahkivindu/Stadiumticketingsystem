import { Ban } from "lucide-react";
import { Link } from "react-router-dom";
import PaymentStatusPanel from "./PaymentStatusPanel.jsx";

export default function PaymentCancelled({ payment, reservationId }) {
  return (
    <section className="payment-state-card payment-state-card--cancelled">
      <span className="payment-state-card__symbol"><Ban size={25} aria-hidden="true" /></span>
      <p className="customer-eyebrow">PAYMENT CANCELLED</p>
      <h1>This payment was cancelled.</h1>
      <p className="payment-state-card__description">
        The backend reports that the payment did not complete. This page will not mark the booking as successful.
      </p>
      <PaymentStatusPanel payment={payment} />
      <div className="payment-state-card__actions">
        <Link className="customer-button customer-button--secondary" to={`/customer/reservations/${reservationId}`}>
          View reservation
        </Link>
        <Link className="customer-text-link" to="/customer/matches">Browse matches</Link>
      </div>
    </section>
  );
}
