const legendItems = [
  { status: "available", label: "Available" },
  { status: "selected", label: "Your selection (not held)" },
  { status: "held", label: "Held" },
  { status: "booked", label: "Booked" },
  { status: "unavailable", label: "Unavailable" },
];

export default function SeatLegend() {
  return (
    <ul className="seat-legend" aria-label="Seat status legend">
      {legendItems.map((item) => (
        <li key={item.status}>
          <span className={`seat-legend__swatch seat-legend__swatch--${item.status}`} aria-hidden="true" />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
