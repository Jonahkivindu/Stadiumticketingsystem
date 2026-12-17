import { Check, Armchair } from "lucide-react";
import { formatBookingCurrency } from "../../utils/booking.js";

function getCount(value) {
  const count = Number(value);
  return Number.isFinite(count) ? count.toLocaleString() : "—";
}

export default function SectionCard({ section, price, selected, onSelect, disabled = false }) {
  return (
    <button
      className={`section-card${selected ? " section-card--selected" : ""}`}
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(section.sectionId)}
      disabled={disabled}
    >
      <span className="section-card__top">
        <span className="section-card__icon"><Armchair size={17} aria-hidden="true" /></span>
        {selected && <Check size={17} aria-label="Selected section" />}
      </span>
      <strong className="section-card__name">{section.sectionName}</strong>
      <span className="section-card__class">{section.ticketClass}</span>
      <span className="section-card__bottom">
        <span>{getCount(section.available)} seats</span>
        <strong>{price ? formatBookingCurrency(price.price, price.currency) : "Price unavailable"}</strong>
      </span>
    </button>
  );
}
