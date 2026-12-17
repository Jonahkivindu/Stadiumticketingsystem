import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Search, Ticket as TicketIcon } from "lucide-react";
import { Link } from "react-router-dom";
import EmptyState from "../../components/common/EmptyState.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import PageHeader from "../../components/common/PageHeader.jsx";
import TicketListItem from "../../components/tickets/TicketListItem.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getCustomerTickets } from "../../services/tickets.js";
import { getTicketGroup, toTicketListItem } from "../../utils/tickets.js";

const ticketFilters = [
  { id: "all", label: "All tickets" },
  { id: "valid", label: "Valid" },
  { id: "used", label: "Used" },
  { id: "unavailable", label: "Unavailable" },
];

export default function TicketListPage() {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  usePageTitle("My tickets");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getCustomerTickets({ signal: controller.signal })
      .then((response) => {
        if (!Array.isArray(response)) {
          throw new Error("The customer ticket service returned an unexpected response.");
        }
        const safeTickets = response.map(toTicketListItem);
        if (!controller.signal.aborted) setTickets(safeTickets);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [attempt]);

  const visibleTickets = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return tickets.filter((ticket) => {
      const matchesFilter = filter === "all" || getTicketGroup(ticket.status) === filter;
      const searchable = [
        ticket.ticketNumber,
        ticket.matchTitle,
        ticket.ticketClass,
        ticket.seatCode,
        ticket.stadium,
      ].filter(Boolean).join(" ").toLocaleLowerCase();
      return matchesFilter && (!query || searchable.includes(query));
    });
  }, [filter, search, tickets]);

  if (loading) {
    return (
      <div className="customer-page-wrap tickets-page">
        <LoadingSkeleton count={2} variant="detail" label="Loading your tickets" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="customer-page-wrap tickets-page">
        <PageHeader eyebrow="CUSTOMER ACCOUNT" title="My tickets" description="Tickets issued to your account." />
        <ErrorState
          title={error.status === 401 ? "Sign in to view your tickets" : "We couldn't load your tickets"}
          message={error.status === 403
            ? "This ticket list is only available to the signed-in customer."
            : error.message}
          onRetry={() => setAttempt((number) => number + 1)}
        />
      </div>
    );
  }

  return (
    <div className="customer-page-wrap tickets-page">
      <PageHeader
        eyebrow="YOUR MATCH-DAY PASSES"
        title="My tickets"
        description="Tickets and status are loaded from your customer account. Only backend-issued tickets appear here."
      />

      {tickets.length === 0 ? (
        <EmptyState
          icon={TicketIcon}
          title="No tickets have been issued yet"
          description="When a payment is confirmed and the backend issues a ticket, it will appear here."
          action={
            <Link className="customer-button customer-button--teal" to="/customer/matches">
              Explore matches <ArrowRight size={15} aria-hidden="true" />
            </Link>
          }
        />
      ) : (
        <>
          <div className="tickets-toolbar">
            <div className="tickets-filter" role="group" aria-label="Filter tickets by backend status">
              {ticketFilters.map((item) => {
                const count = item.id === "all"
                  ? tickets.length
                  : tickets.filter((ticket) => getTicketGroup(ticket.status) === item.id).length;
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
              <span className="visually-hidden">Search tickets</span>
              <input
                type="search"
                value={search}
                placeholder="Search event or ticket reference"
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
          </div>

          {visibleTickets.length > 0 ? (
            <div className="tickets-list" aria-live="polite">
              {visibleTickets.map((ticket) => (
                <TicketListItem key={ticket.id} ticket={ticket} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No matching tickets"
              description="Try another status filter or search term."
            />
          )}
          <p className="tickets-page__footnote">
            Your account ticket endpoint returns the full list; the backend does not provide pagination for this resource.
          </p>
        </>
      )}
    </div>
  );
}
