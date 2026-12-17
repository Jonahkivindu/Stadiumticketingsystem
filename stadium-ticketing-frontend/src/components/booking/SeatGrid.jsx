import { Armchair } from "lucide-react";
import EmptyState from "../common/EmptyState.jsx";
import ErrorState from "../common/ErrorState.jsx";
import LoadingSkeleton from "../common/LoadingSkeleton.jsx";
import { groupSeatsByRow } from "../../utils/booking.js";
import SeatButton from "./SeatButton.jsx";
import SeatLegend from "./SeatLegend.jsx";

export default function SeatGrid({
  seats,
  selectedSeatId,
  onSelectSeat,
  isLoading,
  error,
  onRetry,
}) {
  const rows = groupSeatsByRow(seats);

  return (
    <section className="booking-section seat-selection" aria-labelledby="seat-grid-title">
      <div className="booking-section__heading">
        <div>
          <p className="customer-eyebrow">03 · SELECT A SEAT</p>
          <h2 id="seat-grid-title">Choose one available seat</h2>
          <p>Seat numbers, row labels and status reflect this section’s live inventory.</p>
        </div>
        <span className="booking-section__icon"><Armchair size={20} aria-hidden="true" /></span>
      </div>
      <SeatLegend />
      {isLoading ? (
        <LoadingSkeleton count={1} variant="seats" label="Loading seat availability" />
      ) : error ? (
        <ErrorState
          title="Seat availability could not be loaded"
          message={error}
          onRetry={onRetry}
        />
      ) : rows.length ? (
        <div className="seat-grid-scroll" aria-label="Seats arranged by actual row">
          <div className="seat-grid">
            {rows.map(({ row, seats: rowSeats }) => (
              <div className="seat-row" key={row} role="group" aria-label={`Row ${row}`}>
                <span className="seat-row__label" aria-hidden="true">{row}</span>
                <div className="seat-row__seats">
                  {rowSeats.map((seat) => (
                    <SeatButton
                      key={seat.seatId}
                      seat={seat}
                      selected={String(seat.seatId) === String(selectedSeatId)}
                      onSelect={onSelectSeat}
                      disabled={isLoading}
                    />
                  ))}
                </div>
                <span className="seat-row__label" aria-hidden="true">{row}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <EmptyState
          icon={Armchair}
          title="No seats are listed in this section"
          description="Try another section or check again later."
        />
      )}
    </section>
  );
}
