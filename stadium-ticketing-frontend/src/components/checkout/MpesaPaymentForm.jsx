import { Smartphone } from "lucide-react";
import { isValidKenyanPhoneNumber } from "../../utils/checkout.js";

export default function MpesaPaymentForm({
  phoneNumber,
  onPhoneNumberChange,
  disabled = false,
  error,
  requiresMpesa,
}) {
  const phoneIsValid = isValidKenyanPhoneNumber(phoneNumber);

  return (
    <section className="checkout-card checkout-mpesa-card" aria-labelledby="mpesa-form-title">
      <div className="checkout-card__heading">
        <div>
          <p className="customer-eyebrow">SECURE MOBILE PAYMENT</p>
          <h2 id="mpesa-form-title">M-Pesa details</h2>
          <p>
            {requiresMpesa
              ? "We’ll send an STK Push to the Kenyan number below."
              : "The checkout service still requires a valid Kenyan number. No M-Pesa remainder is currently estimated."}
          </p>
        </div>
        <span className="checkout-card__icon checkout-card__icon--mpesa"><Smartphone size={19} aria-hidden="true" /></span>
      </div>
      <label className="checkout-field" htmlFor="mpesa-phone-number">
        <span>Kenyan mobile number</span>
        <div className={`checkout-phone-field${phoneNumber && !phoneIsValid ? " checkout-phone-field--invalid" : ""}`}>
          <span aria-hidden="true">KE</span>
          <input
            id="mpesa-phone-number"
            type="tel"
            name="phoneNumber"
            autoComplete="tel"
            inputMode="tel"
            placeholder="0712345678"
            required
            value={phoneNumber}
            disabled={disabled}
            aria-invalid={Boolean(phoneNumber) && !phoneIsValid}
            aria-describedby="mpesa-phone-help"
            onChange={(event) => onPhoneNumberChange(event.target.value)}
          />
        </div>
      </label>
      <p className="checkout-field__help" id="mpesa-phone-help">
        Enter 07…, 01…, 254… or +254… format. You approve the STK prompt on your phone; never enter your M-Pesa PIN here.
      </p>
      {error && <p className="checkout-inline-error" role="alert">{error}</p>}
      {requiresMpesa ? (
        <ol className="mpesa-instructions">
          <li>Review the amount and reservation reference.</li>
          <li>Select “Continue to payment” to request the STK Push.</li>
          <li>Approve the prompt on your phone, then wait for backend confirmation.</li>
        </ol>
      ) : (
        <p className="checkout-field__help">
          Select “Continue to payment” to submit the contributions. Follow the backend payment status; no M-Pesa prompt is expected when no M-Pesa amount is due.
        </p>
      )}
    </section>
  );
}
