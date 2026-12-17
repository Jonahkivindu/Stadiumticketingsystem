import { Grid2X2 } from "lucide-react";
import EmptyState from "../common/EmptyState.jsx";
import ErrorState from "../common/ErrorState.jsx";
import LoadingSkeleton from "../common/LoadingSkeleton.jsx";
import SectionCard from "./SectionCard.jsx";

export default function SectionSelector({
  sections,
  selectedSectionId,
  prices,
  onSelectSection,
  isLoading,
  error,
  onRetry,
}) {
  return (
    <section className="booking-section" aria-labelledby="section-selector-title">
      <div className="booking-section__heading">
        <div>
          <p className="customer-eyebrow">02 · CHOOSE A SECTION</p>
          <h2 id="section-selector-title">Sections in {sections[0]?.standName || "this stand"}</h2>
          <p>Ticket classes and seat counts are provided by the stadium for each section.</p>
        </div>
        <span className="booking-section__icon"><Grid2X2 size={20} aria-hidden="true" /></span>
      </div>
      {isLoading ? (
        <LoadingSkeleton count={3} label="Loading stadium sections" />
      ) : error ? (
        <ErrorState
          title="Sections could not be loaded"
          message={error}
          onRetry={onRetry}
        />
      ) : sections.length ? (
        <div className="section-card-grid">
          {sections.map((section) => (
            <SectionCard
              key={section.sectionId}
              section={section}
              price={prices.find(
                (price) =>
                  String(price.ticketClass).trim().toLocaleLowerCase() ===
                  String(section.ticketClass).trim().toLocaleLowerCase(),
              )}
              selected={String(section.sectionId) === String(selectedSectionId)}
              onSelect={onSelectSection}
              disabled={isLoading}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Grid2X2}
          title="No sections available"
          description="The stadium has not supplied sections for this stand and event."
        />
      )}
    </section>
  );
}
