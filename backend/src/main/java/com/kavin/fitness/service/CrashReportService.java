package com.kavin.fitness.service;

import com.kavin.fitness.dto.CrashReportRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Emails each new crash once per app version. */
@Slf4j
@Service
public class CrashReportService {

    /** So one bad release, or someone misusing this, can't flood the inbox. */
    public static final int MAX_PER_DAY = 20;

    private final JdbcTemplate jdbcTemplate;
    private final EmailService emailService;
    private final String reportEmail;

    public CrashReportService(
            JdbcTemplate jdbcTemplate,
            EmailService emailService,
            @Value("${app.reports.email:}") String reportEmail) {
        this.jdbcTemplate = jdbcTemplate;
        this.emailService = emailService;
        this.reportEmail = reportEmail;
    }

    public void report(CrashReportRequest crash) {
        Integer today =
                jdbcTemplate.queryForObject(
                        "SELECT COUNT(*) FROM crash_report"
                                + " WHERE created_at > now() - INTERVAL '1 day'",
                        Integer.class);
        if (today != null && today >= MAX_PER_DAY) {
            log.warn("Crash report skipped: {} new ones in the last day", today);
            return;
        }
        int added =
                jdbcTemplate.update(
                        "INSERT INTO crash_report (fingerprint) VALUES (?) ON CONFLICT DO NOTHING",
                        fingerprint(crash));
        if (added == 0) return;

        // Kept here too, in case the email doesn't get through.
        log.warn("Crash {}", crash.toString().replaceAll("\\s+", " "));
        if (reportEmail.isBlank()) return;
        emailService.send(
                reportEmail,
                "New crash on " + crash.page(),
                """
                %s crashed and showed the error screen.

                Page: %s
                App: %s
                Device: %s

                %s
                %s

                You won't get another email about this crash in this version.
                """
                        .formatted(
                                crash.page(),
                                crash.page(),
                                crash.appVersion(),
                                crash.device(),
                                crash.error(),
                                crash.stack()));
    }

    /** The same for the same crash in the same version, whatever the phone. */
    private static String fingerprint(CrashReportRequest crash) {
        String where = crash.stack().lines().findFirst().orElse("");
        String key = String.join("\n", crash.appVersion(), crash.error(), where);
        try {
            return HexFormat.of()
                    .formatHex(
                            MessageDigest.getInstance("SHA-256")
                                    .digest(key.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
