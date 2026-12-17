package com.stadium_ticketing.service;

import com.stadium_ticketing.entity.Ticket;
import com.stadium_ticketing.entity.TicketScan;
import com.stadium_ticketing.entity.Match;
import com.stadium_ticketing.dto.response.TicketScanResponse;
import com.stadium_ticketing.repository.TicketRepository;
import com.stadium_ticketing.repository.TicketScanRepository;
import com.stadium_ticketing.security.SecurityUser;
import com.stadium_ticketing.util.QrCodeService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class TicketScanService {
    private final TicketRepository tickets;
    private final TicketScanRepository scans;
    private final QrCodeService qrCodeService;
    private final AuditService auditService;
    private final MatchService matches;

    public TicketScanService(TicketRepository tickets, TicketScanRepository scans,
                             QrCodeService qrCodeService, AuditService auditService,
                             MatchService matches) {
        this.tickets = tickets;
        this.scans = scans;
        this.qrCodeService = qrCodeService;
        this.auditService = auditService;
        this.matches = matches;
    }

    @Transactional
    @PreAuthorize("hasAnyRole('GATE_ATTENDANT', 'SUPER_ADMIN')")
    public Map<String, Object> validate(SecurityUser attendant, String token,
                                        Long expectedMatchId, String deviceReference) {
        if (expectedMatchId == null || expectedMatchId <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "MATCH_ID_REQUIRED");
        }
        String hash = qrCodeService.hashToken(token);
        Ticket ticket = tickets.findForScan(hash).orElse(null);
        TicketScan scan = new TicketScan();
        scan.setGateAttendant(attendant.user());
        scan.setDeviceReference(deviceReference);

        if (ticket == null) {
            scan.setScanResult("INVALID_TICKET");
            TicketScan savedScan = scans.save(scan);
            auditService.record(attendant.user().getId(), "TICKET_SCAN", "TICKET_SCAN", savedScan.getId(),
                    "Gate scan result: INVALID_TICKET", null);
            return result("INVALID_TICKET", "Invalid or unknown ticket", null);
        }

        scan.setTicket(ticket);
        if (!ticket.getMatch().getId().equals(expectedMatchId)) {
            scan.setMatch(ticket.getMatch());
            scan.setScanResult("WRONG_MATCH");
            TicketScan savedScan = scans.save(scan);
            auditService.record(attendant.user().getId(), "TICKET_SCAN", "TICKET_SCAN", savedScan.getId(),
                    "Gate scan result: WRONG_MATCH", null);
            return result("WRONG_MATCH", "Ticket is for another match", ticket);
        }

        Match currentMatch = matches.getForLifecycleCheck(ticket.getMatch().getId());
        ticket.setMatch(currentMatch);
        scan.setMatch(currentMatch);
        if ("CANCELLED".equals(currentMatch.getMatchStatus())) {
            scan.setScanResult("MATCH_CANCELLED");
            TicketScan savedScan = scans.save(scan);
            auditService.record(attendant.user().getId(), "TICKET_SCAN", "TICKET_SCAN", savedScan.getId(),
                    "Gate scan result: MATCH_CANCELLED", null);
            return result("MATCH_CANCELLED", "Match has been cancelled", ticket);
        }
        if ("POSTPONED".equals(currentMatch.getMatchStatus())) {
            scan.setScanResult("MATCH_POSTPONED");
            TicketScan savedScan = scans.save(scan);
            auditService.record(attendant.user().getId(), "TICKET_SCAN", "TICKET_SCAN", savedScan.getId(),
                    "Gate scan result: MATCH_POSTPONED", null);
            return result("MATCH_POSTPONED", "Match has been postponed", ticket);
        }
        if ("COMPLETED".equals(currentMatch.getMatchStatus())) {
            scan.setScanResult("MATCH_COMPLETED");
            TicketScan savedScan = scans.save(scan);
            auditService.record(attendant.user().getId(), "TICKET_SCAN", "TICKET_SCAN", savedScan.getId(),
                    "Gate scan result: MATCH_COMPLETED", null);
            return result("MATCH_COMPLETED", "Match has been completed", ticket);
        }
        if (!"SCHEDULED".equals(currentMatch.getMatchStatus())) {
            scan.setScanResult("MATCH_NOT_ACTIVE");
            TicketScan savedScan = scans.save(scan);
            auditService.record(attendant.user().getId(), "TICKET_SCAN", "TICKET_SCAN", savedScan.getId(),
                    "Gate scan result: MATCH_NOT_ACTIVE", null);
            return result("MATCH_NOT_ACTIVE", "Match is not available for entry", ticket);
        }
        if ("CANCELLED".equals(ticket.getStatus())) {
            scan.setScanResult("CANCELLED");
            TicketScan savedScan = scans.save(scan);
            auditService.record(attendant.user().getId(), "TICKET_SCAN", "TICKET_SCAN", savedScan.getId(),
                    "Gate scan result: CANCELLED", null);
            return result("CANCELLED", "Ticket has been cancelled", ticket);
        }
        if ("EXPIRED".equals(ticket.getStatus())) {
            scan.setScanResult("EXPIRED");
            TicketScan savedScan = scans.save(scan);
            auditService.record(attendant.user().getId(), "TICKET_SCAN", "TICKET_SCAN", savedScan.getId(),
                    "Gate scan result: EXPIRED", null);
            return result("EXPIRED", "Ticket has expired", ticket);
        }
        if ("USED".equals(ticket.getStatus())) {
            scan.setScanResult("ALREADY_USED");
            TicketScan savedScan = scans.save(scan);
            auditService.record(attendant.user().getId(), "TICKET_SCAN", "TICKET_SCAN", savedScan.getId(),
                    "Gate scan result: ALREADY_USED", null);
            return result("ALREADY_USED", "Entry denied: ticket already used", ticket);
        }
        if (!"VALID".equals(ticket.getStatus())) {
            scan.setScanResult("REDEEMED");
            TicketScan savedScan = scans.save(scan);
            auditService.record(attendant.user().getId(), "TICKET_SCAN", "TICKET_SCAN", savedScan.getId(),
                    "Gate scan result: REDEEMED", null);
            return result("REDEEMED", "Ticket is no longer valid", ticket);
        }

        ticket.setStatus("USED");
        ticket.setScannedAt(OffsetDateTime.now());
        scan.setScanResult("VALID");
        TicketScan savedScan = scans.save(scan);
        auditService.record(attendant.user().getId(), "TICKET_SCAN", "TICKET_SCAN", savedScan.getId(),
                "Gate scan result: VALID", null);
        return result("VALID", "Valid ticket: admit customer", ticket);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('GATE_ATTENDANT', 'SUPER_ADMIN')")
    public List<TicketScanResponse> recent() {
        return scans.findTop100ByOrderByScannedAtDesc().stream()
                .map(TicketScanResponse::from).toList();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('GATE_ATTENDANT', 'SUPER_ADMIN')")
    public TicketScanResponse get(Long scanId) {
        return scans.findById(scanId).map(TicketScanResponse::from).orElseThrow(() ->
                new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.NOT_FOUND, "SCAN_NOT_FOUND"));
    }

    private Map<String, Object> result(String code, String message, Ticket ticket) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("result", code);
        result.put("message", message);
        if (ticket != null) {
            result.put("ticketNumber", ticket.getTicketNumber());
            result.put("ticketStatus", ticket.getStatus());
            result.put("matchId", ticket.getMatch().getId());
            result.put("match", ticket.getMatchTitleSnapshot() == null
                    ? ticket.getMatch().getTitle() : ticket.getMatchTitleSnapshot());
            result.put("customerName", ticket.getCustomer().getFullName());
            result.put("ticketClass", ticket.getTicketClass().getName());
            result.put("stand", ticket.getStandNameSnapshot() == null
                    ? ticket.getSeat().getRow().getSection().getStand().getName()
                    : ticket.getStandNameSnapshot());
            result.put("section", ticket.getSectionNameSnapshot() == null
                    ? ticket.getSeat().getRow().getSection().getName()
                    : ticket.getSectionNameSnapshot());
            result.put("row", ticket.getRowLabelSnapshot() == null
                    ? ticket.getSeat().getRow().getRowLabel() : ticket.getRowLabelSnapshot());
            result.put("seatNumber", ticket.getSeatNumberSnapshot() == null
                    ? ticket.getSeat().getSeatNumber() : ticket.getSeatNumberSnapshot());
        }
        return result;
    }
}
