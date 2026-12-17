import { useEffect, useRef } from "react";

export default function ReservationConfirmationDialog({
  open,
  isSubmitting,
  onCancel,
  onConfirm,
}) {
  const cancelButtonRef = useRef(null);
  const confirmButtonRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    cancelButtonRef.current?.focus();
    function handleKeyDown(event) {
      if (event.key === "Escape" && !isSubmitting) onCancel();
      if (event.key === "Tab") {
        const first = cancelButtonRef.current;
        const last = confirmButtonRef.current;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, onCancel, open]);

  if (!open) return null;

  return (
    <div className="booking-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !isSubmitting) onCancel();
    }}>
      <section
        className="booking-confirmation-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-reservation-title"
        aria-describedby="cancel-reservation-description"
      >
        <span className="booking-confirmation-dialog__mark">?</span>
        <h2 id="cancel-reservation-title">Cancel this reservation?</h2>
        <p id="cancel-reservation-description">
          The stadium will release this seat and cancel the hold. This action cannot be undone.
        </p>
        <div className="booking-confirmation-dialog__actions">
          <button
            ref={cancelButtonRef}
            type="button"
            className="customer-button customer-button--secondary"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Keep reservation
          </button>
          <button
            ref={confirmButtonRef}
            type="button"
            className="customer-button customer-button--danger"
            onClick={onConfirm}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Cancelling…" : "Cancel reservation"}
          </button>
        </div>
      </section>
    </div>
  );
}
