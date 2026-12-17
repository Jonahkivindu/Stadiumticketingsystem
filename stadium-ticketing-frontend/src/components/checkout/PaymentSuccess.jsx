import { BadgeCheck, TicketCheck } from "lucide-react";
import { Link } from "react-router-dom";
import PaymentStatusPanel from "./PaymentStatusPanel.jsx";
import { formatMatchDate } from "../../utils/format.js";

export default function PaymentSuccess({
  payment,
  reservation,
  match,
  seatDetails,
  ticket,
  ticketError,
  onRefresh,
  refreshing,
}) {
  const hasMatchDate = match?.kickoffAt && Number.isFinite(Date.parse(match.kickoffAt));

  return (
    <section className="payment-state-card payment-state-card--success">
      <span className="payment-state-card__symbol"><BadgeCheck size={27} aria-hidden="true" /></span>
      <p className="customer-eyebrow">BACKEND CONFIRMED</p>
      <h1>Payment confirmed.</h1>
      <p className="payment-state-card__description">
        The payment status endpoint confirmed this transaction. Ticket issuance is checked separately.
      </p>
      <PaymentStatusPanel payment={payment} />
      <div className="payment-success-match">
        <div>
          <small>MATCH</small>
          <strong>{match?.title || `Match ${reservation?.matchId ?? payment.reservationId}`}</strong>
          <span>{hasMatchDate ? formatMatchDate(match.kickoffAt) : "Match date unavailable"}</span>
        </div>
        <div>
          <small>RESERVATION</small>
          <strong>{reservation?.reference || "Reference unavailable"}</strong>
        </div>
        <div>
          <small>SEAT</small>
          <strong>{seatDetails?.seat?.seatCode || `Seat ID ${reservation?.seatId ?? "unavailable"}`}</strong>
          <span>
            {[seatDetails?.stand?.standName, seatDetails?.section?.sectionName, seatDetails?.section?.ticketClass]
              .filter(Boolean)
              .join(" · ") || "Seat layout details unavailable"}
          </span>
        </div>
      </div>
      {ticket ? (
        <div className="ticket-issuance ticket-issuance--ready" role="status">
          <span><TicketCheck size={19} aria-hidden="true" /></span>
          <div>
            <small>TICKET ISSUED · {ticket.status}</small>
            <strong>{ticket.ticketNumber}</strong>
            <span>{ticket.seatCode}{ticket.ticketClass ? ` · ${ticket.ticketClass}` : ""}</span>
          </div>
          <Link className="customer-button customer-button--secondary" to="/customer/tickets">
            My Tickets
          </Link>
        </div>
      ) : (
        <div className="ticket-issuance ticket-issuance--processing" role="status">
          <span><TicketCheck size={19} aria-hidden="true" /></span>
          <div>
            <strong>Ticket issuance is not confirmed yet.</strong>
            <span>
              {ticketError || "The ticket is not visible in the customer ticket list yet. Refresh to check again. No ticket number or QR code has been assumed."}
            </span>
          </div>
          <button type="button" className="customer-button customer-button--secondary" onClick={onRefresh} disabled={refreshing}>
            {refreshing ? "Refreshing…" : "Refresh ticket status"}
          </button>
        </div>
      )}
      {reservation && (
        <Link className="customer-text-link payment-success__reservation" to={`/customer/reservations/${reservation.id}`}>
          View reservation
        </Link>
      )}
    </section>
  );
}
