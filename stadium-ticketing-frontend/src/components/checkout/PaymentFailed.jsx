import { CircleX } from "lucide-react";
import { Link } from "react-router-dom";
import PaymentStatusPanel from "./PaymentStatusPanel.jsx";

export default function PaymentFailed({ payment, reservationId }) {
  return (
    <section className="payment-state-card payment-state-card--failed">
      <span className="payment-state-card__symbol"><CircleX size={25} aria-hidden="true" /></span>
      <p className="customer-eyebrow">PAYMENT NOT COMPLETED</p>
      <h1>The backend confirmed that this payment failed.</h1>
      <p className="payment-state-card__description">
        No new reservation or retry has been created. Check the reservation status before choosing another available event.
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
