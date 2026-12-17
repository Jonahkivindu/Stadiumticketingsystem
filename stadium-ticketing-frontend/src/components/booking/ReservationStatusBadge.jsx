const statusLabels = {
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
  HELD: "Seat held",
  CONFIRMED: "Confirmed",
  PAYMENT_PENDING: "Payment pending",
};

export default function ReservationStatusBadge({ status }) {
  const normalized = String(status || "UNKNOWN").toUpperCase();
  const label = statusLabels[normalized] || normalized.toLowerCase().replaceAll("_", " ");

  return (
    <span className={`reservation-status reservation-status--${normalized.toLowerCase()}`}>
      <i aria-hidden="true" />
      {label}
    </span>
  );
}
