import { ArrowDown, CreditCard } from "lucide-react";
import { formatCheckoutCents } from "../../utils/checkout.js";

export default function PaymentBreakdown({
  quote,
  error,
  currency = "KES",
}) {
  if (!quote?.valid) {
    return (
      <div className="checkout-breakdown checkout-breakdown--error" role="alert">
        {error || quote?.error || "Review payment contributions."}
      </div>
    );
  }

  return (
    <section className="checkout-breakdown" aria-labelledby="payment-breakdown-title">
      <div className="checkout-breakdown__heading">
        <span><CreditCard size={18} aria-hidden="true" /></span>
        <div>
          <p className="customer-eyebrow">REVIEW BEFORE CONTINUING</p>
          <h2 id="payment-breakdown-title">Payment breakdown</h2>
        </div>
      </div>
      <dl>
        <div><dt>Final ticket amount</dt><dd>{formatCheckoutCents(quote.ticketCents, currency)}</dd></div>
        {quote.loyaltyCents > 0 && (
          <div>
            <dt>Loyalty points <small>estimated</small></dt>
            <dd>−{formatCheckoutCents(quote.loyaltyCents, currency)}</dd>
          </div>
        )}
        {quote.walletCents > 0 && (
          <div><dt>Ticket wallet</dt><dd>−{formatCheckoutCents(quote.walletCents, currency)}</dd></div>
        )}
        <div className="checkout-breakdown__total">
          <dt><ArrowDown size={14} aria-hidden="true" /> Pay with M-Pesa</dt>
          <dd>{formatCheckoutCents(quote.mpesaCents, currency)}</dd>
        </div>
      </dl>
      {quote.loyaltyQuoteIsEstimated && (
        <p>Points contribution is an estimate; the backend response is authoritative.</p>
      )}
    </section>
  );
}
