import { getTicketStatusLabel, getTicketStatusTone } from "../../utils/tickets.js";

export default function TicketStatusBadge({ status }) {
  const tone = getTicketStatusTone(status);
  return (
    <span className={`ticket-status ticket-status--${tone}`}>
      <i aria-hidden="true" />
      {getTicketStatusLabel(status)}
    </span>
  );
}
