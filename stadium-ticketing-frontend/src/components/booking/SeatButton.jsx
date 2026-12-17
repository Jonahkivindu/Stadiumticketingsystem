const statusNames = {
  AVAILABLE: "available",
  HELD: "held by another customer",
  BOOKED: "booked",
  UNAVAILABLE: "unavailable",
};

export default function SeatButton({ seat, selected, onSelect, disabled = false }) {
  const status = String(seat.status || "").toUpperCase();
  const isAvailable = status === "AVAILABLE";
  const isDisabled = disabled || !isAvailable;
  const statusLabel = statusNames[status] || "unavailable";
  const accessibleStatus = selected ? "selected by you, not held" : statusLabel;

  return (
    <button
      className={[
        "seat-button",
        `seat-button--${status.toLowerCase()}`,
        selected ? "seat-button--selected" : "",
      ].filter(Boolean).join(" ")}
      type="button"
      disabled={isDisabled}
      aria-pressed={selected}
      aria-label={`Seat ${seat.seatCode}, row ${seat.row}, number ${seat.seatNumber}, ${accessibleStatus}`}
      title={`${seat.seatCode} · ${statusLabel}`}
      onClick={() => onSelect(seat.seatId)}
    >
      {seat.seatNumber}
    </button>
  );
}
