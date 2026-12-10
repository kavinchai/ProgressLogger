package com.kavin.fitness.controller;

import com.kavin.fitness.dto.DeviceTokenRequest;
import com.kavin.fitness.dto.NotificationSettingsDTO;
import com.kavin.fitness.service.PushService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

/** Push notifications: the phones they go to, and what the user wants to hear about. */
@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final PushService pushService;
    private final UserResolver userResolver;

    @PostMapping("/device")
    public ResponseEntity<Void> registerDevice(
            @AuthenticationPrincipal UserDetails principal,
            @Valid @RequestBody DeviceTokenRequest request) {
        pushService.register(userResolver.resolve(principal), request);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/device/{token}")
    public ResponseEntity<Void> unregisterDevice(
            @AuthenticationPrincipal UserDetails principal, @PathVariable String token) {
        pushService.unregister(userResolver.resolve(principal), token);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/settings")
    public ResponseEntity<NotificationSettingsDTO> settings(
            @AuthenticationPrincipal UserDetails principal) {
        return ResponseEntity.ok(pushService.settingsOf(userResolver.resolve(principal)));
    }

    @PutMapping("/settings")
    public ResponseEntity<NotificationSettingsDTO> updateSettings(
            @AuthenticationPrincipal UserDetails principal,
            @RequestBody NotificationSettingsDTO dto) {
        return ResponseEntity.ok(pushService.updateSettings(userResolver.resolve(principal), dto));
    }
}
