import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { getPublishedMatch, getMatchPrices } from "../services/matches.js";
import { getMatchStands, getSectionSeats, getStandSections } from "../services/seats.js";
import { createSeatSelectionState, seatSelectionReducer } from "../utils/booking.js";
import { getMatchSalesState } from "../utils/matchSales.js";

function requireArray(value, label, isValidItem) {
  if (!Array.isArray(value) || value.some((item) => !isValidItem(item))) {
    throw new Error(`The stadium service returned invalid ${label} data.`);
  }
  return value;
}

function isValidStand(stand) {
  return stand && stand.standId != null && typeof stand.standName === "string";
}

function isValidSection(section) {
  return (
    section &&
    section.sectionId != null &&
    typeof section.sectionName === "string" &&
    typeof section.ticketClass === "string"
  );
}

function isValidSeat(seat) {
  return (
    seat &&
    seat.seatId != null &&
    seat.seatNumber != null &&
    typeof seat.seatCode === "string" &&
    seat.row != null &&
    typeof seat.status === "string"
  );
}

function isValidPrice(price) {
  return (
    price &&
    typeof price.ticketClass === "string" &&
    price.price != null &&
    typeof price.currency === "string"
  );
}

export default function useSeatSelection(matchId, routeMatch = null) {
  const [state, dispatch] = useReducer(
    seatSelectionReducer,
    undefined,
    createSeatSelectionState,
  );
  const [standsAttempt, setStandsAttempt] = useState(0);
  const [sectionsAttempt, setSectionsAttempt] = useState(0);
  const [seatsAttempt, setSeatsAttempt] = useState(0);
  const [pricesAttempt, setPricesAttempt] = useState(0);
  const [matchAttempt, setMatchAttempt] = useState(0);
  const saleState = useMemo(
    () => (state.match ? getMatchSalesState(state.match) : "closed"),
    [state.match],
  );

  useEffect(() => {
    const controller = new AbortController();
    dispatch({ type: "match/loading" });

    if (!/^\d+$/.test(String(matchId || ""))) {
      dispatch({ type: "match/failed", error: new Error("This event link is not valid.") });
      return () => controller.abort();
    }

    if (routeMatch && String(routeMatch.id) === String(matchId)) {
      dispatch({ type: "match/loaded", match: routeMatch });
      return () => controller.abort();
    }

    getPublishedMatch(matchId, { signal: controller.signal })
      .then((match) => {
        if (!match || String(match.id) !== String(matchId)) {
          throw new Error("The event service returned an unexpected response.");
        }
        dispatch({ type: "match/loaded", match });
      })
      .catch((error) => {
        if (!controller.signal.aborted) dispatch({ type: "match/failed", error });
      });

    return () => controller.abort();
  }, [matchAttempt, matchId, routeMatch]);

  useEffect(() => {
    if (
      !state.match ||
      String(state.match.id) !== String(matchId) ||
      saleState !== "open"
    ) return undefined;
    const controller = new AbortController();
    dispatch({ type: "stands/loading" });
    dispatch({ type: "prices/loading" });

    getMatchStands(matchId, { signal: controller.signal })
      .then((stands) => {
        const validStands = requireArray(stands, "stand inventory", isValidStand);
        if (!controller.signal.aborted) {
          dispatch({ type: "stands/loaded", stands: validStands });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) dispatch({ type: "stands/failed", error });
      });

    getMatchPrices(matchId, { signal: controller.signal })
      .then((prices) => {
        const validPrices = requireArray(prices, "ticket prices", isValidPrice);
        if (!controller.signal.aborted) {
          dispatch({ type: "prices/loaded", prices: validPrices });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) dispatch({ type: "prices/failed", error });
      });

    return () => controller.abort();
  }, [matchId, saleState, state.match, standsAttempt, pricesAttempt]);

  useEffect(() => {
    if (!state.selectedStandId || saleState !== "open") return undefined;
    const standId = state.selectedStandId;
    const controller = new AbortController();
    dispatch({ type: "sections/loading" });

    getStandSections(matchId, standId, { signal: controller.signal })
      .then((sections) => {
        const validSections = requireArray(sections, "section inventory", isValidSection);
        if (!controller.signal.aborted) {
          dispatch({ type: "sections/loaded", standId, sections: validSections });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) dispatch({ type: "sections/failed", standId, error });
      });

    return () => controller.abort();
  }, [matchId, saleState, state.selectedStandId, sectionsAttempt]);

  useEffect(() => {
    if (!state.selectedSectionId || saleState !== "open") return undefined;
    const sectionId = state.selectedSectionId;
    const controller = new AbortController();
    dispatch({ type: "seats/loading" });

    getSectionSeats(matchId, sectionId, { signal: controller.signal })
      .then((seats) => {
        const validSeats = requireArray(seats, "seat inventory", isValidSeat);
        if (!controller.signal.aborted) {
          dispatch({ type: "seats/loaded", sectionId, seats: validSeats });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) dispatch({ type: "seats/failed", sectionId, error });
      });

    return () => controller.abort();
  }, [matchId, saleState, state.selectedSectionId, seatsAttempt]);

  const selectStand = useCallback((standId) => {
    dispatch({ type: "stand/select", standId });
  }, []);
  const selectSection = useCallback((sectionId) => {
    dispatch({ type: "section/select", sectionId });
  }, []);
  const toggleSeat = useCallback((seatId) => {
    dispatch({ type: "seat/toggle", seatId });
  }, []);
  const clearSelectedSeat = useCallback(() => {
    dispatch({ type: "seat/clear" });
  }, []);
  const refreshInventory = useCallback(() => {
    clearSelectedSeat();
    setStandsAttempt((attempt) => attempt + 1);
    setSectionsAttempt((attempt) => attempt + 1);
    setSeatsAttempt((attempt) => attempt + 1);
  }, [clearSelectedSeat]);

  return {
    ...state,
    saleState,
    selectedStand: state.stands.find(
      (stand) => String(stand.standId) === String(state.selectedStandId),
    ) || null,
    selectedSection: state.sections.find(
      (section) => String(section.sectionId) === String(state.selectedSectionId),
    ) || null,
    selectedSeat: state.seats.find(
      (seat) => String(seat.seatId) === String(state.selectedSeatId),
    ) || null,
    selectStand,
    selectSection,
    toggleSeat,
    clearSelectedSeat,
    refreshInventory,
    retryMatch: () => setMatchAttempt((attempt) => attempt + 1),
    retryStands: () => setStandsAttempt((attempt) => attempt + 1),
    retrySections: () => setSectionsAttempt((attempt) => attempt + 1),
    retrySeats: () => setSeatsAttempt((attempt) => attempt + 1),
    retryPrices: () => setPricesAttempt((attempt) => attempt + 1),
  };
}
