import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import CheckoutProgress from "../../components/checkout/CheckoutProgress.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import PaymentSuccess from "../../components/checkout/PaymentSuccess.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import usePaymentStatus from "../../hooks/usePaymentStatus.js";
import { getPublishedMatch } from "../../services/matches.js";
import { getReservation } from "../../services/reservations.js";
import { getMatchSeatMap } from "../../services/seats.js";
import { getCustomerTickets } from "../../services/tickets.js";
import {
  findTicketForReservation,
  getPaymentErrorMessage,
} from "../../utils/checkout.js";

function isReservationForPayment(reservation, payment) {
  return (
    reservation &&
    String(reservation.id) === String(payment.reservationId) &&
    Number.isSafeInteger(Number(reservation.matchId)) &&
    Number(reservation.matchId) > 0 &&
    Number.isSafeInteger(Number(reservation.seatId)) &&
    Number(reservation.seatId) > 0
  );
}

function matchingRouteSeat(location, reservation) {
  const seat = location.state?.seat;
  return seat && String(seat.seatId) === String(reservation.seatId) ? seat : null;
}

export default function PaymentSuccessPage() {
  const { paymentId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { payment, loading, refreshing, error, refresh } = usePaymentStatus(paymentId);
  const [reservation, setReservation] = useState(null);
  const [match, setMatch] = useState(null);
  const [seatDetails, setSeatDetails] = useState(null);
  const [ticket, setTicket] = useState(null);
  const [ticketError, setTicketError] = useState("");
  const [ticketLoading, setTicketLoading] = useState(true);
  const [ticketAttempt, setTicketAttempt] = useState(0);
  usePageTitle("Payment confirmation");

  useEffect(() => {
    if (!payment || payment.status === "SUCCESSFUL") return;
    navigate(`/customer/payment-status/${payment.id}`, {
      replace: true,
      state: location.state,
    });
  }, [location.state, navigate, payment]);

  useEffect(() => {
    if (!payment || payment.status !== "SUCCESSFUL") return undefined;
    const controller = new AbortController();
    setReservation(null);
    setMatch(null);
    setSeatDetails(null);
    setTicket(null);
    setTicketError("");
    setTicketLoading(true);

    async function loadTicketStatus() {
      try {
        const fetchedReservation = await getReservation(payment.reservationId, {
          signal: controller.signal,
        });
        if (!isReservationForPayment(fetchedReservation, payment)) {
          throw new Error("The reservation service returned an unexpected response.");
        }
        if (controller.signal.aborted) return;
        setReservation(fetchedReservation);

        const routeMatch =
          location.state?.match &&
          String(location.state.match.id) === String(fetchedReservation.matchId)
            ? location.state.match
            : null;
        const routeSeat = matchingRouteSeat(location, fetchedReservation);
        const routeSeatDetails = routeSeat
          ? {
              seat: routeSeat,
              stand: location.state?.stand || null,
              section: location.state?.section || null,
            }
          : null;

        const [matchResult, layoutResult, ticketResult] = await Promise.allSettled([
          routeMatch
            ? Promise.resolve(routeMatch)
            : getPublishedMatch(fetchedReservation.matchId, { signal: controller.signal }),
          routeSeat
            ? Promise.resolve(null)
            : getMatchSeatMap(fetchedReservation.matchId, { signal: controller.signal }),
          getCustomerTickets({ signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;

        if (matchResult.status === "fulfilled") setMatch(matchResult.value);

        const seat = routeSeat || (
          layoutResult.status === "fulfilled" && Array.isArray(layoutResult.value)
            ? layoutResult.value.find(
                (item) => String(item.seatId) === String(fetchedReservation.seatId),
              )
            : null
        );
        if (routeSeatDetails) {
          setSeatDetails(routeSeatDetails);
        } else if (seat) {
          setSeatDetails({
            seat,
            stand: { standName: seat.standName },
            section: {
              sectionName: seat.sectionName,
              ticketClass: seat.ticketClass,
            },
          });
        }
        if (ticketResult.status === "fulfilled" && Array.isArray(ticketResult.value) && seat?.seatCode) {
          const found = findTicketForReservation(
            ticketResult.value,
            fetchedReservation.matchId,
            seat.seatCode,
          );
          if (found) {
            const { id, ticketNumber, status, seatCode, ticketClass } = found;
            setTicket({ id, ticketNumber, status, seatCode, ticketClass });
          } else {
            setTicketError("The ticket service has not listed the seat yet. Refresh to check again.");
          }
        } else if (ticketResult.status === "rejected") {
          setTicketError("The customer ticket service could not be reached. Payment is confirmed; ticket status could not be checked.");
        } else {
          setTicketError("The reservation seat details are not currently available for matching against issued tickets.");
        }
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setTicketError(requestError.message || "Ticket issuance status could not be checked.");
        }
      } finally {
        if (!controller.signal.aborted) setTicketLoading(false);
      }
    }

    loadTicketStatus();
    return () => controller.abort();
  }, [location, payment, ticketAttempt]);

  if (loading) {
    return (
      <div className="customer-page-wrap checkout-page">
        <LoadingSkeleton count={1} variant="detail" label="Verifying payment status" />
      </div>
    );
  }

  if (error || !payment) {
    return (
      <div className="customer-page-wrap checkout-page">
        <Link className="customer-back-link" to="/customer/matches">Browse matches</Link>
        <ErrorState
          title="Payment confirmation could not be verified"
          message={getPaymentErrorMessage(error)}
          onRetry={refresh}
        />
      </div>
    );
  }

  if (payment.status !== "SUCCESSFUL") return null;

  return (
    <div className="checkout-page">
      <div className="customer-page-wrap checkout-page__wrap">
        <Link className="customer-back-link" to={`/customer/reservations/${payment.reservationId}`}>
          Back to reservation
        </Link>
        <CheckoutProgress activeStep="confirmation" />
        <PaymentSuccess
          payment={payment}
          reservation={reservation}
          match={match}
          seatDetails={seatDetails}
          ticket={ticket}
          ticketError={ticketError}
          onRefresh={() => {
            refresh();
            setTicketAttempt((attempt) => attempt + 1);
          }}
          refreshing={refreshing || ticketLoading}
        />
      </div>
    </div>
  );
}
