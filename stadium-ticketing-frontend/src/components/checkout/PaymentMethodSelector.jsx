import { Check, Coins, CreditCard, Layers3, Wallet } from "lucide-react";
import { formatBookingCurrency } from "../../utils/booking.js";

const methods = [
  {
    id: "MPESA",
    title: "M-Pesa",
    description: "Pay the full amount by STK Push on your phone.",
    icon: CreditCard,
  },
  {
    id: "LOYALTY_POINTS",
    title: "Loyalty points",
    description: "Apply available points to the amount. Pay any remainder with M-Pesa.",
    icon: Coins,
  },
  {
    id: "TICKET_WALLET",
    title: "Ticket wallet",
    description: "Apply eligible wallet credit. Pay any remainder with M-Pesa.",
    icon: Wallet,
  },
  {
    id: "COMBINED",
    title: "Combine balances",
    description: "Use points and wallet credit, then pay the remainder with M-Pesa.",
    icon: Layers3,
  },
];

export default function PaymentMethodSelector({
  selectedMethod,
  onSelect,
  loyaltySummary,
  walletSummary,
  loyaltyError,
  walletError,
}) {
  const points = Number(loyaltySummary?.availablePoints);
  const loyaltyValue = Number(loyaltySummary?.estimatedValueKes);
  const wallet = Number(walletSummary?.availableCredits);
  const loyaltyAvailable =
    !loyaltyError &&
    Number.isFinite(points) &&
    points > 0 &&
    Number.isFinite(loyaltyValue) &&
    loyaltyValue > 0;
  const walletAvailable = !walletError && Number.isFinite(wallet) && wallet > 0;

  return (
    <section className="checkout-card checkout-method-card" aria-labelledby="payment-method-title">
      <div className="checkout-card__heading">
        <div>
          <p className="customer-eyebrow">PAYMENT METHOD</p>
          <h2 id="payment-method-title">Choose how to pay</h2>
          <p>Balances are separate. Any unused amount is never charged to a balance.</p>
        </div>
        <span className="checkout-card__icon"><CreditCard size={19} aria-hidden="true" /></span>
      </div>
      <div className="checkout-method-grid">
        {methods.map((method) => {
          const Icon = method.icon;
          const selected = selectedMethod === method.id;
          const disabled =
            (method.id === "LOYALTY_POINTS" && !loyaltyAvailable) ||
            (method.id === "TICKET_WALLET" && !walletAvailable);
          const balance =
            method.id === "LOYALTY_POINTS" && loyaltyAvailable
              ? `${points.toLocaleString()} points · ${formatBookingCurrency(loyaltyValue)} estimated`
              : method.id === "TICKET_WALLET" && walletAvailable
                ? `${formatBookingCurrency(wallet, walletSummary.currency || "KES")} available`
                : method.id === "COMBINED"
                  ? "Separate loyalty and ticket-wallet balances"
                  : "Kenyan mobile money";

          return (
            <button
              type="button"
              key={method.id}
              className={`checkout-method${selected ? " checkout-method--selected" : ""}`}
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onSelect(method.id)}
            >
              <span className="checkout-method__icon"><Icon size={19} aria-hidden="true" /></span>
              <span className="checkout-method__body">
                <strong>{method.title}</strong>
                <small>{method.description}</small>
                <span>{balance}</span>
              </span>
              <span className="checkout-method__check" aria-hidden="true">
                {selected && <Check size={15} />}
              </span>
            </button>
          );
        })}
      </div>
      <p className="checkout-method-card__footnote">
        These choices set contribution amounts, not a payment type sent to the server. Loyalty points and ticket wallet credits are separate balances; the backend decides the recorded method from the contributions it actually applies.
      </p>
    </section>
  );
}
