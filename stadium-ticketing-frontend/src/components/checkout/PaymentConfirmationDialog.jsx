import { useEffect, useRef } from "react";
import { ShieldCheck } from "lucide-react";
import { formatCheckoutCents } from "../../utils/checkout.js";

export default function PaymentConfirmationDialog({
  open,
  quote,
  currency = "KES",
  reference,
  isSubmitting,
  onCancel,
  onConfirm,
}) {
  const cancelRef = useRef(null);
  const confirmRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    cancelRef.current?.focus();
    function trapFocus(event) {
      if (event.key === "Escape" && !isSubmitting) onCancel();
      if (event.key === "Tab") {
        if (event.shiftKey && document.activeElement === cancelRef.current) {
          event.preventDefault();
          confirmRef.current?.focus();
        } else if (!event.shiftKey && document.activeElement === confirmRef.current) {
          event.preventDefault();
          cancelRef.current?.focus();
        }
      }
    }
    window.addEventListener("keydown", trapFocus);
    return () => window.removeEventListener("keydown", trapFocus);
  }, [isSubmitting, onCancel, open]);

  if (!open) return null;

  return (
    <div className="checkout-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !isSubmitting) onCancel();
    }}>
      <section
        className="checkout-confirmation-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-payment-title"
        aria-describedby="confirm-payment-description"
      >
        <span className="checkout-confirmation-dialog__icon"><ShieldCheck size={21} aria-hidden="true" /></span>
        <p className="customer-eyebrow">FINAL PAYMENT CHECK</p>
        <h2 id="confirm-payment-title">Review your payment contributions</h2>
        <p id="confirm-payment-description">Reservation {reference}</p>
        <dl className="checkout-confirmation-dialog__breakdown">
          <div><dt>Final ticket amount</dt><dd>{formatCheckoutCents(quote.ticketCents, currency)}</dd></div>
          {quote.loyaltyCents > 0 && (
            <div><dt>Loyalty points · estimate</dt><dd>−{formatCheckoutCents(quote.loyaltyCents, currency)}</dd></div>
          )}
          {quote.walletCents > 0 && (
            <div><dt>Ticket wallet</dt><dd>−{formatCheckoutCents(quote.walletCents, currency)}</dd></div>
          )}
          <div className="checkout-confirmation-dialog__total">
            <dt>Estimated M-Pesa amount</dt><dd>{formatCheckoutCents(quote.mpesaCents, currency)}</dd>
          </div>
        </dl>
        <p className="checkout-confirmation-dialog__note">
          This sends the checkout request to the backend. Contribution values for loyalty points are estimates; the backend validates them. Payment and ticket status are confirmed only by the backend.
        </p>
        <div className="checkout-confirmation-dialog__actions">
          <button ref={cancelRef} className="customer-button customer-button--secondary" type="button" onClick={onCancel} disabled={isSubmitting}>
            Review details
          </button>
          <button ref={confirmRef} className="customer-button customer-button--teal" type="button" onClick={onConfirm} disabled={isSubmitting}>
            {isSubmitting ? "Submitting…" : "Send checkout request"}
          </button>
        </div>
      </section>
    </div>
  );
}
