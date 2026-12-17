import { CalendarDays, Search } from "lucide-react";

export default function MatchFilters({ value, onChange }) {
  return (
    <form className="match-filters" role="search" onSubmit={(event) => event.preventDefault()}>
      <label className="match-filters__search">
        <Search size={18} aria-hidden="true" />
        <span className="visually-hidden">Search matches</span>
        <input
          type="search"
          value={value.query}
          onChange={(event) => onChange({ ...value, query: event.target.value })}
          placeholder="Search events"
        />
      </label>
      <label className="match-filters__date">
        <CalendarDays size={16} aria-hidden="true" />
        <span className="visually-hidden">Filter by date</span>
        <input
          type="date"
          value={value.date}
          onChange={(event) => onChange({ ...value, date: event.target.value })}
        />
      </label>
      <label className="match-filters__status">
        <span className="visually-hidden">Filter by ticket sales status</span>
        <select
          value={value.status}
          onChange={(event) => onChange({ ...value, status: event.target.value })}
        >
          <option value="all">All sale statuses</option>
          <option value="open">On sale</option>
          <option value="upcoming">Coming soon</option>
          <option value="closed">Sales closed</option>
        </select>
      </label>
    </form>
  );
}
