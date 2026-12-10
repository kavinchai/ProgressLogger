package com.kavin.fitness.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.kavin.fitness.security.AppleTokenClient;
import io.jsonwebtoken.Jwts;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.security.PrivateKey;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Sends push notifications through Apple (APNs) over HTTP/2, signed with the .p8 key from the Apple
 * Developer account. Without a key it's off and sends nothing, for local use and tests.
 */
@Slf4j
@Component
public class ApnsClient {

    public enum Result {
        SENT,
        /** Apple says the token no longer works (app deleted, notifications reset). */
        GONE,
        FAILED
    }

    private static final String PRODUCTION = "https://api.push.apple.com/3/device/";
    private static final String SANDBOX = "https://api.sandbox.push.apple.com/3/device/";

    /** Apple wants a new provider token at most once every 20 minutes and at least every hour. */
    private static final Duration TOKEN_LIFETIME = Duration.ofMinutes(50);

    private static final ObjectMapper JSON = new ObjectMapper();

    private final String keyId;
    private final String teamId;
    private final String topic;
    private final PrivateKey key;
    private final HttpClient http =
            HttpClient.newBuilder()
                    .version(HttpClient.Version.HTTP_2)
                    .connectTimeout(Duration.ofSeconds(5))
                    .build();

    private String providerToken;
    private Instant providerTokenAt = Instant.EPOCH;

    public ApnsClient(
            @Value("${app.apns.key:}") String p8,
            @Value("${app.apns.key-id:}") String keyId,
            @Value("${app.apns.team-id:REQA8TD6QY}") String teamId,
            @Value("${app.apns.topic:com.kavin.progresslog}") String topic) {
        this.keyId = keyId;
        this.teamId = teamId;
        this.topic = topic;
        this.key = parse(p8);
    }

    public boolean isEnabled() {
        return key != null && !keyId.isBlank();
    }

    /** Best effort: a failure is logged, never thrown. */
    public Result send(String deviceToken, boolean sandbox, String title, String body) {
        if (!isEnabled()) return Result.FAILED;
        try {
            HttpRequest request =
                    HttpRequest.newBuilder(
                                    URI.create((sandbox ? SANDBOX : PRODUCTION) + deviceToken))
                            .timeout(Duration.ofSeconds(10))
                            .header("authorization", "bearer " + providerToken())
                            .header("apns-topic", topic)
                            .header("apns-push-type", "alert")
                            .POST(HttpRequest.BodyPublishers.ofString(payload(title, body)))
                            .build();
            HttpResponse<String> response =
                    http.send(request, HttpResponse.BodyHandlers.ofString());
            Result result = resultFor(response.statusCode(), response.body());
            if (result != Result.SENT) {
                log.warn("APNs {} HTTP {}: {}", result, response.statusCode(), response.body());
            }
            return result;
        } catch (Exception e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            log.warn("APNs send failed: {}", e.getMessage());
            return Result.FAILED;
        }
    }

    /** The alert, with the default sound; "open" tells the app to show the bell's sheet. */
    static String payload(String title, String body) throws Exception {
        return JSON.writeValueAsString(
                Map.of(
                        "aps",
                        Map.of("alert", Map.of("title", title, "body", body), "sound", "default"),
                        "open",
                        "notifications"));
    }

    static Result resultFor(int status, String body) {
        if (status == 200) return Result.SENT;
        if (status == 410 || (status == 400 && body.contains("BadDeviceToken"))) return Result.GONE;
        return Result.FAILED;
    }

    synchronized String providerToken() {
        Instant now = Instant.now();
        if (providerToken == null || providerTokenAt.plus(TOKEN_LIFETIME).isBefore(now)) {
            providerToken =
                    Jwts.builder()
                            .header()
                            .keyId(keyId)
                            .and()
                            .issuer(teamId)
                            .issuedAt(Date.from(now))
                            .signWith(key, Jwts.SIG.ES256)
                            .compact();
            providerTokenAt = now;
        }
        return providerToken;
    }

    private static PrivateKey parse(String p8) {
        if (p8 == null || p8.isBlank()) return null;
        try {
            return AppleTokenClient.parseP8(p8);
        } catch (Exception e) {
            log.error("APNS_KEY isn't a valid .p8 key; push notifications are off");
            return null;
        }
    }
}
