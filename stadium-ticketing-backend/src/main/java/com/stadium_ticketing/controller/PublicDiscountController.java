package com.stadium_ticketing.controller;

import com.stadium_ticketing.dto.response.DiscountResponse;
import com.stadium_ticketing.service.DiscountService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/discounts")
public class PublicDiscountController {
    private final DiscountService discounts;

    public PublicDiscountController(DiscountService discounts) {
        this.discounts = discounts;
    }

    @GetMapping
    public List<DiscountResponse> listAvailable() {
        return discounts.listAvailableToCustomers();
    }
}
