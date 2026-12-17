import { MapPinned } from "lucide-react";
import ErrorState from "../common/ErrorState.jsx";
import LoadingSkeleton from "../common/LoadingSkeleton.jsx";
import StadiumBowl from "./StadiumBowl.jsx";

export default function StandSelector({
  stands,
  selectedStandId,
  onSelectStand,
  isLoading,
  error,
  onRetry,
}) {
  return (
    <section className="booking-section" aria-labelledby="stand-selector-title">
      <div className="booking-section__heading">
        <div>
          <p className="customer-eyebrow">01 · CHOOSE YOUR STAND</p>
          <h2 id="stand-selector-title">Explore the stadium bowl</h2>
          <p>Select a stand to see its real sections and live seat counts.</p>
        </div>
        <span className="booking-section__icon"><MapPinned size={20} aria-hidden="true" /></span>
      </div>
      {isLoading ? (
        <LoadingSkeleton count={1} variant="stadium" label="Loading stadium stands" />
      ) : error ? (
        <ErrorState
          title="Stadium layout is unavailable"
          message={error}
          onRetry={onRetry}
        />
      ) : stands.length ? (
        <StadiumBowl
          stands={stands}
          selectedStandId={selectedStandId}
          onSelectStand={onSelectStand}
          disabled={isLoading}
        />
      ) : (
        <div className="booking-empty" role="status">
          No stands are available for this event.
        </div>
      )}
    </section>
  );
}
