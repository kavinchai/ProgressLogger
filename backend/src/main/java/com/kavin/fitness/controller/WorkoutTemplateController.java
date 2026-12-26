package com.kavin.fitness.controller;

import com.kavin.fitness.dto.WorkoutTemplate;
import com.kavin.fitness.dto.WorkoutTemplatesRequest;
import com.kavin.fitness.service.WorkoutTemplateService;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

@Slf4j
@RestController
@RequestMapping("/api/workout-templates")
@RequiredArgsConstructor
public class WorkoutTemplateController {

    private final WorkoutTemplateService templateService;
    private final UserResolver userResolver;

    @GetMapping
    public ResponseEntity<List<WorkoutTemplate>> getTemplates(
            @AuthenticationPrincipal UserDetails principal) {
        return ResponseEntity.ok(templateService.get(userResolver.resolve(principal).getId()));
    }

    @PutMapping
    public ResponseEntity<List<WorkoutTemplate>> saveTemplates(
            @AuthenticationPrincipal UserDetails principal,
            @Valid @RequestBody WorkoutTemplatesRequest request) {
        log.info(
                "PUT workout-templates user={} count={}",
                principal.getUsername(),
                request.templates().size());
        return ResponseEntity.ok(
                templateService.save(userResolver.resolve(principal).getId(), request.templates()));
    }
}
