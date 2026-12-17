export const PAYMENT_STATUSES = Object.freeze([
  "INITIATED",
  "PENDING",
  "SUCCESSFUL",
  "FAILED",
  "CANCELLED",
]);

export const PAYMENT_METHODS = Object.freeze([
  "MPESA",
  "LOYALTY_POINTS",
  "TICKET_WALLET",
  "COMBINED",
]);

const kenyanMobilePattern = /^(?:\+?254|0)?[17]\d{8}$/;

const checkoutErrorMessages = {
  CUSTOMER_ALREADY_HAS_TICKET_FOR_MATCH:
    "Your account already has an active ticket or reservation for this match.",
  INSUFFICIENT_LOYALTY_POINTS:
    "Your available loyalty balance changed. Review the balance and try again.",
  INSUFFICIENT_WALLET_CREDITS:
    "The credit eligible for this match is lower than the amount requested. Review your contribution.",
  INVALID_CHECKOUT_AMOUNT:
    "The payment contributions exceed the amount due. Review the breakdown.",
  INVALID_MPESA_PHONE_NUMBER:
    "Enter a valid Kenyan mobile number, such as 0712345678 or +254712345678.",
  INVALID_WALLET_CONTRIBUTION:
    "Wallet contribution must be between zero and the amount payable.",
  LOYALTY_ACCOUNT_NOT_FOUND:
    "A loyalty account could not be found for this customer.",
  LOYALTY_POINTS_ALREADY_RESERVED:
    "Loyalty points are already reserved for this reservation.",
  LOYALTY_REDEMPTION_DISABLED:
    "Loyalty redemption is currently unavailable. Choose another payment method.",
  MAXIMUM_REDEMPTION_LIMIT_EXCEEDED:
    "The requested points exceed the redemption limit configured by the stadium.",
  MINIMUM_REDEMPTION_NOT_MET:
    "The requested points are below the minimum redemption set by the stadium.",
  MPESA_AMOUNT_MUST_BE_WHOLE_KES:
    "The remaining M-Pesa amount must be a whole number of Kenyan shillings. Adjust the contributions.",
  NOT_AUTHORIZED: "This reservation or payment is not available to your account.",
  PRICE_NOT_CONFIGURED: "A current ticket price is not available for this reservation.",
  RESERVATION_EXPIRED:
    "This reservation has expired or is no longer payable. No payment was started.",
  RESERVATION_NOT_FOUND: "This reservation could not be found.",
  TICKET_SALES_NOT_OPEN: "Ticket sales are not open for this match.",
  TICKET_WALLET_NOT_FOUND: "A ticket wallet could not be found for this customer.",
  WALLET_CREDITS_ALREADY_RESERVED:
    "Wallet credit is already reserved for this reservation.",
  ZERO_AMOUNT_CHECKOUT_NOT_SUPPORTED:
    "The stadium did not accept a zero-value payment. Review the contribution amounts.",
};

export function isValidKenyanPhoneNumber(value) {
  return kenyanMobilePattern.test(String(value || "").trim());
}

export function toMoneyCents(value) {
  if (value == null || String(value).trim() === "") return null;
  const text = String(value).trim();
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

function safeNonNegativeInteger(value) {
  const integer = Number(value);
  return Number.isSafeInteger(integer) && integer >= 0 ? integer : null;
}

export function getCheckoutContributionQuote({
  ticketAmount,
  pointsToRedeem = 0,
  loyaltySummary,
  walletAmount = "0.00",
  walletSummary,
}) {
  const ticketCents = toMoneyCents(ticketAmount);
  const points = safeNonNegativeInteger(pointsToRedeem);
  const walletCents = toMoneyCents(walletAmount);
  if (ticketCents == null || points == null || walletCents == null) {
    return { valid: false, error: "Enter valid payment contribution amounts." };
  }

  const availablePoints = safeNonNegativeInteger(loyaltySummary?.availablePoints);
  const estimatedLoyaltyCents = toMoneyCents(loyaltySummary?.estimatedValueKes);
  const availableWalletCents = toMoneyCents(walletSummary?.availableCredits);
  if (points > 0 && (availablePoints == null || estimatedLoyaltyCents == null)) {
    return { valid: false, error: "Your loyalty balance could not be verified." };
  }
  if (walletCents > 0 && availableWalletCents == null) {
    return { valid: false, error: "Your ticket wallet balance could not be verified." };
  }

  const loyaltyCents = points === 0 || availablePoints === 0
    ? 0
    : Number(
        (BigInt(points) * BigInt(estimatedLoyaltyCents) + BigInt(availablePoints) / 2n) /
          BigInt(availablePoints),
      );
  const walletLimitCents = Math.min(availableWalletCents ?? 0, ticketCents);
  const combinedContributions = loyaltyCents + walletCents;
  const mpesaCents = ticketCents - combinedContributions;

  if (availablePoints != null && points > availablePoints) {
    return { valid: false, error: "Points used cannot exceed your available loyalty balance." };
  }
  if (walletCents > walletLimitCents) {
    return {
      valid: false,
      error: `Wallet contribution cannot exceed ${formatCents(walletLimitCents)}.`,
    };
  }
  if (loyaltyCents > ticketCents) {
    return { valid: false, error: "Loyalty contribution cannot exceed the amount payable." };
  }
  if (mpesaCents < 0) {
    return { valid: false, error: "Payment contributions cannot exceed the amount payable." };
  }
  if (mpesaCents > 0 && mpesaCents % 100 !== 0) {
    return {
      valid: false,
      error: "The remaining M-Pesa amount must be a whole number of Kenyan shillings. Adjust the contributions.",
    };
  }

  return {
    valid: true,
    ticketCents,
    points,
    loyaltyCents,
    walletCents,
    walletLimitCents,
    mpesaCents,
    loyaltyUnitCents:
      availablePoints && estimatedLoyaltyCents != null
        ? estimatedLoyaltyCents / availablePoints
        : null,
    loyaltyQuoteIsEstimated: points > 0,
  };
}

export function getMaximumPointsForAmount(loyaltySummary, amountCents) {
  const availablePoints = safeNonNegativeInteger(loyaltySummary?.availablePoints);
  const estimatedValueCents = toMoneyCents(loyaltySummary?.estimatedValueKes);
  const amount = safeNonNegativeInteger(amountCents);
  if (
    availablePoints == null ||
    estimatedValueCents == null ||
    amount == null ||
    estimatedValueCents <= 0
  ) {
    return 0;
  }
  const pointsForAmount = Number(
    (BigInt(amount) * BigInt(availablePoints)) / BigInt(estimatedValueCents),
  );
  return Math.min(availablePoints, pointsForAmount);
}

function formatCents(cents) {
  return (cents / 100).toFixed(2);
}

export function buildCheckoutRequest({ phoneNumber, pointsToRedeem, walletCents }) {
  const phone = String(phoneNumber || "").trim();
  const points = safeNonNegativeInteger(pointsToRedeem);
  const wallet = safeNonNegativeInteger(walletCents);
  if (!isValidKenyanPhoneNumber(phone)) {
    throw new Error("Enter a valid Kenyan mobile number.");
  }
  if (points == null || wallet == null) {
    throw new Error("Payment contribution values must be valid non-negative amounts.");
  }
  return {
    phoneNumber: phone,
    pointsToRedeem: points,
    walletAmount: Number(formatCents(wallet)),
  };
}

export function getPaymentErrorMessage(error) {
  if (checkoutErrorMessages[error?.code]) return checkoutErrorMessages[error.code];
  if (error?.status === 401) return "Your session expired. Sign in again to check payment status.";
  if (error?.status === 403) return "This payment is not available to your account.";
  if (error?.status === 404) return "The reservation or payment could not be found.";
  if (error?.status === 409) {
    return "The reservation or available balance changed. Refresh the checkout before continuing.";
  }
  if (error?.status === 422) {
    return error.message || "The backend rejected the payment details. Review your entries.";
  }
  return error?.message || "The payment request could not be completed. Check the status before retrying.";
}

export function findExistingReservationPayment(payments, reservationId) {
  if (!Array.isArray(payments)) return null;
  return (
    payments
      .filter((payment) => String(payment?.reservationId) === String(reservationId))
      .sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt))[0] ||
    null
  );
}

export function isValidPaymentResponse(payment, paymentId = null, reservationId = null) {
  if (!payment) return false;
  if (!Number.isSafeInteger(Number(payment.id)) || Number(payment.id) <= 0) return false;
  if (paymentId != null && String(payment.id) !== String(paymentId)) return false;
  if (reservationId != null && payment.reservationId != null &&
      String(payment.reservationId) !== String(reservationId)) return false;
  if (!PAYMENT_STATUSES.includes(String(payment.status || "").toUpperCase())) return false;
  if (payment.amount == null || !Number.isFinite(Number(payment.amount))) return false;
  if (payment.method != null &&
      !PAYMENT_METHODS.includes(String(payment.method).toUpperCase())) return false;
  if (payment.reservationId != null &&
      (!Number.isSafeInteger(Number(payment.reservationId)) || Number(payment.reservationId) <= 0)) return false;
  return true;
}

export function isTerminalPaymentStatus(status) {
  return ["SUCCESSFUL", "FAILED", "CANCELLED"].includes(String(status || "").toUpperCase());
}

export function findTicketForReservation(tickets, matchId, seatCode) {
  if (!Array.isArray(tickets) || !seatCode) return null;
  return tickets.find(
    (ticket) =>
      String(ticket?.matchId) === String(matchId) &&
      String(ticket?.seatCode) === String(seatCode) &&
      typeof ticket?.status === "string" &&
      typeof ticket?.ticketNumber === "string" &&
      ticket.ticketNumber.length > 0,
  ) || null;
}

export function formatCheckoutCents(cents, currency = "KES") {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(cents) / 100);
}
