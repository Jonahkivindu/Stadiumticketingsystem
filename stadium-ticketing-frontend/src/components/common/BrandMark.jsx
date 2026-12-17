import { Shield } from "lucide-react";

export default function BrandMark({ compact = false }) {
  return (
    <span className={`brand-mark${compact ? " brand-mark--compact" : ""}`}>
      <span className="brand-mark__icon" aria-hidden="true">
        <Shield size={20} strokeWidth={2.2} />
      </span>
      {!compact && (
        <span className="brand-mark__wordmark">
          <strong>STADIUM</strong>
          <span>TICKETING</span>
        </span>
      )}
    </span>
  );
}
