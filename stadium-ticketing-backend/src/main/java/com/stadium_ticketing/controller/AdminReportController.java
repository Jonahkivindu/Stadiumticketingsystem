package com.stadium_ticketing.controller;

import com.stadium_ticketing.service.ReportService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/reports")
@PreAuthorize("hasAnyRole('REPORTING_OFFICER', 'FINANCE_OFFICER', 'SUPER_ADMIN')")
public class AdminReportController {
    private final ReportService reports;

    public AdminReportController(ReportService reports) {
        this.reports = reports;
    }

    @GetMapping
    public Map<String, Object> summary() {
        return reports.summary();
    }

    @GetMapping("/financial")
    public Map<String, Object> financial() {
        return reports.financial();
    }

    @GetMapping("/sales")
    public java.util.List<Map<String, Object>> sales() {
        return reports.sales();
    }

    @GetMapping("/attendance")
    public java.util.List<Map<String, Object>> attendance() {
        return reports.attendance();
    }

    @GetMapping("/refunds")
    public java.util.List<Map<String, Object>> refunds() {
        return reports.refunds();
    }

    @GetMapping("/wallets")
    @PreAuthorize("hasAnyRole('FINANCE_OFFICER', 'SUPER_ADMIN')")
    public Map<String, Object> wallets() {
        return reports.wallets();
    }
}
