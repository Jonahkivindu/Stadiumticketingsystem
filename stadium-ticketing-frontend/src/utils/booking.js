export function createSeatSelectionState() {
  return {
    match: null,
    matchLoading: true,
    matchError: null,
    stands: [],
    standsLoading: false,
    standsError: null,
    selectedStandId: null,
    sections: [],
    sectionsLoading: false,
    sectionsError: null,
    selectedSectionId: null,
    seats: [],
    seatsLoading: false,
    seatsError: null,
    selectedSeatId: null,
    prices: [],
    pricesLoading: false,
    pricesError: null,
  };
}

function isAvailableSeat(seat) {
  return String(seat?.status || "").toUpperCase() === "AVAILABLE";
}

export function seatSelectionReducer(state, action) {
  switch (action.type) {
    case "match/loading":
      return { ...createSeatSelectionState(), matchLoading: true };
    case "match/loaded":
      return { ...state, match: action.match, matchLoading: false, matchError: null };
    case "match/failed":
      return { ...state, matchLoading: false, matchError: action.error };
    case "stands/loading":
      return {
        ...state,
        stands: [],
        standsLoading: true,
        standsError: null,
        selectedStandId: null,
        sections: [],
        sectionsLoading: false,
        sectionsError: null,
        selectedSectionId: null,
        seats: [],
        seatsLoading: false,
        seatsError: null,
        selectedSeatId: null,
      };
    case "stands/loaded": {
      const currentStandExists = action.stands.some(
        (stand) => String(stand.standId) === String(state.selectedStandId),
      );
      const selectedStandId = currentStandExists
        ? state.selectedStandId
        : action.stands[0]?.standId ?? null;
      const standChanged = String(selectedStandId) !== String(state.selectedStandId);
      return {
        ...state,
        stands: action.stands,
        standsLoading: false,
        standsError: null,
        selectedStandId,
        ...(standChanged
          ? {
              sections: [],
              selectedSectionId: null,
              seats: [],
              selectedSeatId: null,
            }
          : {}),
      };
    }
    case "stands/failed":
      return { ...state, standsLoading: false, standsError: action.error };
    case "stand/select":
      if (!state.stands.some((stand) => String(stand.standId) === String(action.standId))) {
        return state;
      }
      if (String(state.selectedStandId) === String(action.standId)) return state;
      return {
        ...state,
        selectedStandId: action.standId,
        sections: [],
        sectionsError: null,
        selectedSectionId: null,
        seats: [],
        seatsError: null,
        selectedSeatId: null,
      };
    case "sections/loading":
      return {
        ...state,
        sections: [],
        sectionsLoading: true,
        sectionsError: null,
        selectedSectionId: null,
        seats: [],
        seatsLoading: false,
        seatsError: null,
        selectedSeatId: null,
      };
    case "sections/loaded": {
      if (String(action.standId) !== String(state.selectedStandId)) return state;
      const sectionExists = action.sections.some(
        (section) => String(section.sectionId) === String(state.selectedSectionId),
      );
      const selectedSectionId = sectionExists
        ? state.selectedSectionId
        : action.sections[0]?.sectionId ?? null;
      const sectionChanged = String(selectedSectionId) !== String(state.selectedSectionId);
      return {
        ...state,
        sections: action.sections,
        sectionsLoading: false,
        sectionsError: null,
        selectedSectionId,
        ...(sectionChanged ? { seats: [], selectedSeatId: null } : {}),
      };
    }
    case "sections/failed":
      if (String(action.standId) !== String(state.selectedStandId)) return state;
      return { ...state, sectionsLoading: false, sectionsError: action.error };
    case "section/select":
      if (!state.sections.some((section) => String(section.sectionId) === String(action.sectionId))) {
        return state;
      }
      if (String(state.selectedSectionId) === String(action.sectionId)) return state;
      return {
        ...state,
        selectedSectionId: action.sectionId,
        seats: [],
        seatsError: null,
        selectedSeatId: null,
      };
    case "seats/loading":
      return {
        ...state,
        seats: [],
        seatsLoading: true,
        seatsError: null,
        selectedSeatId: null,
      };
    case "seats/loaded": {
      if (String(action.sectionId) !== String(state.selectedSectionId)) return state;
      return { ...state, seats: action.seats, seatsLoading: false, seatsError: null };
    }
    case "seats/failed":
      if (String(action.sectionId) !== String(state.selectedSectionId)) return state;
      return { ...state, seatsLoading: false, seatsError: action.error, selectedSeatId: null };
    case "seat/toggle": {
      const seat = state.seats.find((item) => String(item.seatId) === String(action.seatId));
      if (!isAvailableSeat(seat)) return state;
      return {
        ...state,
        selectedSeatId:
          String(state.selectedSeatId) === String(action.seatId) ? null : seat.seatId,
      };
    }
    case "seat/clear":
      return { ...state, selectedSeatId: null };
    case "prices/loading":
      return { ...state, prices: [], pricesLoading: true, pricesError: null };
    case "prices/loaded":
      return { ...state, prices: action.prices, pricesLoading: false, pricesError: null };
    case "prices/failed":
      return { ...state, pricesLoading: false, pricesError: action.error };
    default:
      return state;
  }
}

export function findTicketClassPrice(prices, ticketClass) {
  if (!Array.isArray(prices) || !ticketClass) return null;
  const expectedClass = String(ticketClass).trim().toLocaleLowerCase();
  const price = prices.find(
    (item) => String(item?.ticketClass || "").trim().toLocaleLowerCase() === expectedClass,
  );
  const amount = Number(price?.price);
  return price?.price != null && Number.isFinite(amount) && amount >= 0 && price?.currency
    ? { ...price, price: amount }
    : null;
}

export function groupSeatsByRow(seats) {
  if (!Array.isArray(seats)) return [];
  const rows = new Map();
  seats.forEach((seat) => {
    const row = String(seat?.row ?? "");
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(seat);
  });
  return Array.from(rows, ([row, rowSeats]) => ({ row, seats: rowSeats }));
}

export function buildReservationRequest(matchId, seatId) {
  const parsedMatchId = Number(matchId);
  const parsedSeatId = Number(seatId);
  if (
    !Number.isSafeInteger(parsedMatchId) ||
    parsedMatchId < 1 ||
    !Number.isSafeInteger(parsedSeatId) ||
    parsedSeatId < 1
  ) {
    throw new Error("A valid match and available seat are required.");
  }
  return { matchId: parsedMatchId, seatId: parsedSeatId };
}

export function getReservationReviewPath(reservation) {
  if (!Number.isSafeInteger(Number(reservation?.id)) || Number(reservation.id) < 1) {
    throw new Error("The reservation service did not return a valid reservation ID.");
  }
  return `/customer/reservations/${encodeURIComponent(reservation.id)}`;
}

export function isValidReservationConfirmation(reservation, matchId, seatId) {
  return (
    reservation &&
    Number.isSafeInteger(Number(reservation.id)) &&
    Number(reservation.id) > 0 &&
    String(reservation.matchId) === String(matchId) &&
    String(reservation.seatId) === String(seatId) &&
    typeof reservation.reference === "string" &&
    typeof reservation.status === "string" &&
    reservation.status.toUpperCase() === "HELD" &&
    reservation.finalPrice != null &&
    Number.isFinite(Number(reservation.finalPrice)) &&
    typeof reservation.expiresAt === "string" &&
    Number.isFinite(Date.parse(reservation.expiresAt))
  );
}

export function getReservationTimeRemaining(expiresAt, now = Date.now()) {
  const expiryTime = Date.parse(expiresAt);
  if (!Number.isFinite(expiryTime)) {
    return { valid: false, expired: true, totalSeconds: 0, minutes: 0, seconds: 0 };
  }
  const remainingMilliseconds = Math.max(0, expiryTime - now);
  const totalSeconds = Math.ceil(remainingMilliseconds / 1000);
  return {
    valid: true,
    expired: remainingMilliseconds <= 0,
    totalSeconds,
    minutes: Math.floor(totalSeconds / 60),
    seconds: totalSeconds % 60,
  };
}

export function isReservationCancellable(reservation) {
  return ["HELD", "PAYMENT_PENDING"].includes(
    String(reservation?.status || "").toUpperCase(),
  );
}

export function isActiveReservationHold(reservation, now = Date.now()) {
  const remaining = getReservationTimeRemaining(reservation?.expiresAt, now);
  return String(reservation?.status || "").toUpperCase() === "HELD" &&
    remaining.valid &&
    !remaining.expired;
}

export function formatBookingCurrency(amount, currency = "KES") {
  const value = Number(amount);
  if (!Number.isFinite(value)) return "Price unavailable";
  const code = String(currency || "KES").toUpperCase();
  try {
    return new Intl.NumberFormat("en-KE", {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return `${code} ${value.toFixed(2)}`;
  }
}

const bookingErrorMessages = {
  CUSTOMER_ALREADY_HAS_TICKET_FOR_MATCH:
    "An active ticket or reservation already exists for this match on your account.",
  MATCH_NOT_FOUND: "This match is no longer available.",
  NOT_AUTHORIZED: "This reservation is not available to your account.",
  PRICE_NOT_CONFIGURED: "A ticket price is not configured for this section. Please choose another section.",
  RESERVATION_NOT_CANCELLABLE: "This reservation can no longer be cancelled.",
  RESERVATION_NOT_FOUND: "This reservation could not be found.",
  SEAT_NOT_AVAILABLE: "That seat is no longer available. The seating information has been refreshed.",
  SEAT_NOT_FOUND: "That seat is no longer part of this event.",
  TICKET_SALES_NOT_OPEN: "Ticket sales are not open for this match.",
};

export function getBookingErrorMessage(error, fallback = "We couldn't complete that request. Please try again.") {
  const code = error?.code;
  if (bookingErrorMessages[code]) return bookingErrorMessages[code];
  if (error?.status === 401) return "Your session has expired. Please sign in again.";
  if (error?.status === 403) return "You aren't allowed to access this reservation.";
  if (error?.status === 404) return "The requested event or reservation could not be found.";
  if (error?.status === 409) return "The event or seat has changed. Refresh the seating information and try again.";
  return fallback;
}
