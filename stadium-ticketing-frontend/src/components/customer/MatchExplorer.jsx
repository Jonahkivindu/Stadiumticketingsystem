import { useMemo, useState } from "react";
import { ArrowRight, CalendarCheck2 } from "lucide-react";
import { Link } from "react-router-dom";
import EmptyState from "../common/EmptyState.jsx";
import ErrorState from "../common/ErrorState.jsx";
import LoadingSkeleton from "../common/LoadingSkeleton.jsx";
import MatchCard from "./MatchCard.jsx";
import MatchFilters from "./MatchFilters.jsx";
import { usePublishedMatches } from "../../hooks/usePublishedMatches.js";
import { getMatchSalesState } from "../../utils/matchSales.js";

function getNairobiDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export default function MatchExplorer({ home = false }) {
  const { matches, isLoading, error, retry } = usePublishedMatches();
  const [filters, setFilters] = useState({ query: "", date: "", status: "all" });

  const visibleMatches = useMemo(() => {
    const now = new Date();
    const upcoming = home
      ? matches.filter((match) => new Date(match.kickoffAt) > now)
      : matches;
    const query = filters.query.trim().toLocaleLowerCase();

    return upcoming.filter((match) => {
      const searchableText = [
        match.title,
        match.description,
        match.stadium?.name,
        match.stadium?.location,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase();
      const matchesQuery = !query || searchableText.includes(query);
      const matchesDate = !filters.date || getNairobiDate(match.kickoffAt) === filters.date;
      const matchesStatus =
        filters.status === "all" || getMatchSalesState(match, now) === filters.status;
      return matchesQuery && matchesDate && matchesStatus;
    });
  }, [filters, home, matches]);

  const displayedMatches = home ? visibleMatches.slice(0, 3) : visibleMatches;

  return (
    <section className={`match-explorer${home ? " match-explorer--home" : ""}`}>
      {!home && (
        <div className="customer-section-heading">
          <div>
            <p className="customer-eyebrow">THE FIXTURE LIST</p>
            <h1>Find your next match day</h1>
            <p>Browse published events at the stadium. Match and ticket details come from the live service.</p>
          </div>
          <span className="customer-section-heading__mark"><CalendarCheck2 size={21} /></span>
        </div>
      )}
      {home && (
        <div className="customer-section-heading customer-section-heading--home">
          <div>
            <p className="customer-eyebrow">THE FIXTURE LIST</p>
            <h2>Upcoming matches</h2>
            <p>Find the event that deserves a place in your calendar.</p>
          </div>
          <Link className="customer-text-link" to="/customer/matches">All matches <ArrowRight size={16} /></Link>
        </div>
      )}

      <MatchFilters value={filters} onChange={setFilters} />
      {isLoading ? (
        <LoadingSkeleton count={home ? 3 : 6} />
      ) : error ? (
        <ErrorState
          title="Match listings are temporarily unavailable"
          message={error.message}
          onRetry={retry}
        />
      ) : displayedMatches.length ? (
        <>
          <div className="match-results-count" aria-live="polite">
            {visibleMatches.length} {visibleMatches.length === 1 ? "event" : "events"}
            {filters.query || filters.date || filters.status !== "all" ? " match your filters" : " published"}
          </div>
          <div className="customer-match-grid">
            {displayedMatches.map((match) => <MatchCard key={match.id} match={match} />)}
          </div>
          {home && visibleMatches.length > displayedMatches.length && (
            <div className="match-explorer__more">
              <Link className="customer-button customer-button--secondary" to="/customer/matches">
                Explore all matches <ArrowRight size={16} />
              </Link>
            </div>
          )}
        </>
      ) : (
        <EmptyState
          icon={filters.query || filters.date || filters.status !== "all" ? undefined : CalendarCheck2}
          title={
            matches.length === 0
              ? "No upcoming matches yet"
              : "No events match those filters"
          }
          description={
            matches.length === 0
              ? "Published events will appear here when the stadium schedule is available."
              : "Try another search, date, or ticket-sales status."
          }
          action={
            matches.length > 0 && (filters.query || filters.date || filters.status !== "all") ? (
              <button
                className="customer-text-button"
                onClick={() => setFilters({ query: "", date: "", status: "all" })}
              >
                Clear filters
              </button>
            ) : null
          }
        />
      )}
    </section>
  );
}
