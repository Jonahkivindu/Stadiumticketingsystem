package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.request.WalletAdjustmentRequest;
import com.stadium_ticketing.dto.response.WalletSummaryResponse;
import com.stadium_ticketing.dto.response.WalletTransactionResponse;
import com.stadium_ticketing.security.SecurityUser;
import com.stadium_ticketing.service.AuditService;
import com.stadium_ticketing.service.TicketWalletService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class TicketWalletController {
    private final TicketWalletService wallet;
    private final AuditService audit;

    public TicketWalletController(TicketWalletService wallet, AuditService audit) {
        this.wallet = wallet;
        this.audit = audit;
    }

    @GetMapping("/customers/me/wallet")
    @PreAuthorize("hasRole('CUSTOMER')")
    public WalletSummaryResponse summary(@AuthenticationPrincipal SecurityUser principal) {
        return wallet.summary(principal);
    }

    @GetMapping("/customers/me/wallet/transactions")
    @PreAuthorize("hasRole('CUSTOMER')")
    public List<WalletTransactionResponse> transactions(@AuthenticationPrincipal SecurityUser principal) {
        return wallet.transactions(principal);
    }

    @GetMapping("/customers/me/rollovers")
    @PreAuthorize("hasRole('CUSTOMER')")
    public List<TicketWalletService.RolloverResponse> rollovers(@AuthenticationPrincipal SecurityUser principal) {
        return wallet.rollovers(principal);
    }

    @GetMapping("/admin/wallets/{customerId}")
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public WalletSummaryResponse adminSummary(
            @AuthenticationPrincipal SecurityUser actor, @PathVariable Long customerId) {
        return wallet.adminSummary(actor, customerId);
    }

    @GetMapping("/admin/wallets/{customerId}/transactions")
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public List<WalletTransactionResponse> adminTransactions(
            @AuthenticationPrincipal SecurityUser actor, @PathVariable Long customerId) {
        return wallet.adminTransactions(actor, customerId);
    }

    @PostMapping("/admin/wallets/{customerId}/adjustments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    @Transactional
    public WalletTransactionResponse adjust(
            @AuthenticationPrincipal SecurityUser actor,
            @PathVariable Long customerId,
            @Valid @RequestBody WalletAdjustmentRequest request) {
        WalletTransactionResponse transaction = wallet.adjust(actor, customerId, request);
        audit.recordCurrentUser("TICKET_WALLET_ADJUSTED", "TICKET_WALLET",
                transaction.id(), "Wallet adjustment " + request.amount() + " KES for customer "
                        + customerId + " (" + request.reference() + "): " + request.reason());
        return transaction;
    }
}
