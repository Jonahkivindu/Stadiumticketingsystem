function formatAvailable(value) {
  const available = Number(value);
  return Number.isFinite(available) ? `${available.toLocaleString()} available` : "Availability unavailable";
}

export default function StandCard({ stand, active, onSelect, position, disabled = false }) {
  return (
    <button
      className={`stadium-stand${active ? " stadium-stand--active" : ""}`}
      type="button"
      style={{ left: `${position.x}%`, top: `${position.y}%` }}
      aria-pressed={active}
      onClick={() => onSelect(stand.standId)}
      disabled={disabled}
    >
      <span className="stadium-stand__code">{stand.standCode || `STAND ${stand.displayOrder ?? ""}`}</span>
      <strong>{stand.standName}</strong>
      <span className="stadium-stand__availability">{formatAvailable(stand.available)}</span>
    </button>
  );
}
