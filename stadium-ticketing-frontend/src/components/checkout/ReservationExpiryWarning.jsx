import { useEffect, useState } from "react";
import { Clock3 } from "lucide-react";
import { getReservationTimeRemaining } from "../../utils/booking.js";

export default function ReservationExpiryWarning({ expiresAt }) {
  const [now, setNow] = useState(() => Date.now());
  const remaining = getReservationTimeRemaining(expiresAt, now);

  useEffect(() => {
    if (!remaining.valid || remaining.expired) return undefined;
    const timerId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timerId);
  }, [expiresAt, remaining.expired, remaining.valid]);

  if (!remaining.valid || remaining.expired) {
    return (
      <div className="checkout-expiry checkout-expiry--expired" role="alert">
        <Clock3 size={17} aria-hidden="true" />
        <span>
          {remaining.expired
            ? "This reservation has expired. Payment cannot be started."
            : "The reservation expiry could not be verified. Payment is unavailable."}
        </span>
      </div>
    );
  }

  return (
    <div className="checkout-expiry" role="status">
      <Clock3 size={17} aria-hidden="true" />
      <span>
        Reservation expires in{" "}
        <strong>
          {String(remaining.minutes).padStart(2, "0")}:{String(remaining.seconds).padStart(2, "0")}
        </strong>
      </span>
      <small>Timer uses the expiry time returned by the reservation service.</small>
    </div>
  );
}
