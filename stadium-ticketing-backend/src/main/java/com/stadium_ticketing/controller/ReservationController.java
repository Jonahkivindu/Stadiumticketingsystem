package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.request.ReservationRequest;
import com.stadium_ticketing.dto.response.ReservationResponse;
import com.stadium_ticketing.security.SecurityUser;
import com.stadium_ticketing.service.ReservationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
@PreAuthorize("hasRole('CUSTOMER')")
public class ReservationController {
    private final ReservationService reservations;

    public ReservationController(ReservationService reservations) {
        this.reservations = reservations;
    }

    @PostMapping("/reservations")
    @ResponseStatus(HttpStatus.CREATED)
    public ReservationResponse create(
            @AuthenticationPrincipal SecurityUser principal,
            @Valid @RequestBody ReservationRequest request) {
        return reservations.create(principal, request);
    }

    @GetMapping("/reservations/{id}")
    public ReservationResponse get(
            @AuthenticationPrincipal SecurityUser principal,
            @PathVariable Long id) {
        return reservations.get(principal, id);
    }

    @GetMapping("/customers/me/reservations")
    public List<ReservationResponse> mine(@AuthenticationPrincipal SecurityUser principal) {
        return reservations.mine(principal);
    }

    @PostMapping("/reservations/{id}/cancel")
    public ReservationResponse cancel(
            @AuthenticationPrincipal SecurityUser principal,
            @PathVariable Long id) {
        return reservations.cancel(principal, id);
    }
}
