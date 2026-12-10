package com.kavin.fitness.controller;

import com.kavin.fitness.dto.AppleSignInRequest;
import com.kavin.fitness.dto.CredentialsUpdateResponse;
import com.kavin.fitness.dto.DeleteAccountRequest;
import com.kavin.fitness.dto.EmailRequest;
import com.kavin.fitness.dto.EmailResponse;
import com.kavin.fitness.dto.PasswordVerifyRequest;
import com.kavin.fitness.dto.PrivacyDTO;
import com.kavin.fitness.dto.SignInMethodsResponse;
import com.kavin.fitness.dto.UpdateCredentialsRequest;
import com.kavin.fitness.dto.UserGoalsDTO;
import com.kavin.fitness.model.User;
import com.kavin.fitness.security.CookieUtil;
import com.kavin.fitness.security.JwtFilter;
import com.kavin.fitness.security.JwtUtil;
import com.kavin.fitness.service.ProfileService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.time.Duration;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

@Slf4j
@RestController
@RequestMapping("/api/profile")
@RequiredArgsConstructor
public class ProfileController {

    private final ProfileService profileService;
    private final JwtUtil jwtUtil;
    private final CookieUtil cookieUtil;
    private final UserResolver userResolver;

    @GetMapping("/goals")
    public ResponseEntity<UserGoalsDTO> getGoals(@AuthenticationPrincipal UserDetails userDetails) {
        return ResponseEntity.ok(profileService.goalsOf(userResolver.resolve(userDetails)));
    }

    @PutMapping("/goals")
    public ResponseEntity<UserGoalsDTO> updateGoals(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody UserGoalsDTO dto) {
        log.info(
                "PUT goals user={} calTrain={} calRest={} protein={} steps={}",
                userDetails.getUsername(),
                dto.getCalorieTargetTraining(),
                dto.getCalorieTargetRest(),
                dto.getProteinTarget(),
                dto.getStepsTarget());
        return ResponseEntity.ok(
                profileService.updateGoals(userResolver.resolve(userDetails), dto));
    }

    @GetMapping("/email")
    public ResponseEntity<EmailResponse> getEmail(
            @AuthenticationPrincipal UserDetails userDetails) {
        User user = userResolver.resolve(userDetails);
        return ResponseEntity.ok(new EmailResponse(user.getEmail() != null ? user.getEmail() : ""));
    }

    @PutMapping("/email")
    public ResponseEntity<EmailResponse> updateEmail(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody EmailRequest request) {
        log.info("PUT email user={}", userDetails.getUsername());
        String email =
                profileService.updateEmail(userResolver.resolve(userDetails), request.getEmail());
        return ResponseEntity.ok(new EmailResponse(email));
    }

    @PostMapping("/verify-password")
    public ResponseEntity<Void> verifyPassword(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody PasswordVerifyRequest request) {
        profileService.verifyPassword(userResolver.resolve(userDetails), request.getPassword());
        return ResponseEntity.ok().build();
    }

    @PostMapping("/delete-account")
    public ResponseEntity<Void> deleteAccount(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestBody DeleteAccountRequest request,
            HttpServletResponse response) {
        profileService.deleteAccount(userResolver.resolve(userDetails), request);
        cookieUtil.clearJwtCookie(response);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/credentials")
    public ResponseEntity<CredentialsUpdateResponse> updateCredentials(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody UpdateCredentialsRequest dto,
            HttpServletRequest request,
            HttpServletResponse response) {
        log.info("PUT credentials user={}", userDetails.getUsername());
        String username = profileService.updateCredentials(userResolver.resolve(userDetails), dto);

        // Keep the current sign-in's expiry so "Keep me signed in" survives the change.
        Duration lifetime =
                jwtUtil.timeLeft(JwtFilter.extractToken(request)).orElse(jwtUtil.lifetime(false));
        cookieUtil.addJwtCookie(response, jwtUtil.generateToken(username, lifetime), lifetime);
        return ResponseEntity.ok(new CredentialsUpdateResponse(username));
    }

    @GetMapping("/sign-in")
    public ResponseEntity<SignInMethodsResponse> getSignInMethods(
            @AuthenticationPrincipal UserDetails userDetails) {
        return ResponseEntity.ok(profileService.signInMethodsOf(userResolver.resolve(userDetails)));
    }

    /** Connects an Apple ID, so Sign in with Apple opens this account. */
    @PostMapping("/apple")
    public ResponseEntity<SignInMethodsResponse> connectApple(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestBody AppleSignInRequest request) {
        return ResponseEntity.ok(
                profileService.connectApple(
                        userResolver.resolve(userDetails),
                        request.getIdentityToken(),
                        request.getAuthorizationCode()));
    }

    @GetMapping("/privacy")
    public ResponseEntity<PrivacyDTO> getPrivacy(@AuthenticationPrincipal UserDetails userDetails) {
        return ResponseEntity.ok(profileService.privacyOf(userResolver.resolve(userDetails)));
    }

    @PutMapping("/privacy")
    public ResponseEntity<PrivacyDTO> updatePrivacy(
            @AuthenticationPrincipal UserDetails userDetails, @Valid @RequestBody PrivacyDTO dto) {
        log.info(
                "PUT privacy user={} shareData={} shareCalendar={}",
                userDetails.getUsername(),
                dto.isShareData(),
                dto.isShareCalendar());
        return ResponseEntity.ok(
                profileService.updatePrivacy(userResolver.resolve(userDetails), dto));
    }
}
