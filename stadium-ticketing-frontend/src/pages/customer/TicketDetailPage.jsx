import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CalendarDays, Download, MapPin, ShieldCheck, Ticket as TicketIcon } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Link, useParams } from "react-router-dom";
import ErrorState from "../../components/common/ErrorState.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import TicketStatusBadge from "../../components/tickets/TicketStatusBadge.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getTicket } from "../../services/tickets.js";
import { downloadTicketPdf } from "../../services/ticketDownloads.js";
import { triggerBlobDownload } from "../../utils/fileDownloads.js";
import { formatBookingCurrency } from "../../utils/booking.js";
import { formatMatchDate } from "../../utils/format.js";
import { isValidTicketDetail } from "../../utils/tickets.js";

function formatDate(value) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Not provided";
  return formatMatchDate(value);
}

function getTicketErrorMessage(error) {
  if (error?.status === 401) return "Your session has expired. Sign in again to view your ticket.";
  if (error?.status === 403) return "This ticket does not belong to the signed-in customer.";
  if (error?.status === 404) return "This ticket could not be found.";
  if (error?.status === 410) return "This ticket is no longer available for download.";
  return error?.message || "Please check your connection and try again.";
}

function getDownloadErrorMessage(error) {
  if (error?.status === 401) return "Your session has expired. Sign in again before downloading.";
  if (error?.status === 403) return "This ticket is not available to your account.";
  if (error?.status === 404) return "The ticket PDF could not be found.";
  if (error?.status === 410) return "The ticket PDF is no longer available.";
  if (error?.code === "INVALID_PDF_RESPONSE") {
    return "The ticket service did not return a PDF. No file was downloaded.";
  }
  return error?.message || "The ticket PDF could not be downloaded.";
}

function ticketLocation(ticket) {
  return [
    ticket.stand,
    ticket.section,
    ticket.row ? `Row ${ticket.row}` : null,
    ticket.seatNumber != null ? `Seat ${ticket.seatNumber}` : null,
    ticket.seatCode,
  ].filter(Boolean);
}

export default function TicketDetailPage() {
  const { ticketId } = useParams();
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const downloadLock = useRef(false);
  usePageTitle(ticket?.ticketNumber ? `Ticket ${ticket.ticketNumber}` : "Ticket details");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setTicket(null);
    if (!/^\d+$/.test(String(ticketId || ""))) {
      setError(new Error("This ticket link is not valid."));
      setLoading(false);
      return () => controller.abort();
    }

    getTicket(ticketId, { signal: controller.signal })
      .then((response) => {
        if (!isValidTicketDetail(response, ticketId)) {
          throw new Error("The ticket service returned an unexpected ticket response.");
        }
        if (!controller.signal.aborted) setTicket(response);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [attempt, ticketId]);

  async function handleDownload() {
    if (!ticket || downloading || downloadLock.current) return;
    downloadLock.current = true;
    setDownloading(true);
    setDownloadError("");
    try {
      const { blob, filename } = await downloadTicketPdf(ticket.id);
      triggerBlobDownload(blob, filename || `ticket-${ticket.ticketNumber}.pdf`);
    } catch (downloadFailure) {
      setDownloadError(getDownloadErrorMessage(downloadFailure));
    } finally {
      downloadLock.current = false;
      setDownloading(false);
    }
  }

  if (loading) {
    return (
      <div className="customer-page-wrap ticket-detail-page">
        <LoadingSkeleton count={1} variant="detail" label="Loading ticket details" />
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="customer-page-wrap ticket-detail-page">
        <Link className="customer-back-link" to="/customer/tickets"><ArrowLeft size={16} /> My tickets</Link>
        <ErrorState
          title={error?.status === 404 ? "Ticket not found" : "We couldn't load this ticket"}
          message={getTicketErrorMessage(error)}
          onRetry={() => setAttempt((number) => number + 1)}
        />
      </div>
    );
  }

  const hasQrToken = typeof ticket.qrToken === "string" && ticket.qrToken.trim().length > 0;
  const locationParts = ticketLocation(ticket);

  return (
    <div className="customer-page-wrap ticket-detail-page">
      <Link className="customer-back-link" to="/customer/tickets"><ArrowLeft size={16} aria-hidden="true" /> My tickets</Link>
      <header className="ticket-detail-heading">
        <div>
          <p className="customer-eyebrow">YOUR MATCH-DAY PASS</p>
          <h1>Ticket details</h1>
          <p>Ticket information and status returned for your authenticated account.</p>
        </div>
        <button
          type="button"
          className="customer-button customer-button--teal"
          onClick={handleDownload}
          disabled={downloading}
        >
          <Download size={16} aria-hidden="true" />
          {downloading ? "Preparing PDF…" : "Download official PDF"}
        </button>
      </header>

      {downloadError && <p className="ticket-download-error" role="alert">{downloadError}</p>}

      <section className="ticket-detail-layout" aria-label={`Ticket ${ticket.ticketNumber}`}>
        <article className="ticket-pass">
          <div className="ticket-pass__header">
            <span className="ticket-pass__brand"><TicketIcon size={17} aria-hidden="true" /> STADIUM</span>
            <TicketStatusBadge status={ticket.status} />
          </div>
          <div className="ticket-pass__body">
            <p className="customer-eyebrow">ADMIT ONE</p>
            <h2>{ticket.matchTitle || "Event details unavailable"}</h2>
            <div className="ticket-pass__event-meta">
              <span><CalendarDays size={15} aria-hidden="true" />{formatDate(ticket.kickoffAt)}</span>
              <span><MapPin size={15} aria-hidden="true" />{ticket.stadium || "Venue unavailable"}</span>
            </div>
          </div>
          <div className="ticket-pass__perforation" aria-hidden="true"><i /><span /><i /></div>
          <div className="ticket-pass__footer">
            <div>
              <small>TICKET REFERENCE</small>
              <strong>{ticket.ticketNumber}</strong>
            </div>
            <div>
              <small>CLASS</small>
              <strong>{ticket.ticketClass || "Not provided"}</strong>
            </div>
            <div>
              <small>SEAT</small>
              <strong>{locationParts.length ? locationParts.join(" · ") : "Location unavailable"}</strong>
            </div>
          </div>
        </article>

        <aside className="ticket-qr-panel" aria-label="Ticket QR code">
          {hasQrToken ? (
            <>
              <div className="ticket-qr-panel__code">
                <QRCodeSVG
                  value={ticket.qrToken}
                  size={196}
                  level="M"
                  marginSize={2}
                  title={`Backend-issued QR code for ticket ${ticket.ticketNumber}`}
                />
              </div>
              <h2>Ready for the gate</h2>
              <p>Present this backend-issued ticket code to a gate attendant. Keep it private.</p>
            </>
          ) : (
            <div className="ticket-qr-panel__unavailable" role="status">
              <ShieldCheck size={25} aria-hidden="true" />
              <h2>QR code unavailable</h2>
              <p>The ticket detail response did not include a QR payload. No code has been generated.</p>
            </div>
          )}
        </aside>
      </section>

      <section className="ticket-detail-info" aria-label="Ticket information">
        <div className="ticket-detail-info__heading">
          <div><p className="customer-eyebrow">TICKET RECORD</p><h2>Purchase and entry details</h2></div>
          <span>Values supplied by the ticket service</span>
        </div>
        <dl>
          <div><dt>Original price</dt><dd>{ticket.originalPrice == null ? "Not provided" : formatBookingCurrency(ticket.originalPrice)}</dd></div>
          <div><dt>Discount</dt><dd>{ticket.discountName || "No discount recorded"}{ticket.discountAmount != null ? ` · ${formatBookingCurrency(ticket.discountAmount)}` : ""}</dd></div>
          <div><dt>Final ticket price</dt><dd>{ticket.finalPrice == null ? "Not provided" : formatBookingCurrency(ticket.finalPrice)}</dd></div>
          <div><dt>Issued</dt><dd>{formatDate(ticket.issuedAt)}</dd></div>
          {ticket.scannedAt && <div><dt>Scanned</dt><dd>{formatDate(ticket.scannedAt)}</dd></div>}
        </dl>
        <p className="ticket-detail-info__note">
          Payment transaction details and separate entry-instruction fields are not included in the ticket response. Download the official PDF for the ticket document generated by the backend.
        </p>
      </section>
    </div>
  );
}
