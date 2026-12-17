import { Info } from "lucide-react";

export default function SampleDataNote({ children = "Sample presentation data — not connected to the backend." }) {
  return (
    <div className="sample-note" role="note">
      <Info size={16} aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}
