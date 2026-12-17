import { api } from "./api.js";

export function getMatchStands(matchId, config) {
  return api.get(`/matches/${encodeURIComponent(matchId)}/stands`, config);
}

export function getMatchSeatMap(matchId, config) {
  return api.get(`/matches/${encodeURIComponent(matchId)}/seat-map`, config);
}

export function getStandSections(matchId, standId, config) {
  return api.get(
    `/matches/${encodeURIComponent(matchId)}/stands/${encodeURIComponent(standId)}/sections`,
    config,
  );
}

export function getSectionSeats(matchId, sectionId, config) {
  return api.get(
    `/matches/${encodeURIComponent(matchId)}/sections/${encodeURIComponent(sectionId)}/seats`,
    config,
  );
}
