package com.kavin.fitness.service;

import com.kavin.fitness.dto.DeleteAccountRequest;
import com.kavin.fitness.dto.PrivacyDTO;
import com.kavin.fitness.dto.SignInMethodsResponse;
import com.kavin.fitness.dto.UpdateCredentialsRequest;
import com.kavin.fitness.dto.UserGoalsDTO;
import com.kavin.fitness.model.User;
import com.kavin.fitness.repository.UserRepository;
import com.kavin.fitness.security.AppleIdentityVerifier;
import com.kavin.fitness.security.AppleIdentityVerifier.AppleIdentity;
import com.kavin.fitness.security.AppleTokenClient;
import java.security.SecureRandom;
import java.util.Base64;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

/**
 * The signed-in user's own account: goals, email, password and username, Apple ID, privacy, API key
 * and deleting the account.
 *
 * <p>A wrong password is an {@link IllegalArgumentException} (400), never a 401: the app signs you
 * out on any 401.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ProfileService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AppleIdentityVerifier appleIdentityVerifier;
    private final AppleTokenClient appleTokenClient;

    public UserGoalsDTO goalsOf(User user) {
        return new UserGoalsDTO(
                user.getCalorieTargetTraining(),
                user.getCalorieTargetRest(),
                user.getProteinTarget(),
                user.getStepsTarget());
    }

    public UserGoalsDTO updateGoals(User user, UserGoalsDTO dto) {
        user.setCalorieTargetTraining(dto.getCalorieTargetTraining());
        user.setCalorieTargetRest(dto.getCalorieTargetRest());
        user.setProteinTarget(dto.getProteinTarget());
        if (dto.getStepsTarget() != null) {
            user.setStepsTarget(dto.getStepsTarget());
        }
        userRepository.save(user);
        return goalsOf(user);
    }

    public String updateEmail(User user, String email) {
        if (email.isBlank() || !email.contains("@")) {
            log.warn("Invalid email update attempt by user={}", user.getUsername());
            throw new IllegalArgumentException("Invalid email address.");
        }
        user.setEmail(email.trim());
        userRepository.save(user);
        return user.getEmail();
    }

    public void verifyPassword(User user, String password) {
        if (password == null || !passwordEncoder.matches(password, user.getPassword())) {
            log.warn("Password verification failed for user={}", user.getUsername());
            throw new IllegalArgumentException("Incorrect password.");
        }
    }

    // Child rows (logs, workouts, journal) go with the user via ON DELETE CASCADE.
    public void deleteAccount(User user, DeleteAccountRequest request) {
        if (user.isPasswordSet()) {
            verifyPassword(user, request.getPassword());
        } else {
            // Created with Apple and no password: confirm with a fresh Apple sign-in.
            if (request.getAppleIdentityToken() == null) {
                throw new IllegalArgumentException("Confirm with Apple to delete your account.");
            }
            AppleIdentity identity = appleIdentityVerifier.verify(request.getAppleIdentityToken());
            if (!identity.subject().equals(user.getAppleSub())) {
                throw new IllegalArgumentException(
                        "That Apple ID isn't connected to this account.");
            }
        }

        appleTokenClient.revoke(user.getAppleRefreshToken());
        userRepository.delete(user);
        log.info("Account deleted for user={}", user.getUsername());
    }

    /** Changes the username and/or password; returns the (possibly new) username. */
    public String updateCredentials(User user, UpdateCredentialsRequest dto) {
        // An account created with Apple has no password to confirm until it sets one.
        if (user.isPasswordSet()
                && (dto.getCurrentPassword() == null
                        || !passwordEncoder.matches(
                                dto.getCurrentPassword(), user.getPassword()))) {
            log.warn(
                    "Credentials update failed — wrong current password for user={}",
                    user.getUsername());
            throw new IllegalArgumentException("Current password is incorrect.");
        }

        String newUsername = dto.getNewUsername();
        if (newUsername != null
                && !newUsername.isBlank()
                && !newUsername.equals(user.getUsername())) {
            // Re-casing your own name is fine; someone else's name in other capitals isn't.
            if (!newUsername.equalsIgnoreCase(user.getUsername())
                    && userRepository.existsByUsernameIgnoreCase(newUsername)) {
                throw new IllegalArgumentException("Username already taken.");
            }
            user.setUsername(newUsername);
        }

        if (dto.getNewPassword() != null && !dto.getNewPassword().isBlank()) {
            user.setPassword(passwordEncoder.encode(dto.getNewPassword()));
            user.setPasswordSet(true);
        }

        userRepository.save(user);
        return user.getUsername();
    }

    public SignInMethodsResponse signInMethodsOf(User user) {
        return new SignInMethodsResponse(user.getAppleSub() != null, user.isPasswordSet());
    }

    /** Connects an Apple ID, so Sign in with Apple opens this account. */
    public SignInMethodsResponse connectApple(
            User user, String identityToken, String authorizationCode) {
        AppleIdentity identity = appleIdentityVerifier.verify(identityToken);
        userRepository
                .findByAppleSub(identity.subject())
                .filter(owner -> !owner.getId().equals(user.getId()))
                .ifPresent(
                        owner -> {
                            throw new IllegalArgumentException(
                                    "This Apple ID is already connected to another account.");
                        });

        user.setAppleSub(identity.subject());
        appleTokenClient
                .exchangeForRefreshToken(authorizationCode)
                .ifPresent(user::setAppleRefreshToken);
        userRepository.save(user);
        log.info("Apple ID connected for user={}", user.getUsername());
        return signInMethodsOf(user);
    }

    public PrivacyDTO privacyOf(User user) {
        return new PrivacyDTO(user.isShareData(), user.isShareCalendar());
    }

    public PrivacyDTO updatePrivacy(User user, PrivacyDTO dto) {
        user.setShareData(dto.isShareData());
        user.setShareCalendar(dto.isShareCalendar());
        userRepository.save(user);
        return privacyOf(user);
    }

    /** A new key for the MCP server; replaces any old one. */
    public String generateApiKey(User user) {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        String apiKey = "ftk_" + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        user.setApiKey(apiKey);
        userRepository.save(user);
        log.info("API key generated for user={}", user.getUsername());
        return apiKey;
    }
}
