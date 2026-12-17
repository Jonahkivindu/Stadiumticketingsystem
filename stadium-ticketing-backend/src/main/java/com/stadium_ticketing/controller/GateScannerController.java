package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.request.GateScanRequest;
import com.stadium_ticketing.dto.response.TicketScanResponse;
import com.stadium_ticketing.security.SecurityUser;
import com.stadium_ticketing.service.TicketScanService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/gate")
public class GateScannerController {
    private final TicketScanService scans;

    public GateScannerController(TicketScanService scans) {
        this.scans = scans;
    }

    @PostMapping("/scans/validate")
    public Map<String, Object> validate(
            @AuthenticationPrincipal SecurityUser attendant,
            @Valid @RequestBody GateScanRequest request) {
        return scans.validate(attendant, request.qrToken(), request.matchId(), request.deviceReference());
    }

    @GetMapping("/scans/recent")
    @PreAuthorize("hasAnyRole('GATE_ATTENDANT', 'SUPER_ADMIN')")
    public List<TicketScanResponse> recent() {
        return scans.recent();
    }

    @GetMapping("/scans/{id}")
    @PreAuthorize("hasAnyRole('GATE_ATTENDANT', 'SUPER_ADMIN')")
    public TicketScanResponse get(@PathVariable Long id) {
        return scans.get(id);
    }
}
