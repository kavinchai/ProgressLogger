package com.kavin.fitness.integration;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.kavin.fitness.service.CrashReportService;
import com.kavin.fitness.service.EmailService;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;

/** Crash reports from the app: one email per new crash in each version, never saying whose. */
class CrashReportFlowIT extends IntegrationTestBase {

    @Autowired private JdbcTemplate jdbcTemplate;
    @MockBean private EmailService email;

    private String token;

    @BeforeEach
    void setUp() throws Exception {
        jdbcTemplate.execute("TRUNCATE TABLE crash_report");
        token = registerAndGetToken("kavin", "pass1234");
    }

    private ResultActions send(Map<String, String> changes) throws Exception {
        Map<String, String> body =
                new HashMap<>(
                        Map.of(
                                "page", "History",
                                "appVersion", "1.0.5 (66)",
                                "device", "iOS 26.1",
                                "error", "TypeError: undefined is not an object",
                                "stack", "at History.jsx:214\nat History.jsx:88"));
        body.putAll(changes);
        return mockMvc.perform(
                post("/api/crashes")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)));
    }

    @Test
    void newCrash_isEmailed_withoutTheUsername() throws Exception {
        send(Map.of()).andExpect(status().isNoContent());

        ArgumentCaptor<String> text = ArgumentCaptor.forClass(String.class);
        verify(email).send(anyString(), eq("New crash on History"), text.capture());
        for (String part :
                new String[] {
                    "1.0.5 (66)", "iOS 26.1", "undefined is not an object", "History.jsx:214"
                }) {
            assertTrue(text.getValue().contains(part), part);
        }
        assertFalse(text.getValue().contains("kavin"));
    }

    @Test
    void sameCrash_isEmailedOncePerVersion() throws Exception {
        send(Map.of());
        send(Map.of("device", "iOS 18.7")).andExpect(status().isNoContent());
        verify(email, times(1)).send(any(), any(), any());

        send(Map.of("appVersion", "1.0.6 (67)"));
        send(Map.of("stack", "at Today.jsx:10", "page", "Today"));
        verify(email, times(3)).send(any(), any(), any());
    }

    @Test
    void aFloodOfCrashes_stopsAtTheDailyLimit() throws Exception {
        for (int i = 0; i < CrashReportService.MAX_PER_DAY + 5; i++) {
            send(Map.of("error", "Error: " + i)).andExpect(status().isNoContent());
        }
        verify(email, times(CrashReportService.MAX_PER_DAY)).send(any(), any(), any());
    }

    @Test
    void needsSigningIn_andSensibleSizes() throws Exception {
        send(Map.of("error", "x".repeat(501))).andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/crashes").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        verify(email, never()).send(any(), any(), any());
    }
}
