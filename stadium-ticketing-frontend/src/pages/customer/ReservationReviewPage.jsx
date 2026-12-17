import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import BookingProgress from "../../components/booking/BookingProgress.jsx";
import ReservationConfirmationDialog from "../../components/booking/ReservationConfirmationDialog.jsx";
import ReservationCountdown from "../../components/booking/ReservationCountdown.jsx";
import ReservationDetails from "../../components/booking/ReservationDetails.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getMatchPrices, getPublishedMatch } from "../../services/matches.js";
import { getCustomerPayments } from "../../services/payments.js";
import { cancelReservation, getReservation } from "../../services/reservations.js";
import { getMatchSeatMap } from "../../services/seats.js";
import { getCustomerTickets } from "../../services/tickets.js";
import {
  getBookingErrorMessage,
  isActiveReservationHold,
  isReservationCancellable,
} from "../../utils/booking.js";
import {
  findExistingReservationPayment,
  findTicketForReservation,
  isValidPaymentResponse,
} from "../../utils/checkout.js";
import { toTicketListItem } from "../../utils/tickets.js";

function isValidReservation(reservation, reservationId) {
  return (
    reservation &&
    String(reservation.id) === String(reservationId) &&
    Number.isSafeInteger(Number(reservation.matchId)) &&
    Number(reservation.matchId) > 0 &&
    Number.isSafeInteger(Number(reservation.seatId)) &&
    Number(reservation.seatId) > 0 &&
    typeof reservation.status === "string"
  );
}

function matchingRouteData(location, reservation) {
  const route = location.state;
  if (
    !reservation ||
    !route ||
    String(route.reservation?.id) !== String(reservation.id) ||
    String(route.reservation?.seatId) !== String(reservation.seatId)
  ) {
    return null;
  }
  return route;
}

export default function ReservationReviewPage() {
  const { reservationId } = useParams();
  const location = useLocation();
  const [reservation, setReservation] = useState(null);
  const [match, setMatch] = useState(null);
  const [seatDetails, setSeatDetails] = useState(null);
  const [prices, setPrices] = useState([]);
  const [payment, setPayment] = useState(null);
  const [paymentLookupState, setPaymentLookupState] = useState("loading");
  const [ticket, setTicket] = useState(null);
  const [ticketLookupState, setTicketLookupState] = useState("loading");
  const [loading, setLoading] = useState(true);
  const [loadingError, setLoadingError] = useState(null);
  const [cancelError, setCancelError] = useState("");
  const [cancelRefreshNote, setCancelRefreshNote] = useState("");
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [attempt, setAttempt] = useState(0);
  usePageTitle(reservation ? `Reservation ${reservation.reference}` : "Reservation review");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadingError(null);
    setReservation(null);
    setMatch(null);
    setSeatDetails(null);
    setPrices([]);
    setPayment(null);
    setPaymentLookupState("loading");
    setTicket(null);
    setTicketLookupState("loading");
    setCancelRefreshNote("");

    if (!/^\d+$/.test(reservationId || "")) {
      setLoadingError(new Error("This reservation link is not valid."));
      setLoading(false);
      return () => controller.abort();
    }

    async function loadReservation() {
      let fetched;
      try {
        fetched = await getReservation(reservationId, { signal: controller.signal });
        if (!isValidReservation(fetched, reservationId)) {
          throw new Error("The reservation service returned an unexpected response.");
        }
        if (controller.signal.aborted) return;
        setReservation(fetched);

        const route = matchingRouteData(location, fetched);
        const routeMatch =
          route?.match && String(route.match.id) === String(fetched.matchId)
            ? route.match
            : null;
        const routeSeat =
          route?.seat && String(route.seat.seatId) === String(fetched.seatId)
            ? {
                seat: route.seat,
                stand: route.stand || null,
                section: route.section || null,
              }
            : null;

        const [matchResult, layoutResult, pricesResult, paymentsResult, ticketsResult] = await Promise.allSettled([
          routeMatch
            ? Promise.resolve(routeMatch)
            : getPublishedMatch(fetched.matchId, { signal: controller.signal }),
          routeSeat
            ? Promise.resolve(null)
            : getMatchSeatMap(fetched.matchId, { signal: controller.signal }),
          getMatchPrices(fetched.matchId, { signal: controller.signal }),
          getCustomerPayments({ signal: controller.signal }),
          getCustomerTickets({ signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;

        if (matchResult.status === "fulfilled") setMatch(matchResult.value);

        let resolvedSeat = routeSeat;
        if (routeSeat) {
          setSeatDetails(routeSeat);
        } else if (layoutResult.status === "fulfilled" && Array.isArray(layoutResult.value)) {
          const entry = layoutResult.value.find(
            (item) => String(item.seatId) === String(fetched.seatId),
          );
          if (entry) {
            resolvedSeat = {
              seat: entry,
              stand: { standName: entry.standName },
              section: {
                sectionName: entry.sectionName,
                ticketClass: entry.ticketClass,
              },
            };
            setSeatDetails(resolvedSeat);
          }
        }

        if (pricesResult.status === "fulfilled" && Array.isArray(pricesResult.value)) {
          setPrices(pricesResult.value);
        }

        if (paymentsResult.status === "fulfilled" && Array.isArray(paymentsResult.value)) {
          const matchingPayment = findExistingReservationPayment(paymentsResult.value, fetched.id);
          if (matchingPayment && isValidPaymentResponse(matchingPayment, null, fetched.id)) {
            setPayment(matchingPayment);
          }
          setPaymentLookupState("ready");
        } else {
          setPaymentLookupState("unavailable");
        }

        if (ticketsResult.status === "fulfilled" && Array.isArray(ticketsResult.value)) {
          try {
            const tickets = ticketsResult.value.map(toTicketListItem);
            const seatCode = resolvedSeat?.seat?.seatCode;
            if (seatCode) {
              setTicket(findTicketForReservation(tickets, fetched.matchId, seatCode));
              setTicketLookupState("ready");
            } else {
              setTicketLookupState("unavailable");
            }
          } catch {
            setTicketLookupState("unavailable");
          }
        } else {
          setTicketLookupState("unavailable");
        }
      } catch (error) {
        if (!controller.signal.aborted) setLoadingError(error);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadReservation();
    return () => controller.abort();
  }, [attempt, location, reservationId]);

  const routePrice = useMemo(() => {
    const route = matchingRouteData(location, reservation);
    if (
      route?.price &&
      route.section?.ticketClass &&
      String(route.price.ticketClass).toLowerCase() ===
        String(route.section.ticketClass).toLowerCase()
    ) {
      return route.price;
    }
    return null;
  }, [location, reservation]);

  const matchedPrice = useMemo(() => {
    const ticketClass = seatDetails?.section?.ticketClass;
    if (!ticketClass) return routePrice;
    return prices.find(
      (price) =>
        String(price.ticketClass).trim().toLocaleLowerCase() ===
        String(ticketClass).trim().toLocaleLowerCase(),
    ) || routePrice;
  }, [prices, routePrice, seatDetails]);

  const hasActiveHold = isActiveReservationHold(reservation);
  const canCancel = isReservationCancellable(reservation);
  const reservationStatus = String(reservation?.status || "").toUpperCase();
  const reservationHeading = {
    HELD: "Your seat is held.",
    PAYMENT_PENDING: "Payment is pending.",
    CONFIRMED: "Your reservation is confirmed.",
    CANCELLED: "This reservation was cancelled.",
    EXPIRED: "This reservation has expired.",
  }[reservationStatus] || "Reservation details";
  const reservationDescription =
    reservationStatus === "HELD" || reservationStatus === "PAYMENT_PENDING"
      ? "Keep this page open to follow the hold expiry."
      : reservationStatus === "CANCELLED"
        ? "The reservation has been cancelled and the seat released."
        : reservationStatus === "EXPIRED"
          ? "The hold has expired; this seat may be available to other customers."
          : "View the latest details returned by the reservation service.";

  async function handleCancel() {
    if (!reservation || !canCancel || isCancelling) return;
    setCancelError("");
    setCancelRefreshNote("");
    setIsCancelling(true);
    try {
      const cancelled = await cancelReservation(reservation.id);
      if (!isValidReservation(cancelled, reservation.id) || String(cancelled.status).toUpperCase() !== "CANCELLED") {
        throw new Error("The cancellation service did not confirm that the reservation was cancelled.");
      }
      setReservation(cancelled);
      setCancelDialogOpen(false);
      try {
        const refreshed = await getReservation(reservation.id);
        if (!isValidReservation(refreshed, reservation.id) || String(refreshed.status).toUpperCase() !== "CANCELLED") {
          throw new Error("The refreshed reservation response was unexpected.");
        }
        setReservation(refreshed);
      } catch {
        setCancelRefreshNote("Cancellation was confirmed by the backend, but the latest reservation details could not be refreshed.");
      }
    } catch (error) {
      setCancelError(error?.message || getBookingErrorMessage(error, "We couldn't cancel this reservation. Please try again."));
    } finally {
      setIsCancelling(false);
    }
  }

  if (loading) {
    return (
      <div className="customer-page-wrap reservation-review-page">
        <LoadingSkeleton count={1} variant="detail" label="Loading reservation details" />
      </div>
    );
  }

  if (loadingError || !reservation) {
    return (
      <div className="customer-page-wrap reservation-review-page">
        <Link className="customer-back-link" to="/customer/matches"><ArrowLeft size={16} aria-hidden="true" /> All matches</Link>
        <ErrorState
          title={loadingError?.status === 404 ? "Reservation not found" : "We couldn't load your reservation"}
          message={loadingError?.message}
          onRetry={() => setAttempt((number) => number + 1)}
        />
      </div>
    );
  }

  return (
    <div className="reservation-review-page">
      <div className="customer-page-wrap reservation-review-page__wrap">
        <Link
          className="customer-back-link"
          to={match ? `/customer/matches/${match.id}` : "/customer/matches"}
          state={match ? { match } : undefined}
        >
          <ArrowLeft size={16} aria-hidden="true" /> Back to event
        </Link>

        <BookingProgress activeStep="review" />

        <header className="reservation-review-header">
          <span className="reservation-review-header__icon"><ShieldCheck size={23} aria-hidden="true" /></span>
          <div>
            <p className="customer-eyebrow">
              {reservationStatus === "HELD" ? "SEAT HOLD" : reservationStatus.replaceAll("_", " ")}
            </p>
            <h1>{reservationHeading}</h1>
            <p>Reservation reference <strong>{reservation.reference}</strong>. {reservationDescription}</p>
          </div>
        </header>

        <div className="reservation-review-layout">
          <div className="reservation-review-main">
            <ReservationCountdown
              expiresAt={reservation.expiresAt}
              active={["HELD", "PAYMENT_PENDING"].includes(String(reservation.status).toUpperCase())}
            />
            <ReservationDetails
              reservation={reservation}
              match={match}
              seat={seatDetails?.seat}
              stand={seatDetails?.stand}
              section={seatDetails?.section}
              currency={matchedPrice?.currency || "KES"}
            />
            <section className="reservation-associated-records" aria-label="Related booking records">
              <div>
                <p className="customer-eyebrow">PAYMENT</p>
                {payment ? (
                  <Link to={`/customer/payment-status/${encodeURIComponent(payment.id)}`}>
                    <strong className={`payment-status-pill payment-status-pill--${String(payment.status).toLowerCase()}`}>
                      {String(payment.status).replaceAll("_", " ")}
                    </strong>
                    <span>Check payment status</span>
                  </Link>
                ) : (
                  <p>{paymentLookupState === "loading" ? "Checking payment history…" : paymentLookupState === "unavailable" ? "Payment status unavailable." : "No payment record was returned for this reservation."}</p>
                )}
              </div>
              <div>
                <p className="customer-eyebrow">ISSUED TICKET</p>
                {ticket ? (
                  <Link to={`/customer/tickets/${encodeURIComponent(ticket.id)}`}>
                    <strong>{ticket.ticketNumber}</strong>
                    <span>View ticket details</span>
                  </Link>
                ) : (
                  <p>{ticketLookupState === "loading" ? "Checking issued tickets…" : ticketLookupState === "unavailable" ? "A ticket could not be reliably matched to this reservation." : "No matching backend-issued ticket is available."}</p>
                )}
              </div>
            </section>
            {cancelRefreshNote && <p className="reservation-review__refresh-note" role="status">{cancelRefreshNote}</p>}
            {cancelError && (
              <div className="booking-feedback booking-feedback--error" role="alert">
                {cancelError}
              </div>
            )}
            {canCancel && (
              <button
                type="button"
                className="customer-button customer-button--secondary reservation-cancel-button"
                onClick={() => setCancelDialogOpen(true)}
              >
                Cancel reservation
              </button>
            )}
          </div>

          <aside className="reservation-next-step">
            <span className="reservation-next-step__number">NEXT STEP</span>
            <h2>Complete your booking</h2>
            <p>
              Review your ticket and payment contributions before requesting an M-Pesa payment. The hold expires at the time shown above.
            </p>
            {hasActiveHold && (
              <Link
                className="customer-button customer-button--teal customer-button--wide"
                to={`/customer/checkout/${reservation.id}`}
                state={{
                  reservation,
                  match,
                  stand: seatDetails?.stand,
                  section: seatDetails?.section,
                  seat: seatDetails?.seat,
                  price: matchedPrice,
                }}
              >
                Continue to checkout
              </Link>
            )}
            {!hasActiveHold && (
              <>
                <button type="button" className="customer-button customer-button--teal customer-button--wide" disabled>
                  Checkout unavailable
                </button>
                <small>This reservation is not an active seat hold. No payment request has been sent.</small>
              </>
            )}
            {hasActiveHold && <small>No payment request is sent until you submit checkout.</small>}
          </aside>
        </div>
      </div>

      <ReservationConfirmationDialog
        open={cancelDialogOpen}
        isSubmitting={isCancelling}
        onCancel={() => setCancelDialogOpen(false)}
        onConfirm={handleCancel}
      />
    </div>
  );
}
