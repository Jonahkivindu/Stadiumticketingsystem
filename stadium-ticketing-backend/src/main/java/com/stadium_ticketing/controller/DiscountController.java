package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.request.DiscountRequest;
import com.stadium_ticketing.entity.Discount;
import com.stadium_ticketing.dto.response.DiscountResponse;
import com.stadium_ticketing.service.DiscountService;
import com.stadium_ticketing.service.AuditService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/discounts")
@PreAuthorize("hasAnyRole('TICKETING_MANAGER', 'SUPER_ADMIN')")
public class DiscountController {
    private final DiscountService discounts;
    private final AuditService audit;

    public DiscountController(DiscountService discounts, AuditService audit) {
        this.discounts = discounts;
        this.audit = audit;
    }

    @GetMapping
    public List<DiscountResponse> list() {
        return discounts.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public DiscountResponse create(@Valid @RequestBody DiscountRequest request) {
        DiscountResponse discount = discounts.create(request);
        audit.recordCurrentUser("DISCOUNT_CREATED", "DISCOUNT", discount.id(), "Discount created");
        return discount;
    }

    @PutMapping("/{id}")
    public DiscountResponse update(@PathVariable Long id, @Valid @RequestBody DiscountRequest request) {
        DiscountResponse discount = discounts.update(id, request);
        audit.recordCurrentUser("DISCOUNT_UPDATED", "DISCOUNT", id, "Discount updated");
        return discount;
    }
}
