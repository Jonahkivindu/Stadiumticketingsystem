import { api } from "./api.js";

export function getPublishedMatches(config) {
  return api.get("/matches", config);
}

export function getPublishedMatch(matchId, config) {
  return api.get(`/matches/${encodeURIComponent(matchId)}`, config);
}

export function getMatchPrices(matchId, config) {
  return api.get(`/matches/${encodeURIComponent(matchId)}/prices`, config);
}

export function getMatchAvailability(matchId, config) {
  return api.get(`/matches/${encodeURIComponent(matchId)}/ticket-availability`, config);
}
