package com.stadium_ticketing.controller;

import com.stadium_ticketing.repository.MatchSeatInventoryRepository;
import com.stadium_ticketing.service.MatchService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/matches")
public class MatchAvailabilityController {
    private final MatchSeatInventoryRepository inventory;
    private final MatchService matches;

    public MatchAvailabilityController(
            MatchSeatInventoryRepository inventory, MatchService matches) {
        this.inventory = inventory;
        this.matches = matches;
    }

    @GetMapping("/{matchId}/ticket-availability")
    public Map<String, Object> availability(@PathVariable Long matchId) {
        matches.requireSaleableMatch(matchId);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("matchId", matchId);
        int total = inventory.findByMatchId(matchId).size();
        result.put("total", total);
        result.put("available", inventory.countByMatchIdAndStatus(matchId, "AVAILABLE"));
        result.put("held", inventory.countByMatchIdAndStatus(matchId, "HELD"));
        result.put("booked", inventory.countByMatchIdAndStatus(matchId, "BOOKED"));
        result.put("unavailable", inventory.countByMatchIdAndStatus(matchId, "UNAVAILABLE"));
        if (total == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "MATCH_INVENTORY_NOT_FOUND");
        }
        return result;
    }
}
