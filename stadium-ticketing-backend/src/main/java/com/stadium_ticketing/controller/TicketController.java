package com.stadium_ticketing.controller;

import com.stadium_ticketing.entity.Ticket;
import com.stadium_ticketing.dto.response.TicketResponse;
import com.stadium_ticketing.security.SecurityUser;
import com.stadium_ticketing.service.TicketService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
@PreAuthorize("hasRole('CUSTOMER')")
public class TicketController {
    private final TicketService tickets;

    public TicketController(TicketService tickets) {
        this.tickets = tickets;
    }

    @GetMapping("/customers/me/tickets")
    public List<TicketResponse> mine(@AuthenticationPrincipal SecurityUser principal) {
        return tickets.mine(principal);
    }

    @GetMapping("/tickets/{id}")
    public TicketResponse get(
            @AuthenticationPrincipal SecurityUser principal,
            @PathVariable Long id) {
        return tickets.getResponse(principal, id);
    }

    @GetMapping("/tickets/{id}/status")
    public TicketResponse status(
            @AuthenticationPrincipal SecurityUser principal,
            @PathVariable Long id) {
        return tickets.getResponse(principal, id);
    }

    @GetMapping("/tickets/{id}/download")
    public ResponseEntity<byte[]> download(
            @AuthenticationPrincipal SecurityUser principal,
            @PathVariable Long id) {
        TicketResponse ticket = tickets.getResponse(principal, id);
        byte[] pdf = tickets.downloadPdf(principal, id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"ticket-" + ticket.ticketNumber() + ".pdf\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }
}
