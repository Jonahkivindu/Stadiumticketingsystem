package com.stadium_ticketing.controller;

import com.stadium_ticketing.service.SeatInventoryService;
import com.stadium_ticketing.service.MatchService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/matches/{matchId}")
public class SeatController {
    private final SeatInventoryService inventory;
    private final MatchService matches;

    public SeatController(SeatInventoryService inventory, MatchService matches) {
        this.inventory = inventory;
        this.matches = matches;
    }

    @GetMapping("/stands")
    public List<Map<String, Object>> stands(@PathVariable Long matchId) {
        matches.requireSaleableMatch(matchId);
        return inventory.stands(matchId);
    }

    @GetMapping("/seat-map")
    public List<Map<String, Object>> seatMap(@PathVariable Long matchId) {
        matches.requireSaleableMatch(matchId);
        return inventory.seatMap(matchId);
    }

    @GetMapping("/stands/{standId}/sections")
    public List<Map<String, Object>> sections(
            @PathVariable Long matchId, @PathVariable Long standId) {
        matches.requireSaleableMatch(matchId);
        return inventory.sections(matchId, standId);
    }

    @GetMapping("/sections/{sectionId}/seats")
    public List<Map<String, Object>> seats(
            @PathVariable Long matchId, @PathVariable Long sectionId) {
        matches.requireSaleableMatch(matchId);
        return inventory.seats(matchId, sectionId);
    }
}
