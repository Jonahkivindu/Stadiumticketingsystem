package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.request.MatchRequest;
import com.stadium_ticketing.dto.request.MatchRescheduleRequest;
import com.stadium_ticketing.entity.Match;
import com.stadium_ticketing.service.MatchService;
import com.stadium_ticketing.service.AuditService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class MatchController {
    private final MatchService matches;
    private final AuditService audit;

    public MatchController(MatchService matches, AuditService audit) {
        this.matches = matches;
        this.audit = audit;
    }

    @GetMapping("/matches")
    public List<Match> publishedMatches() {
        return matches.publishedMatches();
    }

    @GetMapping("/matches/{id}")
    public Match match(@PathVariable Long id) {
        return matches.getPublished(id);
    }

    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    @GetMapping("/admin/matches")
    public List<Match> allMatches() {
        return matches.allMatches();
    }

    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    @PostMapping("/admin/matches")
    @ResponseStatus(HttpStatus.CREATED)
    public Match create(@Valid @RequestBody MatchRequest request) {
        Match match = matches.create(request);
        audit.recordCurrentUser("MATCH_CREATED", "MATCH", match.getId(), "Match created");
        return match;
    }

    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    @PutMapping("/admin/matches/{id}")
    public Match update(@PathVariable Long id, @Valid @RequestBody MatchRequest request) {
        Match match = matches.update(id, request);
        audit.recordCurrentUser("MATCH_UPDATED", "MATCH", id, "Match details updated");
        return match;
    }

    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    @PostMapping("/admin/matches/{id}/publish")
    public Match publish(@PathVariable Long id) {
        Match match = matches.setPublicationStatus(id, "PUBLISHED");
        audit.recordCurrentUser("MATCH_PUBLISHED", "MATCH", id, "Match published");
        return match;
    }

    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    @PostMapping("/admin/matches/{id}/unpublish")
    public Match unpublish(@PathVariable Long id) {
        Match match = matches.setPublicationStatus(id, "UNPUBLISHED");
        audit.recordCurrentUser("MATCH_UNPUBLISHED", "MATCH", id, "Match unpublished");
        return match;
    }

    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    @PostMapping("/admin/matches/{id}/cancel")
    public Match cancel(@PathVariable Long id) {
        Match match = matches.cancel(id);
        audit.recordCurrentUser("MATCH_CANCELLED", "MATCH", id, "Match cancelled");
        return match;
    }

    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    @PostMapping("/admin/matches/{id}/postpone")
    public Match postpone(@PathVariable Long id) {
        Match match = matches.postpone(id);
        audit.recordCurrentUser("MATCH_POSTPONED", "MATCH", id, "Match postponed");
        return match;
    }

    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    @PostMapping("/admin/matches/{id}/complete")
    public Match complete(@PathVariable Long id) {
        Match match = matches.complete(id);
        audit.recordCurrentUser("MATCH_COMPLETED", "MATCH", id, "Match completed");
        return match;
    }

    @PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
    @PutMapping("/admin/matches/{id}/reschedule")
    public Match reschedule(
            @PathVariable Long id,
            @Valid @RequestBody MatchRescheduleRequest request) {
        Match match = matches.reschedule(id, request);
        audit.recordCurrentUser("MATCH_RESCHEDULED", "MATCH", id, "Postponed match rescheduled");
        return match;
    }
}
