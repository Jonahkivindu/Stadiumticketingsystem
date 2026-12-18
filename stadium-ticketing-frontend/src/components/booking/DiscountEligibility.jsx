import { useEffect, useState } from "react";
import { getAvailableDiscounts } from "../../services/discounts.js";
import {
  getCurrentlyEligibleDiscounts,
  getDiscountOfferText,
} from "../../utils/discounts.js";
import { formatStadiumDateTime } from "../../utils/matchDateTime.js";
import "./DiscountEligibility.css";

export default function DiscountEligibility({ matchId, ticketClassId }) {
  const [discountData, setDiscountData] = useState({
    key: "",
    status: "idle",
    discounts: [],
    error: null,
  });
  const key = `${matchId ?? ""}:${ticketClassId ?? ""}`;

  useEffect(() => {
    if (matchId == null || ticketClassId == null) {
      setDiscountData({ key, status: "idle", discounts: [], error: null });
      return undefined;
    }

    const controller = new AbortController();
    setDiscountData({ key, status: "loading", discounts: [], error: null });
    getAvailableDiscounts({ signal: controller.signal })
      .then((response) => {
        if (!Array.isArray(response)) {
          throw new Error("The discount service returned an unexpected response.");
        }
        if (!controller.signal.aborted) {
          setDiscountData({ key, status: "loaded", discounts: response, error: null });
        }
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setDiscountData({ key, status: "error", discounts: [], error: requestError });
        }
      });

    return () => controller.abort();
  }, [key, matchId, ticketClassId]);

  if (matchId == null || ticketClassId == null) return null;

  const currentData = discountData.key === key ? discountData : null;
  const status = currentData?.status || "loading";
  if (status === "loading" || status === "idle") {
    return <p className="customer-discounts__status" role="status">Checking discounts for this match and ticket class...</p>;
  }
  if (status === "error") {
    return (
      <p className="customer-discounts__error" role="alert">
        {currentData.error?.message || "Discount availability could not be loaded."}
        {" "}The reservation service still decides the discount.
      </p>
    );
  }

  const eligibleDiscounts = getCurrentlyEligibleDiscounts(
    currentData.discounts,
    matchId,
    ticketClassId,
  );
  if (eligibleDiscounts.length === 0) {
    return (
      <p className="customer-discounts__status" role="status">
        No current discounts apply to this match and ticket class.
      </p>
    );
  }

  return (
    <section className="customer-discounts" aria-label="Eligible automatic discounts">
      <div>
        <p className="customer-eyebrow">AUTOMATIC SAVINGS</p>
        <h2>Eligible discounts</h2>
      </div>
      <ul>
        {eligibleDiscounts.map((discount) => (
          <li key={discount.id}>
            <div>
              <strong>{discount.name}</strong>
              <span>{getDiscountOfferText(discount)}</span>
            </div>
            {discount.description && <p>{discount.description}</p>}
            <small>Available until {formatStadiumDateTime(discount.endsAt)}</small>
          </li>
        ))}
      </ul>
      <p className="customer-discounts__note">
        An eligible discount may be applied automatically at reservation. The reservation service confirms the final amount; no code entry is supported.
      </p>
    </section>
  );
}
