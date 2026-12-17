import { CircleHelp, Smartphone } from "lucide-react";
import { Link } from "react-router-dom";
import PaymentStatusPanel from "./PaymentStatusPanel.jsx";

export default function PaymentPending({ payment, reservationId, onRefresh, refreshing, error }) {
  const hasStkRequest = Boolean(payment.checkoutRequestId);

  return (
    <section className="payment-state-card payment-state-card--pending">
      <span className="payment-state-card__symbol"><Smartphone size={25} aria-hidden="true" /></span>
      <p className="customer-eyebrow">PAYMENT IN PROGRESS</p>
      <h1>{hasStkRequest ? "Check your phone for the M-Pesa prompt." : "We’re confirming your payment request."}</h1>
      <p className="payment-state-card__description">
        {hasStkRequest
          ? "Approve the STK Push on your phone. Keep this page open while the backend waits for verified confirmation."
          : "The request was accepted but no provider checkout reference is available yet. Do not start another payment; the backend may be reconciling its outcome."}
      </p>
      <PaymentStatusPanel payment={payment} />
      {error && <p className="checkout-inline-warning" role="status">{error}</p>}
      <div className="payment-state-card__actions">
        <button
          type="button"
          className="customer-button customer-button--teal"
          onClick={onRefresh}
          disabled={refreshing}
        >
          {refreshing ? "Checking…" : "Refresh payment status"}
        </button>
        <Link className="customer-button customer-button--secondary" to={`/customer/reservations/${reservationId}`}>
          View reservation
        </Link>
      </div>
      <p className="payment-state-card__safety">
        <CircleHelp size={15} aria-hidden="true" />
        An STK Push acceptance is not proof of payment. Only a successful backend status confirms the payment.
      </p>
    </section>
  );
}
