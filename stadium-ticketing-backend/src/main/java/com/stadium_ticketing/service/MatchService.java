package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.request.MatchRequest;
import com.stadium_ticketing.dto.request.MatchRescheduleRequest;
import com.stadium_ticketing.entity.Match;
import com.stadium_ticketing.repository.MatchRepository;
import com.stadium_ticketing.repository.MatchSeatInventoryRepository;
import com.stadium_ticketing.repository.StadiumRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.List;

@Service
public class MatchService {
    private final MatchRepository matches;
    private final StadiumRepository stadiums;
    private final MatchSeatInventoryRepository inventory;

    public MatchService(MatchRepository matches, StadiumRepository stadiums,
                        MatchSeatInventoryRepository inventory) {
        this.matches = matches;
        this.stadiums = stadiums;
        this.inventory = inventory;
    }

    public List<Match> publishedMatches() {
        return matches.findByPublicationStatusAndMatchStatusOrderByKickoffAtAsc(
                "PUBLISHED", "SCHEDULED");
    }

    public List<Match> allMatches() {
        return matches.findAll();
    }

    public Match getPublished(Long id) {
        Match match = matches.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "MATCH_NOT_FOUND"));
        return requirePublicMatch(match);
    }

    public Match requireSaleableMatch(Long id) {
        return requireSaleableMatch(getPublished(id));
    }

    @Transactional
    public Match requireSaleableMatchForReservation(Long id) {
        Match match = matches.findForLifecycleCheckById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "MATCH_NOT_FOUND"));
        if (!"PUBLISHED".equals(match.getPublicationStatus())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "MATCH_NOT_FOUND");
        }
        if (!"SCHEDULED".equals(match.getMatchStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "TICKET_SALES_NOT_OPEN");
        }
        return requireWithinSalesWindow(match);
    }

    @Transactional
    public Match getForLifecycleCheck(Long id) {
        return matches.findForLifecycleCheckById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "MATCH_NOT_FOUND"));
    }

    public Match get(Long id) {
        return matches.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "MATCH_NOT_FOUND"));
    }

    @Transactional
    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    public Match create(MatchRequest request) {
        Match match = new Match();
        apply(match, request);
        match.setPublicationStatus("DRAFT");
        Match saved = matches.save(match);
        inventory.createInventoryForMatch(saved.getId());
        return saved;
    }

    @Transactional
    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    public Match update(Long id, MatchRequest request) {
        Match match = findForUpdate(id);
        apply(match, request);
        return matches.save(match);
    }

    @Transactional
    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    public Match setPublicationStatus(Long id, String status) {
        if (!List.of("PUBLISHED", "UNPUBLISHED", "DRAFT").contains(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_PUBLICATION_STATUS");
        }
        Match match = findForUpdate(id);
        if ("PUBLISHED".equals(status) && !"SCHEDULED".equals(match.getMatchStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "MATCH_NOT_PUBLISHABLE");
        }
        match.setPublicationStatus(status);
        return matches.save(match);
    }

    @Transactional
    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    public Match cancel(Long id) {
        Match match = findForUpdate(id);
        requireStatus(match, List.of("SCHEDULED", "POSTPONED"));
        match.setMatchStatus("CANCELLED");
        return matches.save(match);
    }

    @Transactional
    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    public Match postpone(Long id) {
        Match match = findForUpdate(id);
        requireStatus(match, List.of("SCHEDULED"));
        match.setMatchStatus("POSTPONED");
        return matches.save(match);
    }

    @Transactional
    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    public Match complete(Long id) {
        Match match = findForUpdate(id);
        requireStatus(match, List.of("SCHEDULED"));
        if (match.getKickoffAt().isAfter(OffsetDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "MATCH_NOT_ENDED");
        }
        match.setMatchStatus("COMPLETED");
        return matches.save(match);
    }

    @Transactional
    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    public Match reschedule(Long id, MatchRescheduleRequest request) {
        Match match = findForUpdate(id);
        requireStatus(match, List.of("POSTPONED"));
        if (!request.kickoffAt().isAfter(OffsetDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "RESCHEDULED_KICKOFF_MUST_BE_FUTURE");
        }
        if (request.salesOpenAt() != null && request.salesCloseAt() != null
                && !request.salesOpenAt().isBefore(request.salesCloseAt())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_SALES_WINDOW");
        }
        match.setKickoffAt(request.kickoffAt());
        match.setSalesOpenAt(request.salesOpenAt());
        match.setSalesCloseAt(request.salesCloseAt());
        match.setMatchStatus("SCHEDULED");
        return matches.save(match);
    }

    private Match requireSaleableMatch(Match match) {
        requirePublicMatch(match);
        return requireWithinSalesWindow(match);
    }

    private Match requireWithinSalesWindow(Match match) {
        OffsetDateTime now = OffsetDateTime.now();
        if (!match.getKickoffAt().isAfter(now)
                || (match.getSalesOpenAt() != null && now.isBefore(match.getSalesOpenAt()))
                || (match.getSalesCloseAt() != null && !now.isBefore(match.getSalesCloseAt()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "TICKET_SALES_NOT_OPEN");
        }
        return match;
    }

    private Match requirePublicMatch(Match match) {
        if (!"PUBLISHED".equals(match.getPublicationStatus())
                || !"SCHEDULED".equals(match.getMatchStatus())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "MATCH_NOT_FOUND");
        }
        return match;
    }

    private Match findForUpdate(Long id) {
        return matches.findForUpdateById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "MATCH_NOT_FOUND"));
    }

    private void requireStatus(Match match, List<String> allowedStatuses) {
        if (!allowedStatuses.contains(match.getMatchStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "INVALID_MATCH_STATUS_TRANSITION");
        }
    }

    private void apply(Match match, MatchRequest request) {
        match.setStadium(stadiums.findById(1L).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "STADIUM_NOT_FOUND")));
        match.setTitle(request.title().trim());
        match.setDescription(request.description());
        match.setKickoffAt(request.kickoffAt());
        match.setSalesOpenAt(request.salesOpenAt());
        match.setSalesCloseAt(request.salesCloseAt());
    }
}
