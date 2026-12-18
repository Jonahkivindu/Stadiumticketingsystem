import { useEffect, useMemo, useState } from "react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import {
  configureTicketPrice,
  getMatchPrices,
  getMatches,
  getTicketClasses,
} from "../../services/admin.js";
import "./AdminPricingPage.css";

const TICKET_CLASS_ORDER = ["VVIP", "VIP", "PREMIUM", "REGULAR"];

function sortTicketClasses(ticketClasses) {
  return [...ticketClasses].sort((first, second) => {
    const firstName = String(first.name).trim();
    const secondName = String(second.name).trim();
    const firstIndex = TICKET_CLASS_ORDER.indexOf(firstName.toUpperCase());
    const secondIndex = TICKET_CLASS_ORDER.indexOf(secondName.toUpperCase());
    if (firstIndex < 0 && secondIndex < 0) return firstName.localeCompare(secondName);
    if (firstIndex < 0) return 1;
    if (secondIndex < 0) return -1;
    return firstIndex - secondIndex;
  });
}

function canReadPrices(match) {
  return (
    match?.publicationStatus === "PUBLISHED" &&
    match?.matchStatus === "SCHEDULED"
  );
}

function isValidPriceResponse(price, matchId) {
  return (
    price &&
    String(price.matchId) === String(matchId) &&
    price.ticketClassId != null &&
    typeof price.ticketClass === "string" &&
    price.price != null &&
    Number.isFinite(Number(price.price)) &&
    Number(price.price) > 0 &&
    price.currency === "KES"
  );
}

function formatPrice(price) {
  const amount = Number(price);
  if (!Number.isFinite(amount)) return "Price unavailable";
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatMatchStatus(match) {
  return `${match.matchStatus || "STATUS UNKNOWN"} · ${match.publicationStatus || "PUBLICATION UNKNOWN"}`;
}

export default function AdminPricingPage() {
  const [classes, setClasses] = useState([]);
  const [matches, setMatches] = useState([]);
  const [matchId, setMatchId] = useState("");
  const [priceData, setPriceData] = useState({
    matchId: "",
    status: "idle",
    prices: [],
    values: {},
    error: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [success, setSuccess] = useState("");
  const [submittingId, setSubmittingId] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [priceAttempt, setPriceAttempt] = useState(0);
  usePageTitle("Ticket pricing");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      getTicketClasses({ signal: controller.signal }),
      getMatches({ signal: controller.signal }),
    ])
      .then(([ticketClassResponse, matchResponse]) => {
        if (!Array.isArray(ticketClassResponse) || !Array.isArray(matchResponse)) {
          throw new Error("The ticket-pricing service returned an unexpected response.");
        }
        if (
          ticketClassResponse.some(
            (item) => item?.ticketClassId == null || typeof item.name !== "string",
          ) ||
          matchResponse.some(
            (item) =>
              item?.id == null ||
              typeof item.title !== "string" ||
              typeof item.matchStatus !== "string" ||
              typeof item.publicationStatus !== "string",
          )
        ) {
          throw new Error("The ticket-pricing service returned incomplete match or class data.");
        }
        if (controller.signal.aborted) return;

        const sortedClasses = sortTicketClasses(ticketClassResponse);
        setClasses(sortedClasses);
        setMatches(matchResponse);
        const selectedMatch = matchResponse.find(
          (item) => String(item.id) === String(matchId),
        ) || matchResponse[0];
        setMatchId(selectedMatch ? String(selectedMatch.id) : "");
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  const selectedMatch = matches.find((match) => String(match.id) === String(matchId));
  const canLoadSelectedPrices = canReadPrices(selectedMatch);

  useEffect(() => {
    const controller = new AbortController();
    const selectedId = String(matchId || "");
    setSaveError("");
    setSuccess("");

    if (!selectedId || !selectedMatch) {
      setPriceData({
        matchId: selectedId,
        status: "idle",
        prices: [],
        values: {},
        error: null,
      });
      return () => controller.abort();
    }

    if (!canReadPrices(selectedMatch)) {
      setPriceData({
        matchId: selectedId,
        status: "unavailable",
        prices: [],
        values: {},
        error: null,
      });
      return () => controller.abort();
    }

    setPriceData({
      matchId: selectedId,
      status: "loading",
      prices: [],
      values: {},
      error: null,
    });
    getMatchPrices(selectedId, { signal: controller.signal })
      .then((response) => {
        if (!Array.isArray(response) || response.some((price) => !isValidPriceResponse(price, selectedId))) {
          throw new Error("The pricing service returned an unexpected price response.");
        }
        if (controller.signal.aborted) return;
        setPriceData({
          matchId: selectedId,
          status: "loaded",
          prices: response,
          values: Object.fromEntries(
            response.map((price) => [String(price.ticketClassId), String(price.price)]),
          ),
          error: null,
        });
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setPriceData({
            matchId: selectedId,
            status: "error",
            prices: [],
            values: {},
            error: requestError,
          });
        }
      });

    return () => controller.abort();
  }, [matchId, priceAttempt, selectedMatch]);

  const currentPriceData =
    priceData.matchId === String(matchId) ? priceData : null;
  const priceStatus =
    currentPriceData?.status ||
    (selectedMatch && !canLoadSelectedPrices ? "unavailable" : "loading");
  const savedPrices = currentPriceData?.prices || [];
  const formValues = currentPriceData?.values || {};
  const savedPriceByClassId = useMemo(
    () => new Map(savedPrices.map((price) => [String(price.ticketClassId), price])),
    [savedPrices],
  );

  function updatePriceValue(ticketClassId, value) {
    const selectedId = String(matchId);
    setPriceData((current) => {
      if (current.matchId !== selectedId) return current;
      return {
        ...current,
        values: { ...current.values, [String(ticketClassId)]: value },
      };
    });
  }

  async function submit(event, ticketClass) {
    event.preventDefault();
    setSaveError("");
    setSuccess("");
    const ticketClassId = String(ticketClass.ticketClassId);
    const ticketPrice = String(formValues[ticketClassId] ?? "").trim();

    if (!/^\d+(?:\.\d{1,2})?$/.test(ticketPrice) || !Number.isFinite(Number(ticketPrice)) || Number(ticketPrice) <= 0) {
      setSaveError("Enter a positive KES price with no more than two decimal places.");
      return;
    }
    if (!selectedMatch || !matchId) {
      setSaveError("Select a match before saving ticket prices.");
      return;
    }
    if (priceStatus === "loading" || priceStatus === "error") {
      setSaveError("Load the current prices before saving changes for this match.");
      return;
    }

    setSubmittingId(ticketClassId);
    try {
      const updated = await configureTicketPrice(matchId, ticketClass.ticketClassId, {
        ticketPrice,
      });
      if (
        !isValidPriceResponse(updated, matchId) ||
        String(updated.ticketClassId) !== ticketClassId ||
        updated.ticketClass.trim().toLowerCase() !== ticketClass.name.trim().toLowerCase()
      ) {
        throw new Error("The pricing service did not confirm the requested match and ticket class.");
      }

      setPriceData((current) => {
        if (current.matchId !== String(matchId)) return current;
        const nextPrices = [
          ...current.prices.filter(
            (price) => String(price.ticketClassId) !== ticketClassId,
          ),
          updated,
        ];
        return {
          ...current,
          prices: nextPrices,
          values: { ...current.values, [ticketClassId]: String(updated.price) },
        };
      });
      setSuccess(
        `${ticketClass.name} price saved for ${selectedMatch.title}. Customers will receive it when they next load this match.`,
      );
    } catch (requestError) {
      setSaveError(requestError?.message || "Ticket price could not be saved.");
    } finally {
      setSubmittingId(null);
    }
  }

  if (loading) {
    return <LoadingSkeleton count={4} variant="detail" label="Loading ticket pricing" />;
  }
  if (error) {
    return (
      <>
        <PageHeader
          eyebrow="TICKET OPERATIONS"
          title="Ticket pricing"
          description="Manage the match-specific KES prices returned by the stadium service."
        />
        <ErrorState
          title="We couldn't load ticket pricing"
          message={error.message}
          onRetry={() => setAttempt((value) => value + 1)}
        />
      </>
    );
  }

  const noMatches = matches.length === 0;
  const noClasses = classes.length === 0;

  return (
    <>
      <PageHeader
        eyebrow="TICKET OPERATIONS"
        title="Ticket pricing"
        description="Set the KES price for each ticket class on an individual match."
      />

      {noMatches ? (
        <p className="admin-empty" role="status">No matches are available for ticket pricing.</p>
      ) : (
        <>
          <label className="admin-form admin-pricing-match">
            <span>Match</span>
            <select
              aria-label="Select match for pricing"
              value={matchId}
              disabled={submittingId !== null}
              onChange={(event) => {
                setMatchId(event.target.value);
                setSaveError("");
                setSuccess("");
              }}
            >
              {matches.map((match) => (
                <option key={match.id} value={match.id}>
                  {match.title} — {formatMatchStatus(match)}
                </option>
              ))}
            </select>
            {selectedMatch && (
              <span className="admin-pricing-match__status" aria-label="Selected match status">
                {formatMatchStatus(selectedMatch)}
              </span>
            )}
          </label>

          {selectedMatch && !canLoadSelectedPrices && (
            <div className="admin-pricing-notice" role="status">
              <strong>Existing prices cannot be read for this match state.</strong>
              <span>
                The current pricing API returns prices only for published, scheduled matches.
                Saving a value below will create or replace that class price.
              </span>
              {selectedMatch.matchStatus === "CANCELLED" && (
                <span>Changing a cancelled match price will not reopen sales or change existing reservations or tickets.</span>
              )}
            </div>
          )}

          {priceStatus === "loading" && (
            <p className="admin-pricing-status" role="status">Loading current match prices…</p>
          )}
          {priceStatus === "error" && (
            <div className="admin-pricing-error" role="alert">
              <span>{currentPriceData?.error?.message || "Current match prices could not be loaded."}</span>
              <button type="button" onClick={() => setPriceAttempt((value) => value + 1)}>
                Retry price load
              </button>
            </div>
          )}
          {priceStatus === "loaded" && savedPrices.length === 0 && (
            <p className="admin-pricing-status" role="status">
              No prices are configured for this published match yet.
            </p>
          )}
          {saveError && <p className="admin-error" role="alert">{saveError}</p>}
          {success && <p className="admin-success" role="status">{success}</p>}

          {noClasses ? (
            <p className="admin-empty" role="alert">No ticket classes were returned by the backend.</p>
          ) : (
            <div className="admin-pricing-grid">
              {classes.map((ticketClass) => {
                const classId = String(ticketClass.ticketClassId);
                const savedPrice = savedPriceByClassId.get(classId);
                const priceLabel = savedPrice
                  ? formatPrice(savedPrice.price)
                  : priceStatus === "loaded"
                    ? "Not configured"
                    : priceStatus === "unavailable"
                      ? "Not readable"
                      : "—";
                const disabled =
                  !matchId ||
                  priceStatus === "loading" ||
                  priceStatus === "error" ||
                  submittingId !== null;

                return (
                  <form
                    className="admin-panel admin-pricing-card"
                    key={`${matchId}-${classId}`}
                    aria-label={`Set price for ${ticketClass.name}`}
                    onSubmit={(event) => submit(event, ticketClass)}
                  >
                    <p className="eyebrow">{ticketClass.name}</p>
                    <h2>{priceLabel}</h2>
                    <p className="admin-pricing-card__capacity">
                      {ticketClass.capacity == null
                        ? "Capacity not supplied"
                        : `${Number(ticketClass.capacity).toLocaleString()} seats`}
                      {ticketClass.active === false ? " · Inactive class" : ""}
                    </p>
                    <label>
                      <span>Price (KES)</span>
                      <input
                        aria-label={`Price in KES for ${ticketClass.name}`}
                        name="ticketPrice"
                        type="number"
                        min="0.01"
                        step="0.01"
                        inputMode="decimal"
                        value={formValues[classId] ?? ""}
                        onChange={(event) => updatePriceValue(classId, event.target.value)}
                        required
                        disabled={disabled}
                      />
                    </label>
                    <button className="admin-primary-link" type="submit" disabled={disabled}>
                      {submittingId === classId ? "Saving…" : "Save price"}
                    </button>
                  </form>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}
