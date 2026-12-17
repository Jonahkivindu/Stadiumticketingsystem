package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.request.PriceUpdateRequest;
import com.stadium_ticketing.dto.request.AdminPriceUpdateRequest;
import com.stadium_ticketing.dto.response.PriceResponse;
import com.stadium_ticketing.service.PricingService;
import com.stadium_ticketing.service.MatchService;
import com.stadium_ticketing.service.AuditService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class PricingController {
    private final PricingService pricing;
    private final AuditService audit;
    private final MatchService matches;

    public PricingController(PricingService pricing, AuditService audit, MatchService matches) {
        this.pricing = pricing;
        this.audit = audit;
        this.matches = matches;
    }

    @GetMapping("/matches/{matchId}/prices")
    public List<PriceResponse> prices(@PathVariable Long matchId) {
        matches.getPublished(matchId);
        return pricing.getPrices(matchId);
    }

    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    @PutMapping("/admin/matches/{matchId}/prices")
    public PriceResponse setPrice(
            @PathVariable Long matchId,
            @Valid @RequestBody PriceUpdateRequest request) {
        PriceResponse price = pricing.setPrice(matchId, request);
        audit.recordCurrentUser("PRICE_UPDATED", "MATCH_PRICE", matchId,
                "Ticket class " + price.ticketClassId() + " price updated");
        return price;
    }

    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    @PutMapping("/admin/ticket-classes/prices")
    public PriceResponse setPriceForMatch(@Valid @RequestBody AdminPriceUpdateRequest request) {
        PriceResponse price = pricing.setPrice(request.matchId(),
                new PriceUpdateRequest(request.ticketClassId(), request.price()));
        audit.recordCurrentUser("PRICE_UPDATED", "MATCH_PRICE", request.matchId(),
                "Ticket class " + request.ticketClassId() + " price updated");
        return price;
    }
}
