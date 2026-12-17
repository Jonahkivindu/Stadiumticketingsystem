import { useEffect, useState } from "react";
import { Clock3 } from "lucide-react";
import { getReservationTimeRemaining } from "../../utils/booking.js";

export default function ReservationCountdown({ expiresAt, active }) {
  const [now, setNow] = useState(() => Date.now());
  const remaining = getReservationTimeRemaining(expiresAt, now);

  useEffect(() => {
    if (!active || !remaining.valid || remaining.expired) return undefined;
    const timerId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timerId);
  }, [active, expiresAt, remaining.expired, remaining.valid]);

  if (!remaining.valid) {
    return (
      <div className="reservation-countdown reservation-countdown--warning" role="status">
        The reservation expiry time could not be verified.
      </div>
    );
  }

  if (!active || remaining.expired) {
    return (
      <div className="reservation-countdown reservation-countdown--warning" role="status">
        <Clock3 size={17} aria-hidden="true" />
        <span>{remaining.expired ? "This reservation hold has expired." : "This reservation is no longer on hold."}</span>
      </div>
    );
  }

  return (
    <div className="reservation-countdown" aria-label={`Reservation hold expires in ${remaining.minutes} minutes and ${remaining.seconds} seconds`}>
      <span className="reservation-countdown__icon"><Clock3 size={18} aria-hidden="true" /></span>
      <span className="reservation-countdown__copy">
        <small>TIME LEFT ON YOUR HOLD</small>
        <strong>
          {String(remaining.minutes).padStart(2, "0")}:{String(remaining.seconds).padStart(2, "0")}
        </strong>
      </span>
      <span className="reservation-countdown__warning">This hold ends at the time shown.</span>
    </div>
  );
}
