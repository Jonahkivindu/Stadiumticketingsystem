import { Coins } from "lucide-react";
import { formatBookingCurrency } from "../../utils/booking.js";
import { getMaximumPointsForAmount, toMoneyCents } from "../../utils/checkout.js";

export default function LoyaltyRedemption({
  summary,
  error,
  ticketAmount,
  value,
  onChange,
  disabled = false,
}) {
  const availablePoints = Number(summary?.availablePoints);
  const availableValue = Number(summary?.estimatedValueKes);
  const payableCents = toMoneyCents(ticketAmount) ?? 0;
  const maxPoints = getMaximumPointsForAmount(summary, payableCents);
  const selectedPoints = Number(value || 0);
  const estimatedValue =
    Number.isSafeInteger(availablePoints) && availablePoints > 0 && Number.isFinite(availableValue)
      ? (availableValue / availablePoints) * selectedPoints
      : 0;

  return (
    <section className="checkout-card checkout-contribution" aria-labelledby="loyalty-redemption-title">
      <div className="checkout-card__heading">
        <div>
          <p className="customer-eyebrow">LOYALTY BALANCE</p>
          <h2 id="loyalty-redemption-title">Redeem points</h2>
        </div>
        <span className="checkout-card__icon checkout-card__icon--gold"><Coins size={19} aria-hidden="true" /></span>
      </div>
      {error ? (
        <p className="checkout-inline-warning" role="status">
          Your points balance could not be loaded. M-Pesa checkout remains available.
        </p>
      ) : (
        <>
          <div className="checkout-balance-row">
            <span>Available points</span>
            <strong>{Number.isFinite(availablePoints) ? availablePoints.toLocaleString() : "—"}</strong>
          </div>
          <div className="checkout-balance-row">
            <span>Estimated value of balance</span>
            <strong>{Number.isFinite(availableValue) ? formatBookingCurrency(availableValue) : "—"}</strong>
          </div>
          <label className="checkout-field" htmlFor="loyalty-points-input">
            <span>Points to redeem <small>Up to {maxPoints.toLocaleString()} based on balance and ticket price</small></span>
            <input
              id="loyalty-points-input"
              type="number"
              min="0"
              max={maxPoints}
              step="1"
              inputMode="numeric"
              value={value}
              disabled={disabled || maxPoints === 0}
              aria-describedby="loyalty-points-help"
              onChange={(event) => onChange(event.target.value)}
            />
          </label>
          <p className="checkout-contribution__estimate">
            Estimated points value: <strong>{formatBookingCurrency(estimatedValue)}</strong>
          </p>
          <p className="checkout-field__help" id="loyalty-points-help">
            The customer API does not expose minimum or maximum redemption settings. This is an estimate from your account summary; the backend validates exact value and eligibility at checkout.
          </p>
        </>
      )}
    </section>
  );
}
