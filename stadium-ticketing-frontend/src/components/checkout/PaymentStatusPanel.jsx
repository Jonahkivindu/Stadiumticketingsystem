import { BadgeCheck, CircleAlert, Clock3, XCircle } from "lucide-react";
import { formatBookingCurrency } from "../../utils/booking.js";

const statusDetails = {
  INITIATED: { label: "Request received", icon: Clock3 },
  PENDING: { label: "Awaiting confirmation", icon: Clock3 },
  SUCCESSFUL: { label: "Payment confirmed", icon: BadgeCheck },
  FAILED: { label: "Payment failed", icon: CircleAlert },
  CANCELLED: { label: "Payment cancelled", icon: XCircle },
};

export default function PaymentStatusPanel({ payment }) {
  const status = String(payment?.status || "").toUpperCase();
  const detail = statusDetails[status] || { label: status || "Status unavailable", icon: CircleAlert };
  const Icon = detail.icon;

  return (
    <section className={`payment-status-panel payment-status-panel--${status.toLowerCase()}`} aria-label="Payment details">
      <div className="payment-status-panel__status">
        <span><Icon size={20} aria-hidden="true" /></span>
        <div>
          <small>BACKEND PAYMENT STATUS</small>
          <strong>{detail.label}</strong>
        </div>
      </div>
      <dl>
        <div><dt>Payment reference</dt><dd>{payment.reference || "Not provided"}</dd></div>
        <div><dt>Method</dt><dd>{String(payment.method || "Unknown").replaceAll("_", " ")}</dd></div>
        <div><dt>Payment amount</dt><dd>{formatBookingCurrency(payment.amount, payment.currency || "KES")}</dd></div>
        {Number(payment.pointsUsed) > 0 && (
          <div><dt>Loyalty points used</dt><dd>{Number(payment.pointsUsed).toLocaleString()}</dd></div>
        )}
        {Number(payment.pointsValue) > 0 && (
          <div><dt>Points value</dt><dd>{formatBookingCurrency(payment.pointsValue, payment.currency || "KES")}</dd></div>
        )}
        {Number(payment.walletAmount) > 0 && (
          <div><dt>Ticket wallet</dt><dd>{formatBookingCurrency(payment.walletAmount, payment.currency || "KES")}</dd></div>
        )}
        {payment.mpesaAmount != null && (
          <div><dt>M-Pesa amount</dt><dd>{formatBookingCurrency(payment.mpesaAmount, payment.currency || "KES")}</dd></div>
        )}
        {payment.receiptNumber && (
          <div><dt>M-Pesa receipt</dt><dd>{payment.receiptNumber}</dd></div>
        )}
      </dl>
    </section>
  );
}
