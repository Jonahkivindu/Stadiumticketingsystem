import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Clock3, MapPin, Ticket } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import EmptyState from "../../components/common/EmptyState.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import PageHeader from "../../components/common/PageHeader.jsx";
import TicketClassCard from "../../components/customer/TicketClassCard.jsx";
import StadiumImage from "../../components/customer/StadiumImage.jsx";
import { getMatchAvailability, getMatchPrices, getPublishedMatch } from "../../services/matches.js";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { formatMatchDate } from "../../utils/format.js";
import { getMatchSalesState, getVenueLabel } from "../../utils/matchSales.js";

const salesLabels = {
  open: "Tickets on sale",
  upcoming: "Sales open soon",
  closed: "Sales closed",
};

function sortPrices(prices) {
  const order = ["VVIP", "VIP", "PREMIUM", "REGULAR"];
  return [...prices].sort((first, second) => {
    const firstIndex = order.indexOf(String(first.ticketClass).toUpperCase());
    const secondIndex = order.indexOf(String(second.ticketClass).toUpperCase());
    if (firstIndex < 0 && secondIndex < 0) return String(first.ticketClass).localeCompare(second.ticketClass);
    if (firstIndex < 0) return 1;
    if (secondIndex < 0) return -1;
    return firstIndex - secondIndex;
  });
}

export default function MatchDetailPage() {
  const { matchId } = useParams();
  const [match, setMatch] = useState(null);
  const [prices, setPrices] = useState([]);
  const [availability, setAvailability] = useState(null);
  const [pricingError, setPricingError] = useState(null);
  const [availabilityError, setAvailabilityError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  usePageTitle(match?.title || "Match details");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setMatch(null);
    setPrices([]);
    setAvailability(null);
    setPricingError(null);
    setAvailabilityError(null);

    if (!/^\d+$/.test(matchId || "")) {
      setError(new Error("This event link does not contain a valid match reference."));
      setLoading(false);
      return () => controller.abort();
    }

    async function loadMatch() {
      try {
        const event = await getPublishedMatch(matchId, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setMatch(event);
        setLoading(false);

        const priceRequest = getMatchPrices(matchId, { signal: controller.signal });
        const availabilityRequest =
          getMatchSalesState(event) === "open"
            ? getMatchAvailability(matchId, { signal: controller.signal })
            : Promise.resolve(null);
        const [priceResult, availabilityResult] = await Promise.allSettled([
          priceRequest,
          availabilityRequest,
        ]);
        if (controller.signal.aborted) return;

        if (priceResult.status === "fulfilled" && Array.isArray(priceResult.value)) {
          setPrices(sortPrices(priceResult.value));
        } else {
          setPricingError(
            priceResult.status === "rejected"
              ? priceResult.reason
              : new Error("The pricing service returned an unexpected response."),
          );
        }

        if (availabilityResult.status === "fulfilled") {
          setAvailability(availabilityResult.value);
        } else {
          setAvailabilityError(availabilityResult.reason);
        }
      } catch (requestError) {
        if (!controller.signal.aborted) setError(requestError);
      }
    }

    loadMatch();
    return () => controller.abort();
  }, [attempt, matchId]);

  if (loading) {
    return (
      <div className="customer-page-wrap customer-detail-loading">
        <LoadingSkeleton count={1} variant="detail" />
      </div>
    );
  }

  if (error || !match) {
    return (
      <div className="customer-page-wrap customer-detail-error">
        <Link className="customer-back-link" to="/customer/matches"><ArrowLeft size={16} /> All matches</Link>
        <ErrorState
          title={error?.status === 404 ? "This match is no longer available" : "We couldn't load this event"}
          message={error?.message}
          onRetry={() => setAttempt((number) => number + 1)}
        />
      </div>
    );
  }

  const saleState = getMatchSalesState(match);
  const ticketCount = availability?.available;
  const canChooseSeats =
    saleState === "open" && Number.isFinite(Number(ticketCount)) && Number(ticketCount) > 0;

  return (
    <div className="customer-event-page">
      <div className="customer-page-wrap">
        <Link className="customer-back-link" to="/customer/matches"><ArrowLeft size={16} /> Back to matches</Link>
      </div>

      <section className="event-hero">
        <StadiumImage
          index={match.id}
          alt="Stadium photography for this event"
          className="event-hero__image"
          loading="eager"
        />
        <div className="event-hero__overlay" />
        <div className="event-hero__content">
          <span className={`event-sale-badge event-sale-badge--${saleState}`}><i />{salesLabels[saleState]}</span>
          <p className="customer-eyebrow customer-eyebrow--light">EVENT · {String(match.id).padStart(3, "0")}</p>
          <h1>{match.title}</h1>
          <div className="event-hero__meta">
            <span><CalendarDays size={16} />{formatMatchDate(match.kickoffAt)}</span>
            <span><MapPin size={16} />{getVenueLabel(match)}</span>
          </div>
        </div>
        <span className="event-hero__vertical" aria-hidden="true">THE NEXT CHAPTER</span>
      </section>

      <div className="customer-page-wrap event-content">
        <div className="event-content__main">
          <section className="event-about">
            <PageHeader
              eyebrow="ABOUT THIS EVENT"
              title="Make it a day to remember"
              description={match.description || "The event organizer has not provided additional event information."}
            />
            <div className="event-facts">
              <div><span className="event-facts__icon"><Clock3 size={17} /></span><span><small>KICK-OFF</small><strong>{formatMatchDate(match.kickoffAt)}</strong></span></div>
              <div><span className="event-facts__icon"><MapPin size={17} /></span><span><small>VENUE</small><strong>{getVenueLabel(match)}</strong></span></div>
              <div><span className="event-facts__icon"><CalendarDays size={17} /></span><span><small>MATCH STATUS</small><strong>{match.matchStatus?.replaceAll("_", " ") || "Status unavailable"}</strong></span></div>
              <div><span className="event-facts__icon"><Ticket size={17} /></span><span><small>TICKET STATUS</small><strong>{salesLabels[saleState]}</strong></span></div>
            </div>
          </section>

          <section className="event-pricing">
            <div className="customer-section-heading customer-section-heading--compact">
              <div>
                <p className="customer-eyebrow">CHOOSE YOUR EXPERIENCE</p>
                <h2>Ticket classes</h2>
                <p>Prices shown are returned by the event pricing service. Seating is selected in the next booking step.</p>
              </div>
              <span className="event-pricing__count">{prices.length ? `${prices.length} classes` : "Event pricing"}</span>
            </div>

            {pricingError ? (
              <ErrorState
                title="Ticket prices are unavailable"
                message={pricingError.message}
                onRetry={() => setAttempt((number) => number + 1)}
              />
            ) : prices.length ? (
              <div className="ticket-class-grid">
                {prices.map((price) => (
                  <TicketClassCard
                    key={`${price.matchId}-${price.ticketClassId}`}
                    price={price}
                    available={availability?.available}
                    matchId={match.id}
                    match={match}
                    salesOpen={canChooseSeats}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Ticket}
                title="No ticket classes published yet"
                description="Pricing will appear here once it is available for this event."
              />
            )}
          </section>
        </div>

        <aside className="event-booking-panel">
          <div className="event-booking-panel__head">
            <span className="event-booking-panel__icon"><Ticket size={18} /></span>
            <div><small>YOUR MATCH DAY</small><strong>Ticket availability</strong></div>
          </div>
          <div className="event-booking-panel__availability">
            {availability ? (
              <>
                <strong>{Number(availability.available).toLocaleString()}</strong>
                <span>seats currently available</span>
                {availability.total != null && <small>of {Number(availability.total).toLocaleString()} total seats</small>}
              </>
            ) : availabilityError ? (
              <p>{availabilityError.status === 409
                ? "Ticket sales are not open for this event yet."
                : "Live availability could not be retrieved."}</p>
            ) : saleState !== "open" ? (
              <p>{saleState === "upcoming" ? "Ticket sales have not opened yet." : "Ticket sales are closed for this event."}</p>
            ) : (
              <p>Checking live availability…</p>
            )}
          </div>
          <div className="event-booking-panel__divider" />
          <p className="event-booking-panel__note">
            Seat availability is confirmed by the stadium system when a reservation is created.
          </p>
          {canChooseSeats ? (
            <Link
              className="customer-button customer-button--teal customer-button--wide"
              to={`/customer/matches/${match.id}/seats`}
              state={{ match }}
            >
              Choose a seat <ArrowRight size={16} />
            </Link>
          ) : (
            <button className="customer-button customer-button--teal customer-button--wide" disabled>
              {saleState === "upcoming"
                ? "Sales open soon"
                : saleState === "closed"
                  ? "Sales closed"
                  : availabilityError
                    ? "Availability unavailable"
                    : availability
                      ? "No seats available"
                      : "Checking availability"}
            </button>
          )}
          <Link className="event-booking-panel__back" to="/customer/matches">Explore other events</Link>
        </aside>
      </div>
    </div>
  );
}
