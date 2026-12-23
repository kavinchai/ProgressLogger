package com.kavin.fitness.controller;

import com.kavin.fitness.dto.CrashReportRequest;
import com.kavin.fitness.service.CrashReportService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Crash reports from the app. Signing in is needed, but who sent one isn't kept. */
@RestController
@RequestMapping("/api/crashes")
@RequiredArgsConstructor
public class CrashReportController {

    private final CrashReportService crashReportService;

    @PostMapping
    public ResponseEntity<Void> report(@Valid @RequestBody CrashReportRequest request) {
        crashReportService.report(request);
        return ResponseEntity.noContent().build();
    }
}
