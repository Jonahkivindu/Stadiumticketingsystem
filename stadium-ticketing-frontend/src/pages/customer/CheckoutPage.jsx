import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, LockKeyhole, ShieldCheck } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import CheckoutProgress from "../../components/checkout/CheckoutProgress.jsx";
import CheckoutOrderSummary from "../../components/checkout/CheckoutOrderSummary.jsx";
import LoyaltyRedemption from "../../components/checkout/LoyaltyRedemption.jsx";
import MpesaPaymentForm from "../../components/checkout/MpesaPaymentForm.jsx";
import PaymentBreakdown from "../../components/checkout/PaymentBreakdown.jsx";
import PaymentConfirmationDialog from "../../components/checkout/PaymentConfirmationDialog.jsx";
import PaymentMethodSelector from "../../components/checkout/PaymentMethodSelector.jsx";
import WalletContribution from "../../components/checkout/WalletContribution.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getPublishedMatch } from "../../services/matches.js";
import {
  checkoutReservation,
  getCustomerPayments,
} from "../../services/payments.js";
import { getReservation } from "../../services/reservations.js";
import { getMatchSeatMap } from "../../services/seats.js";
import { getCustomerLoyaltySummary } from "../../services/loyalty.js";
import { getCustomerWalletSummary } from "../../services/wallet.js";
import {
  buildCheckoutRequest,
  findExistingReservationPayment,
  formatCheckoutCents,
  getCheckoutContributionQuote,
  getMaximumPointsForAmount,
  getPaymentErrorMessage,
  isValidKenyanPhoneNumber,
  isValidPaymentResponse,
  toMoneyCents,
} from "../../utils/checkout.js";
import { isActiveReservationHold } from "../../utils/booking.js";

function isValidReservation(reservation, reservationId) {
  return (
    reservation &&
    String(reservation.id) === String(reservationId) &&
    Number.isSafeInteger(Number(reservation.matchId)) &&
    Number(reservation.matchId) > 0 &&
    Number.isSafeInteger(Number(reservation.seatId)) &&
    Number(reservation.seatId) > 0 &&
    typeof reservation.status === "string" &&
    toMoneyCents(reservation.finalPrice) != null &&
    typeof reservation.expiresAt === "string" &&
    Number.isFinite(Date.parse(reservation.expiresAt))
  );
}

function getMatchingRouteData(location, reservation) {
  const route = location.state;
  if (
    !route ||
    String(route.reservation?.id) !== String(reservation.id) ||
    String(route.reservation?.seatId) !== String(reservation.seatId)
  ) {
    return null;
  }
  return route;
}

function formatCents(cents) {
  return (cents / 100).toFixed(2);
}

function isValidLoyaltySummary(summary) {
  return (
    summary &&
    summary.availablePoints != null &&
    Number.isSafeInteger(Number(summary.availablePoints)) &&
    Number(summary.availablePoints) >= 0 &&
    toMoneyCents(summary.estimatedValueKes) != null
  );
}

function isValidWalletSummary(summary) {
  return (
    summary &&
    toMoneyCents(summary.availableCredits) != null &&
    Number(summary.availableCredits) >= 0
  );
}

export default function CheckoutPage() {
  const { reservationId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [reservation, setReservation] = useState(null);
  const [match, setMatch] = useState(null);
  const [seatDetails, setSeatDetails] = useState(null);
  const [currency, setCurrency] = useState("KES");
  const [loyaltySummary, setLoyaltySummary] = useState(null);
  const [walletSummary, setWalletSummary] = useState(null);
  const [loyaltyError, setLoyaltyError] = useState("");
  const [walletError, setWalletError] = useState("");
  const [paymentHistoryReady, setPaymentHistoryReady] = useState(false);
  const [paymentHistoryError, setPaymentHistoryError] = useState("");
  const [existingPayment, setExistingPayment] = useState(null);
  const [existingPaymentError, setExistingPaymentError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [selectedMethod, setSelectedMethod] = useState("MPESA");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [pointsToRedeem, setPointsToRedeem] = useState("0");
  const [walletAmount, setWalletAmount] = useState("0.00");
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionUncertain, setSubmissionUncertain] = useState(false);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [pendingRequest, setPendingRequest] = useState(null);
  const submitLock = useRef(false);
  const priceCents = toMoneyCents(reservation?.finalPrice);
  const quote = useMemo(
    () =>
      getCheckoutContributionQuote({
        ticketAmount: reservation?.finalPrice,
        pointsToRedeem,
        loyaltySummary,
        walletAmount,
        walletSummary,
      }),
    [loyaltySummary, pointsToRedeem, reservation?.finalPrice, walletAmount, walletSummary],
  );

  usePageTitle(reservation ? `Checkout · ${reservation.reference}` : "Checkout");

  useEffect(() => {
    const timerId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timerId);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    setReservation(null);
    setMatch(null);
    setSeatDetails(null);
    setLoyaltySummary(null);
    setWalletSummary(null);
    setLoyaltyError("");
    setWalletError("");
    setPaymentHistoryReady(false);
    setPaymentHistoryError("");
    setExistingPayment(null);
    setExistingPaymentError("");
    setFormError("");
    setSubmissionUncertain(false);
    setCurrency("KES");

    if (!/^\d+$/.test(reservationId || "")) {
      setLoadError(new Error("This reservation link is not valid."));
      setLoading(false);
      return () => controller.abort();
    }

    async function loadCheckout() {
      const [reservationResult, paymentsResult, loyaltyResult, walletResult] =
        await Promise.allSettled([
          getReservation(reservationId, { signal: controller.signal }),
          getCustomerPayments({ signal: controller.signal }),
          getCustomerLoyaltySummary({ signal: controller.signal }),
          getCustomerWalletSummary({ signal: controller.signal }),
        ]);
      if (controller.signal.aborted) return;

      if (
        reservationResult.status !== "fulfilled" ||
        !isValidReservation(reservationResult.value, reservationId)
      ) {
        setLoadError(
          reservationResult.status === "rejected"
            ? reservationResult.reason
            : new Error("The reservation service returned an unexpected response."),
        );
        setLoading(false);
        return;
      }

      const fetchedReservation = reservationResult.value;
      setReservation(fetchedReservation);

      if (paymentsResult.status === "fulfilled" && Array.isArray(paymentsResult.value)) {
        setPaymentHistoryReady(true);
        const foundPayment = findExistingReservationPayment(
          paymentsResult.value,
          fetchedReservation.id,
        );
        if (
          foundPayment &&
          isValidPaymentResponse(foundPayment, null, fetchedReservation.id)
        ) {
          setExistingPayment(foundPayment);
        } else if (foundPayment) {
          setExistingPaymentError(
            "An existing payment record for this reservation could not be verified. Checkout is blocked to prevent a duplicate charge.",
          );
        }
      } else {
        setPaymentHistoryError(
          paymentsResult.status === "rejected"
            ? getPaymentErrorMessage(paymentsResult.reason)
            : "The customer payment history returned an unexpected response. Checkout is blocked to prevent a duplicate payment.",
        );
      }

      if (loyaltyResult.status === "fulfilled" && isValidLoyaltySummary(loyaltyResult.value)) {
        setLoyaltySummary(loyaltyResult.value);
      } else {
        setLoyaltyError(
          loyaltyResult.status === "rejected"
            ? getPaymentErrorMessage(loyaltyResult.reason)
            : "The customer loyalty summary returned an unexpected response.",
        );
      }

      if (walletResult.status === "fulfilled" && isValidWalletSummary(walletResult.value)) {
        setWalletSummary(walletResult.value);
      } else {
        setWalletError(
          walletResult.status === "rejected"
            ? getPaymentErrorMessage(walletResult.reason)
            : "The customer wallet summary returned an unexpected response.",
        );
      }

      const route = getMatchingRouteData(location, fetchedReservation);
      const routeMatch =
        route?.match && String(route.match.id) === String(fetchedReservation.matchId)
          ? route.match
          : null;
      const routeSeat =
        route?.seat && String(route.seat.seatId) === String(fetchedReservation.seatId)
          ? {
              seat: route.seat,
              stand: route.stand || null,
              section: route.section || null,
            }
          : null;
      if (route?.price?.currency) setCurrency(route.price.currency);

      const [matchResult, layoutResult] = await Promise.allSettled([
        routeMatch
          ? Promise.resolve(routeMatch)
          : getPublishedMatch(fetchedReservation.matchId, { signal: controller.signal }),
        routeSeat
          ? Promise.resolve(null)
          : getMatchSeatMap(fetchedReservation.matchId, { signal: controller.signal }),
      ]);
      if (controller.signal.aborted) return;

      if (matchResult.status === "fulfilled") setMatch(matchResult.value);
      if (routeSeat) {
        setSeatDetails(routeSeat);
      } else if (layoutResult.status === "fulfilled" && Array.isArray(layoutResult.value)) {
        const seat = layoutResult.value.find(
          (item) => String(item.seatId) === String(fetchedReservation.seatId),
        );
        if (seat) {
          setSeatDetails({
            seat,
            stand: { standName: seat.standName },
            section: {
              sectionName: seat.sectionName,
              ticketClass: seat.ticketClass,
            },
          });
        }
      }

      setLoading(false);
    }

    loadCheckout().catch((error) => {
      if (!controller.signal.aborted) {
        setLoadError(error);
        setLoading(false);
      }
    });

    return () => controller.abort();
  }, [loadAttempt, location, reservationId]);

  const activeHold = isActiveReservationHold(reservation, now);
  const maximumPoints = getMaximumPointsForAmount(loyaltySummary, priceCents);
  const availableWalletCents = toMoneyCents(walletSummary?.availableCredits) ?? 0;
  const maximumWalletCents = Math.min(availableWalletCents, priceCents ?? 0);
  const showLoyalty = ["LOYALTY_POINTS", "COMBINED"].includes(selectedMethod);
  const showWallet = ["TICKET_WALLET", "COMBINED"].includes(selectedMethod);
  const canSubmit =
    activeHold &&
    paymentHistoryReady &&
    !paymentHistoryError &&
    !existingPayment &&
    !existingPaymentError &&
    !submissionUncertain &&
    !isSubmitting &&
    quote.valid &&
    isValidKenyanPhoneNumber(phoneNumber);
  const cancelConfirmation = useCallback(() => {
    setConfirmationOpen(false);
    setPendingRequest(null);
  }, []);

  function getPaymentRouteState() {
    return {
      reservation,
      match,
      seat: seatDetails?.seat || null,
      stand: seatDetails?.stand || null,
      section: seatDetails?.section || null,
    };
  }

  function continueToPaymentStatus(payment) {
    navigate(`/customer/payment-status/${payment.id}`, {
      state: getPaymentRouteState(),
    });
  }

  function selectPaymentMethod(method) {
    setSelectedMethod(method);
    setFormError("");
    if (method === "MPESA") {
      setPointsToRedeem("0");
      setWalletAmount("0.00");
      return;
    }
    if (method === "LOYALTY_POINTS") {
      setPointsToRedeem(String(maximumPoints));
      setWalletAmount("0.00");
      return;
    }
    if (method === "TICKET_WALLET") {
      setPointsToRedeem("0");
      setWalletAmount(formatCents(maximumWalletCents));
      return;
    }
    if (method === "COMBINED") {
      const walletCents = Math.min(availableWalletCents, priceCents ?? 0);
      setWalletAmount(formatCents(walletCents));
      const pointsForRemainder = getMaximumPointsForAmount(
        loyaltySummary,
        Math.max(0, (priceCents ?? 0) - walletCents),
      );
      setPointsToRedeem(String(pointsForRemainder));
    }
  }

  async function lookupPaymentAfterUncertainResult() {
    setCheckingPayment(true);
    setFormError("");
    try {
      const payments = await getCustomerPayments();
      if (!Array.isArray(payments)) {
        throw new Error("The customer payment history returned an unexpected response.");
      }
      const found = findExistingReservationPayment(payments, reservation.id);
      if (found && isValidPaymentResponse(found, null, reservation.id)) {
        continueToPaymentStatus(found);
        return;
      }
      if (found) {
        setFormError(
          "A payment record exists for this reservation, but its details could not be verified. Checkout remains blocked to prevent a duplicate payment.",
        );
        return;
      }
      setFormError(
        "No matching payment is visible yet. The earlier request may still be processing, so checkout remains blocked. Check again later or contact support with your reservation reference.",
      );
    } catch (error) {
      setFormError(
        `Payment outcome is still uncertain. ${getPaymentErrorMessage(error)} Do not submit a second request.`,
      );
    } finally {
      setCheckingPayment(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSubmit || submitLock.current) return;
    setFormError("");
    if (!isActiveReservationHold(reservation, Date.now())) {
      setNow(Date.now());
      setFormError("This reservation hold has expired. No payment request was sent.");
      return;
    }

    let request;
    try {
      request = buildCheckoutRequest({
        phoneNumber,
        pointsToRedeem,
        walletCents: toMoneyCents(walletAmount),
      });
    } catch (validationError) {
      setFormError(validationError.message);
      return;
    }

    setPendingRequest(request);
    setConfirmationOpen(true);
  }

  async function handleConfirmPayment() {
    if (!pendingRequest || submitLock.current) return;
    if (!isActiveReservationHold(reservation, Date.now())) {
      setConfirmationOpen(false);
      setNow(Date.now());
      setFormError("This reservation hold has expired. No payment request was sent.");
      setPendingRequest(null);
      return;
    }
    if (!canSubmit) {
      setConfirmationOpen(false);
      setPendingRequest(null);
      setFormError("Checkout details are no longer valid. Review the balances and payment amount before continuing.");
      return;
    }
    setConfirmationOpen(false);

    submitLock.current = true;
    setIsSubmitting(true);
    try {
      const payment = await checkoutReservation(reservation.id, pendingRequest);
      if (!isValidPaymentResponse(payment, null, reservation.id)) {
        throw new Error("The checkout service returned an unexpected payment response.");
      }
      continueToPaymentStatus(payment);
    } catch (error) {
      if (error?.code === "RESERVATION_EXPIRED") {
        setReservation((current) => current ? { ...current, status: "EXPIRED" } : current);
        setFormError(getPaymentErrorMessage(error));
      } else if (error?.status == null || error.status >= 500 || error.status === 409) {
        setSubmissionUncertain(true);
        setFormError(
          "We could not confirm whether the payment request was created. Checking your payment history before allowing another attempt.",
        );
        await lookupPaymentAfterUncertainResult();
      } else {
        setFormError(getPaymentErrorMessage(error));
      }
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
      setPendingRequest(null);
    }
  }

  if (loading) {
    return (
      <div className="customer-page-wrap checkout-page">
        <LoadingSkeleton count={1} variant="detail" label="Loading secure checkout" />
      </div>
    );
  }

  if (loadError || !reservation) {
    return (
      <div className="customer-page-wrap checkout-page">
        <Link className="customer-back-link" to="/customer/matches">
          <ArrowLeft size={16} aria-hidden="true" /> All matches
        </Link>
        <ErrorState
          title={loadError?.status === 404 ? "Reservation not found" : "We couldn't load checkout"}
          message={getPaymentErrorMessage(loadError)}
          onRetry={() => setLoadAttempt((attempt) => attempt + 1)}
        />
      </div>
    );
  }

  return (
    <div className="checkout-page">
      <div className="customer-page-wrap checkout-page__wrap">
        <Link className="customer-back-link" to={`/customer/reservations/${reservation.id}`}>
          <ArrowLeft size={16} aria-hidden="true" /> Back to reservation
        </Link>
        <CheckoutProgress activeStep="checkout" />

        <header className="checkout-page__header">
          <div>
            <p className="customer-eyebrow">SECURE CHECKOUT</p>
            <h1>Complete your booking</h1>
            <p>Reservation {reservation.reference} · Your payment is confirmed only after the backend verifies it.</p>
          </div>
          <span className="checkout-page__secure"><LockKeyhole size={15} aria-hidden="true" /> Protected checkout</span>
        </header>

        {!activeHold && (
          <div className="checkout-blocked-notice" role="alert">
            <ShieldCheck size={18} aria-hidden="true" />
            <div>
              <strong>Payment cannot be started for this reservation.</strong>
              <span>
                {String(reservation.status).toUpperCase() === "EXPIRED"
                  ? "The backend reports this hold as expired."
                  : String(reservation.status).toUpperCase() === "HELD"
                    ? "The backend-provided hold expiry time has passed."
                  : String(reservation.status).toUpperCase() === "PAYMENT_PENDING"
                    ? "This reservation is already marked as payment pending. Check payment history before taking another action."
                    : `Current backend reservation status: ${String(reservation.status).replaceAll("_", " ")}.`}
              </span>
            </div>
          </div>
        )}

        {paymentHistoryError && (
          <div className="checkout-blocked-notice checkout-blocked-notice--error" role="alert">
            <ShieldCheck size={18} aria-hidden="true" />
            <div>
              <strong>Payment history could not be verified.</strong>
              <span>{paymentHistoryError} Checkout stays blocked to prevent duplicate payment.</span>
            </div>
            <button type="button" className="customer-button customer-button--secondary" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
              Retry
            </button>
          </div>
        )}

        {existingPaymentError && (
          <div className="checkout-blocked-notice checkout-blocked-notice--error" role="alert">
            <ShieldCheck size={18} aria-hidden="true" />
            <div><strong>Existing payment needs review.</strong><span>{existingPaymentError}</span></div>
          </div>
        )}

        {existingPayment && (
          <div className="checkout-blocked-notice" role="status">
            <ShieldCheck size={18} aria-hidden="true" />
            <div>
              <strong>A payment is already associated with this reservation.</strong>
              <span>Current status: {existingPayment.status.replaceAll("_", " ")}. No second checkout request will be sent.</span>
            </div>
            <button
              type="button"
              className="customer-button customer-button--secondary"
              onClick={() => continueToPaymentStatus(existingPayment)}
            >
              Check payment status
            </button>
          </div>
        )}

        {submissionUncertain && (
          <div className="checkout-blocked-notice checkout-blocked-notice--error" role="alert">
            <ShieldCheck size={18} aria-hidden="true" />
            <div>
              <strong>Do not submit another payment request.</strong>
              <span>{formError}</span>
            </div>
            <button
              type="button"
              className="customer-button customer-button--secondary"
              onClick={lookupPaymentAfterUncertainResult}
              disabled={checkingPayment}
            >
              {checkingPayment ? "Checking…" : "Check payment history"}
            </button>
          </div>
        )}

        <div className="checkout-layout">
          <form className="checkout-main" onSubmit={handleSubmit}>
            <PaymentMethodSelector
              selectedMethod={selectedMethod}
              onSelect={selectPaymentMethod}
              loyaltySummary={loyaltySummary}
              walletSummary={walletSummary}
              loyaltyError={loyaltyError}
              walletError={walletError}
            />

            {showLoyalty && (
              <LoyaltyRedemption
                summary={loyaltySummary}
                error={loyaltyError}
                ticketAmount={reservation.finalPrice}
                value={pointsToRedeem}
                onChange={(value) => {
                  setPointsToRedeem(value);
                  setFormError("");
                }}
                disabled={!loyaltySummary || isSubmitting || submissionUncertain}
              />
            )}

            {showWallet && (
              <WalletContribution
                summary={walletSummary}
                error={walletError}
                amount={walletAmount}
                maxAmount={formatCents(maximumWalletCents)}
                onChange={(value) => {
                  setWalletAmount(value);
                  setFormError("");
                }}
                disabled={!walletSummary || isSubmitting || submissionUncertain}
              />
            )}

            <MpesaPaymentForm
              phoneNumber={phoneNumber}
              onPhoneNumberChange={(value) => {
                setPhoneNumber(value);
                setFormError("");
              }}
              disabled={isSubmitting || submissionUncertain}
              error={submissionUncertain ? "" : formError}
              requiresMpesa={quote.valid && quote.mpesaCents > 0}
            />

            <PaymentBreakdown quote={quote} currency={currency} />

            <button
              type="submit"
              className="customer-button customer-button--teal customer-button--wide checkout-submit"
              disabled={!canSubmit || !activeHold || Boolean(existingPayment) || checkingPayment}
            >
              {isSubmitting ? "Sending secure payment request…" : "Review payment"}
            </button>
            <p className="checkout-submit__note">
              <LockKeyhole size={13} aria-hidden="true" />
              No M-Pesa prompt is sent until you submit. Never share your M-Pesa PIN.
            </p>
          </form>

          <CheckoutOrderSummary
            reservation={reservation}
            match={match}
            seat={seatDetails?.seat}
            stand={seatDetails?.stand}
            section={seatDetails?.section}
            currency={currency}
          />
        </div>

        {quote.valid && (
          <p className="checkout-estimate-note">
            {quote.loyaltyQuoteIsEstimated
              ? `Points and M-Pesa amounts shown are estimates. Backend-confirmed payment contributions are authoritative.`
              : `The M-Pesa amount is ${formatCheckoutCents(quote.mpesaCents, currency)}; backend confirmation is authoritative.`}
          </p>
        )}
      </div>
      <PaymentConfirmationDialog
        open={confirmationOpen}
        quote={quote}
        currency={currency}
        reference={reservation.reference}
        isSubmitting={isSubmitting}
        onCancel={cancelConfirmation}
        onConfirm={handleConfirmPayment}
      />
    </div>
  );
}
