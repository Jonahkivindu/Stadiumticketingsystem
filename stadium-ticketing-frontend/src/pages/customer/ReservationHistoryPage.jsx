import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { Link } from "react-router-dom";
import EmptyState from "../../components/common/EmptyState.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import PageHeader from "../../components/common/PageHeader.jsx";
import ReservationHistoryItem from "../../components/reservations/ReservationHistoryItem.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getPublishedMatch } from "../../services/matches.js";
import { getCustomerPayments } from "../../services/payments.js";
import { getCustomerReservations } from "../../services/reservations.js";
import { getMatchSeatMap } from "../../services/seats.js";
import { getCustomerTickets } from "../../services/tickets.js";
import {
  findExistingReservationPayment,
  findTicketForReservation,
  isValidPaymentResponse,
} from "../../utils/checkout.js";
import { getReservationGroup, isValidReservationRecord } from "../../utils/reservationViews.js";
import { toTicketListItem } from "../../utils/tickets.js";

const reservationFilters = [
  { id: "all", label: "All" },
  { id: "active", label: "Active holds" },
  { id: "confirmed", label: "Confirmed" },
  { id: "past", label: "Past" },
];

export default function ReservationHistoryPage() {
  const [reservations, setReservations] = useState([]);
  const [paymentsByReservation, setPaymentsByReservation] = useState({});
  const [ticketsByReservation, setTicketsByReservation] = useState({});
  const [matchesById, setMatchesById] = useState({});
  const [seatsByMatch, setSeatsByMatch] = useState({});
  const [paymentLookupError, setPaymentLookupError] = useState("");
  const [ticketLookupError, setTicketLookupError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  usePageTitle("Reservations");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setReservations([]);
    setPaymentsByReservation({});
    setTicketsByReservation({});
    setMatchesById({});
    setSeatsByMatch({});
    setPaymentLookupError("");
    setTicketLookupError("");

    async function loadReservations() {
      try {
        const response = await getCustomerReservations({ signal: controller.signal });
        if (!Array.isArray(response) || response.some((reservation) => !isValidReservationRecord(reservation))) {
          throw new Error("The customer reservation service returned an unexpected response.");
        }
        if (controller.signal.aborted) return;
        setReservations(response);
        setLoading(false);
        if (response.length === 0) return;

        const [paymentsResult, ticketsResult] = await Promise.allSettled([
          getCustomerPayments({ signal: controller.signal }),
          getCustomerTickets({ signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;

        let payments = [];
        if (paymentsResult.status === "fulfilled" && Array.isArray(paymentsResult.value)) {
          payments = paymentsResult.value;
          const byReservation = {};
          for (const reservation of response) {
            const payment = findExistingReservationPayment(payments, reservation.id);
            if (payment && isValidPaymentResponse(payment, null, reservation.id)) {
              byReservation[String(reservation.id)] = payment;
            }
          }
          setPaymentsByReservation(byReservation);
        } else {
          setPaymentLookupError(
            paymentsResult.status === "rejected"
              ? paymentsResult.reason?.message || "Payment status could not be loaded."
              : "The payment history returned an unexpected response.",
          );
        }

        let tickets = [];
        if (ticketsResult.status === "fulfilled" && Array.isArray(ticketsResult.value)) {
          try {
            tickets = ticketsResult.value.map(toTicketListItem);
          } catch (ticketError) {
            setTicketLookupError(ticketError.message || "Ticket associations could not be checked.");
          }
        } else {
          setTicketLookupError(
            ticketsResult.status === "rejected"
              ? ticketsResult.reason?.message || "Ticket history could not be loaded."
              : "The ticket history returned an unexpected response.",
          );
        }

        const matchIds = [...new Set(response.map((reservation) => String(reservation.matchId)))];
        const [matchResults, seatResults] = await Promise.all([
          Promise.allSettled(
            matchIds.map((matchId) => getPublishedMatch(matchId, { signal: controller.signal })),
          ),
          Promise.allSettled(
            matchIds.map((matchId) => getMatchSeatMap(matchId, { signal: controller.signal })),
          ),
        ]);
        if (controller.signal.aborted) return;

        const matchMap = {};
        const seatMap = {};
        matchResults.forEach((result, index) => {
          if (result.status === "fulfilled" && result.value) {
            matchMap[matchIds[index]] = result.value;
          }
        });
        seatResults.forEach((result, index) => {
          if (result.status === "fulfilled" && Array.isArray(result.value)) {
            seatMap[matchIds[index]] = result.value;
          }
        });
        setMatchesById(matchMap);
        setSeatsByMatch(seatMap);

        const associatedTickets = {};
        for (const reservation of response) {
          const seat = seatMap[String(reservation.matchId)]?.find(
            (item) => String(item.seatId) === String(reservation.seatId),
          );
          if (!seat?.seatCode) continue;
          const ticket = findTicketForReservation(tickets, reservation.matchId, seat.seatCode);
          if (ticket) associatedTickets[String(reservation.id)] = ticket;
        }
        setTicketsByReservation(associatedTickets);
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setError(requestError);
          setLoading(false);
        }
      }
    }

    loadReservations();
    return () => controller.abort();
  }, [attempt]);

  const visibleReservations = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return reservations.filter((reservation) => {
      const group = getReservationGroup(reservation.status);
      const matchesFilter = filter === "all" || group === filter;
      const match = matchesById[String(reservation.matchId)];
      const seat = seatsByMatch[String(reservation.matchId)]?.find(
        (item) => String(item.seatId) === String(reservation.seatId),
      );
      const searchable = [
        reservation.reference,
        reservation.status,
        match?.title,
        seat?.seatCode,
        seat?.sectionName,
      ].filter(Boolean).join(" ").toLocaleLowerCase();
      return matchesFilter && (!query || searchable.includes(query));
    });
  }, [filter, matchesById, reservations, search, seatsByMatch]);

  if (loading) {
    return (
      <div className="customer-page-wrap reservation-history-page">
        <LoadingSkeleton count={2} variant="detail" label="Loading your reservation history" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="customer-page-wrap reservation-history-page">
        <PageHeader eyebrow="CUSTOMER ACCOUNT" title="Reservations" description="Your reservation history from the backend." />
        <ErrorState
          title={error.status === 401 ? "Sign in to view reservations" : "We couldn't load your reservations"}
          message={error.status === 403
            ? "Reservation history is only available to the signed-in customer."
            : error.message}
          onRetry={() => setAttempt((number) => number + 1)}
        />
      </div>
    );
  }

  const hasOtherStatuses = reservations.some(
    (reservation) => getReservationGroup(reservation.status) === "other",
  );
  const filters = hasOtherStatuses
    ? [...reservationFilters, { id: "other", label: "Other status" }]
    : reservationFilters;

  return (
    <div className="customer-page-wrap reservation-history-page">
      <PageHeader
        eyebrow="YOUR BOOKING HISTORY"
        title="Reservations"
        description="Review seat holds and confirmed reservations. Statuses come from the reservation service."
      />

      {reservations.length === 0 ? (
        <EmptyState
          title="No reservations yet"
          description="When you hold a seat for a match, your reservation reference and status will appear here."
          action={
            <Link className="customer-button customer-button--teal" to="/customer/matches">
              Browse matches <ArrowRight size={15} aria-hidden="true" />
            </Link>
          }
        />
      ) : (
        <>
          {(paymentLookupError || ticketLookupError) && (
            <p className="reservation-history-page__notice" role="status">
              Some payment or ticket associations could not be checked. Reservation details remain available.
              <button type="button" onClick={() => setAttempt((number) => number + 1)}>Retry</button>
            </p>
          )}
          <div className="reservation-history-toolbar">
            <div className="tickets-filter" role="group" aria-label="Filter reservations by backend status">
              {filters.map((item) => {
                const count = item.id === "all"
                  ? reservations.length
                  : reservations.filter((reservation) => getReservationGroup(reservation.status) === item.id).length;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`tickets-filter__button${filter === item.id ? " tickets-filter__button--active" : ""}`}
                    aria-pressed={filter === item.id}
                    onClick={() => setFilter(item.id)}
                  >
                    {item.label}<span>{count}</span>
                  </button>
                );
              })}
            </div>
            <label className="tickets-search">
              <Search size={16} aria-hidden="true" />
              <span className="visually-hidden">Search reservations</span>
              <input
                type="search"
                value={search}
                placeholder="Search reference or event"
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
          </div>

          {visibleReservations.length > 0 ? (
            <div className="reservation-history-list" aria-live="polite">
              {visibleReservations.map((reservation) => (
                <ReservationHistoryItem
                  key={reservation.id}
                  reservation={reservation}
                  match={matchesById[String(reservation.matchId)]}
                  seat={seatsByMatch[String(reservation.matchId)]?.find(
                    (item) => String(item.seatId) === String(reservation.seatId),
                  )}
                  payment={paymentsByReservation[String(reservation.id)]}
                  paymentLookupError={paymentLookupError}
                  ticket={ticketsByReservation[String(reservation.id)]}
                  ticketLookupError={ticketLookupError}
                />
              ))}
            </div>
          ) : (
            <EmptyState title="No matching reservations" description="Try another status filter or search term." />
          )}
          <p className="reservation-history-page__footnote">
            The reservation response does not include a creation timestamp or payment status. Payment status is matched from your customer payment history; no date or status is inferred. The customer reservation endpoint returns the full list and does not provide pagination.
          </p>
        </>
      )}
    </div>
  );
}
