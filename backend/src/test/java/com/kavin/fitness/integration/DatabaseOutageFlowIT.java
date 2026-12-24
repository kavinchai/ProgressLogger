package com.kavin.fitness.integration;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.kavin.fitness.repository.UserRepository;
import com.kavin.fitness.security.JwtUtil;
import java.time.Duration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.MediaType;

/**
 * The database can't be reached. The app signs people out on a 401, so an outage must never look
 * like one: it's a 503, which the app treats like being offline.
 */
class DatabaseOutageFlowIT extends IntegrationTestBase {

    private static final String MESSAGE = "The server is having trouble. Try again in a minute.";

    @Autowired private JwtUtil jwtUtil;
    @MockBean private UserRepository userRepository;

    @BeforeEach
    void databaseDown() {
        DataAccessResourceFailureException down =
                new DataAccessResourceFailureException("Unable to acquire JDBC Connection");
        when(userRepository.findByUsername(anyString())).thenThrow(down);
        when(userRepository.findByApiKey(anyString())).thenThrow(down);
    }

    @Test
    void signedIn_getsUnavailable_notUnauthorized() throws Exception {
        String token = jwtUtil.generateToken("alice", Duration.ofHours(1));
        mockMvc.perform(get("/api/workouts").header("Authorization", "Bearer " + token))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.message").value(MESSAGE));
        mockMvc.perform(get("/api/workouts").header("X-API-Key", "some-key"))
                .andExpect(status().isServiceUnavailable());
    }

    @Test
    void signingIn_getsUnavailable_notAWrongPassword() throws Exception {
        mockMvc.perform(
                        post("/api/auth/login")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"username\": \"alice\", \"password\": \"pass1234\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.message").value(MESSAGE));
    }
}
