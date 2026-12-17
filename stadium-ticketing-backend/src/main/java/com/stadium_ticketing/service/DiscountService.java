package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.DiscountRequest;
import com.stadium_ticketing.dto.response.DiscountResponse;
import com.stadium_ticketing.entity.Discount;
import com.stadium_ticketing.repository.DiscountRepository;
import com.stadium_ticketing.repository.MatchRepository;
import com.stadium_ticketing.repository.TicketClassRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Set;
import java.util.HashSet;

@Service
public class DiscountService {
    private static final Set<String> TYPES =
            Set.of("EARLY_BIRD", "LATE_PURCHASE", "FIXED_AMOUNT", "PERCENTAGE");
    private final DiscountRepository discounts;
    private final MatchRepository matches;
    private final TicketClassRepository ticketClasses;

    public DiscountService(DiscountRepository discounts, MatchRepository matches,
                           TicketClassRepository ticketClasses) {
        this.discounts = discounts;
        this.matches = matches;
        this.ticketClasses = ticketClasses;
    }

    @Transactional(readOnly = true)
    public List<DiscountResponse> list() {
        return discounts.findAll().stream().map(DiscountResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<DiscountResponse> listAvailableToCustomers() {
        return discounts.findAvailableToCustomersAt(java.time.OffsetDateTime.now()).stream()
                .map(DiscountResponse::from).toList();
    }

    @Transactional
    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    public DiscountResponse create(DiscountRequest request) {
        Discount discount = new Discount();
        apply(discount, request);
        return DiscountResponse.from(discounts.save(discount));
    }

    @Transactional
    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    public DiscountResponse update(Long id, DiscountRequest request) {
        Discount discount = discounts.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "DISCOUNT_NOT_FOUND"));
        apply(discount, request);
        return DiscountResponse.from(discounts.save(discount));
    }

    private void apply(Discount discount, DiscountRequest request) {
        if (!TYPES.contains(request.type())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_DISCOUNT_TYPE");
        }
        if ("PERCENTAGE".equals(request.type()) && request.value().compareTo(java.math.BigDecimal.valueOf(100)) > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "PERCENTAGE_DISCOUNT_CANNOT_EXCEED_100");
        }
        if (!request.startsAt().isBefore(request.endsAt())
                || (request.maximumTickets() != null && request.maximumTickets() < 1)
                || (request.maximumDiscountAmount() != null
                && request.maximumDiscountAmount().signum() <= 0)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_DISCOUNT_CONFIGURATION");
        }
        discount.setName(request.name().trim());
        discount.setDescription(request.description());
        discount.setType(request.type());
        discount.setValue(request.value());
        discount.setMaximumDiscountAmount(request.maximumDiscountAmount());
        discount.setMaximumTickets(request.maximumTickets());
        discount.setStartsAt(request.startsAt());
        discount.setEndsAt(request.endsAt());
        discount.setActive(request.active());
        discount.setAllowStacking(request.allowStacking());
        var eligibleMatches = request.matchIds() == null ? List.<com.stadium_ticketing.entity.Match>of()
                : matches.findAllById(request.matchIds());
        var eligibleClasses = request.ticketClassIds() == null
                ? List.<com.stadium_ticketing.entity.TicketClass>of()
                : ticketClasses.findAllById(request.ticketClassIds());
        if (request.matchIds() != null && eligibleMatches.size() != request.matchIds().size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "UNKNOWN_MATCH_IN_DISCOUNT");
        }
        if (request.ticketClassIds() != null && eligibleClasses.size() != request.ticketClassIds().size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "UNKNOWN_TICKET_CLASS_IN_DISCOUNT");
        }
        discount.setMatches(new HashSet<>(eligibleMatches));
        discount.setTicketClasses(new HashSet<>(eligibleClasses));
    }
}
