import { Wallet } from "lucide-react";
import { formatBookingCurrency } from "../../utils/booking.js";

export default function WalletContribution({
  summary,
  error,
  amount,
  maxAmount,
  onChange,
  disabled = false,
}) {
  const available = Number(summary?.availableCredits);
  const currency = summary?.currency || "KES";

  return (
    <section className="checkout-card checkout-contribution" aria-labelledby="wallet-contribution-title">
      <div className="checkout-card__heading">
        <div>
          <p className="customer-eyebrow">TICKET WALLET</p>
          <h2 id="wallet-contribution-title">Use wallet credit</h2>
        </div>
        <span className="checkout-card__icon"><Wallet size={19} aria-hidden="true" /></span>
      </div>
      {error ? (
        <p className="checkout-inline-warning" role="status">
          Your wallet balance could not be loaded. M-Pesa checkout remains available.
        </p>
      ) : (
        <>
          <div className="checkout-balance-row">
            <span>Available wallet credit</span>
            <strong>
              {Number.isFinite(available) ? formatBookingCurrency(available, currency) : "—"}
            </strong>
          </div>
          <label className="checkout-field" htmlFor="wallet-contribution-input">
            <span>Contribution <small>Maximum {formatBookingCurrency(maxAmount, currency)}</small></span>
            <span className="checkout-currency-input">
              <i>{currency}</i>
              <input
                id="wallet-contribution-input"
                type="number"
                min="0"
                max={maxAmount}
                step="0.01"
                inputMode="decimal"
                value={amount}
                disabled={disabled}
                onChange={(event) => onChange(event.target.value)}
              />
            </span>
          </label>
          <p className="checkout-field__help">
            Wallet credit expires per credit lot and may be restricted to a match or ticket class. The customer wallet API does not expose lot dates or eligible amounts; the backend checks both when submitted.
          </p>
        </>
      )}
    </section>
  );
}
