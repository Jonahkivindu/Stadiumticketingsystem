import { useState } from "react";
import { ArrowLeft, CalendarDays, MapPin } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import BookingProgress from "../../components/booking/BookingProgress.jsx";
import BookingSummary from "../../components/booking/BookingSummary.jsx";
import DiscountEligibility from "../../components/booking/DiscountEligibility.jsx";
import SectionSelector from "../../components/booking/SectionSelector.jsx";
import SeatGrid from "../../components/booking/SeatGrid.jsx";
import StandSelector from "../../components/booking/StandSelector.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import useSeatSelection from "../../hooks/useSeatSelection.js";
import { createReservation } from "../../services/reservations.js";
import {
  buildReservationRequest,
  findTicketClassPrice,
  getBookingErrorMessage,
  getReservationReviewPath,
  isValidReservationConfirmation,
} from "../../utils/booking.js";
import { formatMatchDate } from "../../utils/format.js";
import { getVenueLabel } from "../../utils/matchSales.js";

export default function SeatSelectionPage() {
  const { matchId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const matchFromRoute = location.state?.match || null;
  const booking = useSeatSelection(matchId, matchFromRoute);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reservationError, setReservationError] = useState("");
  const [summaryExpanded, setSummaryExpanded] = useState(false);
  usePageTitle(booking.match?.title ? `Select seats · ${booking.match.title}` : "Select seats");

  const selectedPrice = findTicketClassPrice(
    booking.prices,
    booking.selectedSection?.ticketClass,
  );
  const canCreateReservation =
    booking.saleState === "open" &&
    Boolean(booking.selectedSeat) &&
    Boolean(selectedPrice) &&
    !booking.pricesLoading &&
    !booking.standsLoading &&
    !booking.sectionsLoading &&
    !booking.seatsLoading &&
    !booking.standsError &&
    !booking.sectionsError &&
    !booking.seatsError &&
    !booking.pricesError &&
    !isSubmitting;

  async function handleCreateReservation() {
    if (!canCreateReservation) return;
    setReservationError("");
    setIsSubmitting(true);

    try {
      const request = buildReservationRequest(matchId, booking.selectedSeat.seatId);
      const reservation = await createReservation(request);
      if (!isValidReservationConfirmation(reservation, matchId, request.seatId)) {
        throw new Error("The reservation service returned an incomplete confirmation.");
      }

      navigate(getReservationReviewPath(reservation), {
        state: {
          reservation,
          match: booking.match,
          stand: booking.selectedStand,
          section: booking.selectedSection,
          seat: booking.selectedSeat,
          price: selectedPrice,
        },
      });
    } catch (error) {
      setReservationError(getBookingErrorMessage(error));
      if (error?.code === "SEAT_NOT_AVAILABLE") booking.refreshInventory();
    } finally {
      setIsSubmitting(false);
    }
  }

  if (booking.matchLoading) {
    return (
      <div className="customer-page-wrap seat-selection-page">
        <LoadingSkeleton count={1} variant="detail" label="Loading event details" />
      </div>
    );
  }

  if (booking.matchError || !booking.match) {
    return (
      <div className="customer-page-wrap seat-selection-page">
        <Link className="customer-back-link" to="/customer/matches">
          <ArrowLeft size={16} aria-hidden="true" /> All matches
        </Link>
        <ErrorState
          title={booking.matchError?.status === 404 ? "This match is no longer available" : "We couldn't load this event"}
          message={booking.matchError?.message}
          onRetry={booking.retryMatch}
        />
      </div>
    );
  }

  if (booking.saleState !== "open") {
    return (
      <div className="customer-page-wrap seat-selection-page">
        <Link className="customer-back-link" to={`/customer/matches/${matchId}`} state={{ match: booking.match }}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to event
        </Link>
        <section className="booking-unavailable">
          <p className="customer-eyebrow">SEAT SELECTION</p>
          <h1>{booking.saleState === "upcoming" ? "Sales haven’t opened yet" : "Ticket sales are closed"}</h1>
          <p>
            Seat inventory is available only while sales are open for this match. Check the event page for current details.
          </p>
          <Link className="customer-button customer-button--teal" to={`/customer/matches/${matchId}`} state={{ match: booking.match }}>
            Return to event
          </Link>
        </section>
      </div>
    );
  }

  return (
    <div className="seat-selection-page">
      <div className="customer-page-wrap seat-selection-page__wrap">
        <Link className="customer-back-link" to={`/customer/matches/${matchId}`} state={{ match: booking.match }}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to event
        </Link>

        <BookingProgress activeStep="seats" />

        <header className="seat-selection-header">
          <div className="seat-selection-header__copy">
            <p className="customer-eyebrow">YOUR MATCH DAY STARTS HERE</p>
            <h1>Find your place in the stands.</h1>
            <p>Choose one real, available seat. Your seat is only held after the stadium confirms your reservation.</p>
          </div>
          <div className="seat-selection-header__match">
            <span><CalendarDays size={16} aria-hidden="true" />{formatMatchDate(booking.match.kickoffAt)}</span>
            <span><MapPin size={16} aria-hidden="true" />{getVenueLabel(booking.match)}</span>
            <strong>{booking.match.title}</strong>
          </div>
        </header>

        {booking.pricesError && (
          <ErrorState
            title="Ticket prices are unavailable"
            message={booking.pricesError.message}
            onRetry={booking.retryPrices}
          />
        )}

        {reservationError && (
          <div className="booking-feedback booking-feedback--error" role="alert">
            <span>{reservationError}</span>
            {reservationError.toLowerCase().includes("seat") && (
              <button type="button" onClick={booking.refreshInventory}>Refresh seat availability</button>
            )}
          </div>
        )}

        <div className="seat-selection-layout">
          <div className="seat-selection-workspace">
            <StandSelector
              stands={booking.stands}
              selectedStandId={booking.selectedStandId}
              onSelectStand={booking.selectStand}
              isLoading={booking.standsLoading}
              error={booking.standsError ? getBookingErrorMessage(booking.standsError) : null}
              onRetry={booking.retryStands}
            />

            {booking.selectedStand && (
              <SectionSelector
                sections={booking.sections}
                selectedSectionId={booking.selectedSectionId}
                prices={booking.prices}
                onSelectSection={booking.selectSection}
                isLoading={booking.sectionsLoading}
                error={booking.sectionsError ? getBookingErrorMessage(booking.sectionsError) : null}
                onRetry={booking.retrySections}
              />
            )}

            {booking.selectedSection && selectedPrice && (
              <DiscountEligibility
                matchId={matchId}
                ticketClassId={selectedPrice.ticketClassId}
              />
            )}

            {booking.selectedSection && (
              <SeatGrid
                seats={booking.seats}
                selectedSeatId={booking.selectedSeatId}
                onSelectSeat={booking.toggleSeat}
                isLoading={booking.seatsLoading}
                error={booking.seatsError ? getBookingErrorMessage(booking.seatsError) : null}
                onRetry={booking.retrySeats}
              />
            )}
          </div>

          <BookingSummary
            match={booking.match}
            stand={booking.selectedStand}
            section={booking.selectedSection}
            seat={booking.selectedSeat}
            price={selectedPrice}
            onContinue={handleCreateReservation}
            isDisabled={!canCreateReservation}
            isSubmitting={isSubmitting}
            expanded={summaryExpanded}
            onToggleExpanded={() => setSummaryExpanded((expanded) => !expanded)}
          />
        </div>
      </div>
    </div>
  );
}
