package com.kavin.fitness.controller;

import com.kavin.fitness.dto.SharedCalendarDTO;
import com.kavin.fitness.service.SharedCalendarService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Slf4j
@RestController
@RequestMapping("/api/shared-calendar")
@RequiredArgsConstructor
public class SharedCalendarController {

    private final SharedCalendarService sharedCalendarService;

    /** Workouts from the viewer and their friends who keep calendar sharing on. */
    @GetMapping
    public ResponseEntity<SharedCalendarDTO> getCalendar(
            @AuthenticationPrincipal UserDetails principal) {
        return ResponseEntity.ok(sharedCalendarService.getCalendar(principal.getUsername()));
    }
}
