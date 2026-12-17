export function getMatchSalesState(match, now = new Date()) {
  const kickoff = match?.kickoffAt ? new Date(match.kickoffAt) : null;
  const opensAt = match?.salesOpenAt ? new Date(match.salesOpenAt) : null;
  const closesAt = match?.salesCloseAt ? new Date(match.salesCloseAt) : null;

  if (
    !kickoff ||
    Number.isNaN(kickoff.getTime()) ||
    !["PUBLISHED", undefined].includes(match.publicationStatus) ||
    !["SCHEDULED", undefined].includes(match.matchStatus)
  ) {
    return "closed";
  }

  if (
    kickoff <= now ||
    (closesAt && !Number.isNaN(closesAt.getTime()) && closesAt <= now)
  ) {
    return "closed";
  }

  if (
    opensAt &&
    !Number.isNaN(opensAt.getTime()) &&
    now < opensAt
  ) {
    return "upcoming";
  }

  return "open";
}

export function getVenueLabel(match) {
  const venue = [match?.stadium?.name, match?.stadium?.location]
    .filter((part) => typeof part === "string" && part.trim())
    .join(" · ");

  return venue || "Venue details unavailable";
}
