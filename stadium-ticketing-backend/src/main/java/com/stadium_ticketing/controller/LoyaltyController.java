package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.request.LoyaltySettingsRequest;
import com.stadium_ticketing.dto.response.LoyaltySettingsResponse;
import com.stadium_ticketing.dto.response.LoyaltySummaryResponse;
import com.stadium_ticketing.dto.response.LoyaltyTransactionResponse;
import com.stadium_ticketing.security.SecurityUser;
import com.stadium_ticketing.service.LoyaltyService;
import com.stadium_ticketing.service.AuditService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class LoyaltyController {
    private final LoyaltyService loyalty;
    private final AuditService audit;

    public LoyaltyController(LoyaltyService loyalty, AuditService audit) {
        this.loyalty = loyalty;
        this.audit = audit;
    }

    @GetMapping("/customers/me/loyalty")
    @PreAuthorize("hasRole('CUSTOMER')")
    public LoyaltySummaryResponse summary(@AuthenticationPrincipal SecurityUser principal) {
        return loyalty.summary(principal);
    }

    @GetMapping("/customers/me/loyalty/transactions")
    @PreAuthorize("hasRole('CUSTOMER')")
    public List<LoyaltyTransactionResponse> history(@AuthenticationPrincipal SecurityUser principal) {
        return loyalty.history(principal);
    }

    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    @GetMapping("/admin/loyalty/settings")
    public LoyaltySettingsResponse settings() {
        return loyalty.currentSettings();
    }

    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    @PutMapping("/admin/loyalty/settings")
    public LoyaltySettingsResponse updateSettings(@Valid @RequestBody LoyaltySettingsRequest request) {
        LoyaltySettingsResponse settings = loyalty.updateSettings(request);
        audit.recordCurrentUser("LOYALTY_SETTINGS_UPDATED", "LOYALTY_SETTINGS", 1L,
                "Loyalty earning and redemption settings updated");
        return settings;
    }
}
