package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.PriceUpdateRequest;
import com.stadium_ticketing.dto.response.PriceResponse;
import com.stadium_ticketing.entity.MatchTicketPrice;
import com.stadium_ticketing.repository.MatchRepository;
import com.stadium_ticketing.repository.MatchTicketPriceRepository;
import com.stadium_ticketing.repository.TicketClassRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@Service
public class PricingService {
    private final MatchTicketPriceRepository prices;
    private final MatchRepository matches;
    private final TicketClassRepository classes;

    public PricingService(MatchTicketPriceRepository prices, MatchRepository matches,
                          TicketClassRepository classes) {
        this.prices = prices;
        this.matches = matches;
        this.classes = classes;
    }

    @Transactional(readOnly = true)
    public List<PriceResponse> getPrices(Long matchId) {
        return prices.findByMatchIdAndActiveTrue(matchId).stream()
                .map(PriceResponse::from).toList();
    }

    @Transactional
    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    public PriceResponse setPrice(Long matchId, PriceUpdateRequest request) {
        var match = matches.findById(matchId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "MATCH_NOT_FOUND"));
        var ticketClass = classes.findById(request.ticketClassId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "TICKET_CLASS_NOT_FOUND"));
        MatchTicketPrice price = prices.findByMatchIdAndTicketClassIdAndActiveTrue(matchId, ticketClass.getId())
                .orElseGet(MatchTicketPrice::new);
        price.setMatch(match);
        price.setTicketClass(ticketClass);
        price.setPrice(request.price());
        price.setCurrency("KES");
        price.setActive(true);
        return PriceResponse.from(prices.save(price));
    }
}
