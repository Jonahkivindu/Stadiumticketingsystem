function appliesTo(ids, targetId) {
  return (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.some((id) => String(id) === String(targetId))
  );
}

export function getCurrentlyEligibleDiscounts(
  discounts,
  matchId,
  ticketClassId,
  now = Date.now(),
) {
  if (!Array.isArray(discounts) || matchId == null || ticketClassId == null) return [];

  return discounts.filter((discount) => {
    if (!discount || discount.active !== true) return false;
    const startsAt = Date.parse(discount.startsAt);
    const endsAt = Date.parse(discount.endsAt);
    if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) || startsAt > now || endsAt <= now) {
      return false;
    }

    if (
      discount.maximumTickets != null &&
      Number(discount.ticketsReserved || 0) + Number(discount.ticketsSold || 0) >=
        Number(discount.maximumTickets)
    ) {
      return false;
    }

    return (
      appliesTo(discount.matchIds, matchId) &&
      appliesTo(discount.ticketClassIds, ticketClassId)
    );
  });
}

export function getDiscountOfferText(discount) {
  const value = Number(discount.value);
  if (!Number.isFinite(value) || value <= 0) return "Discount amount unavailable";

  const offer = discount.type === "FIXED_AMOUNT"
    ? `KES ${value.toFixed(2)} off`
    : `${value.toLocaleString("en-KE")}% off`;
  if (discount.maximumDiscountAmount == null) return offer;
  return `${offer}, capped at KES ${Number(discount.maximumDiscountAmount).toFixed(2)}`;
}
