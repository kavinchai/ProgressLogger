package com.kavin.fitness.integration;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.LocalDate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/**
 * Verifies the shared-calendar opt-in contract:
 *
 * <p>- GET /api/profile/privacy returns the new shareCalendar field alongside shareData. - PUT
 * /api/profile/privacy persists shareCalendar independently of shareData. - GET
 * /api/shared-calendar needs sign-in and only includes workouts from you and your friends who keep
 * shareCalendar=true.
 */
class SharedCalendarFlowIT extends IntegrationTestBase {

    private String aliceToken;
    private String bobToken;

    @BeforeEach
    void setUp() throws Exception {
        aliceToken = registerAndGetToken("calendar_alice", "pass1234");
        bobToken = registerAndGetToken("calendar_bob", "pass1234");
    }

    @Test
    void privacyEndpoint_includesShareCalendarFlag_andDefaultsTrue() throws Exception {
        mockMvc.perform(get("/api/profile/privacy").header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shareData").value(true))
                .andExpect(jsonPath("$.shareCalendar").value(true));
    }

    @Test
    void privacyEndpoint_persistsShareCalendarIndependentlyOfShareData() throws Exception {
        // Toggle ONLY shareCalendar on
        mockMvc.perform(
                        put("/api/profile/privacy")
                                .header("Authorization", "Bearer " + aliceToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                            {"shareData": false, "shareCalendar": true}
                        """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shareData").value(false))
                .andExpect(jsonPath("$.shareCalendar").value(true));

        // Read back
        mockMvc.perform(get("/api/profile/privacy").header("Authorization", "Bearer " + aliceToken))
                .andExpect(jsonPath("$.shareData").value(false))
                .andExpect(jsonPath("$.shareCalendar").value(true));
    }

    @Test
    void sharedCalendarEndpoint_onlyShowsFriendsWhoShare() throws Exception {
        String today = LocalDate.now().toString();
        String yesterday = LocalDate.now().minusDays(1).toString();
        makeFriends();

        // Alice keeps calendar sharing on and logs a workout
        seedLiftingWorkout(aliceToken, today, "Bench Press", 185, 5);

        // Bob turns calendar sharing off, but logs a workout
        mockMvc.perform(
                        put("/api/profile/privacy")
                                .header("Authorization", "Bearer " + bobToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"shareData\": true, \"shareCalendar\": false}"))
                .andExpect(status().isOk());
        seedLiftingWorkout(bobToken, yesterday, "Squats", 225, 3);

        mockMvc.perform(get("/api/shared-calendar").header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entries[?(@.username == 'calendar_alice')]", hasSize(1)))
                // Bob still sees his own days, marked as not shared
                .andExpect(jsonPath("$.entries[?(@.username == 'calendar_bob')]", hasSize(1)))
                .andExpect(jsonPath("$.sharing").value(false))
                .andExpect(jsonPath("$.entries[0].sessionDate").value(today))
                .andExpect(jsonPath("$.entries[0].sessionName").value("Test"))
                .andExpect(jsonPath("$.entries[0].sets", hasSize(1)))
                .andExpect(jsonPath("$.entries[0].sets[0].exerciseName").value("Bench Press"))
                .andExpect(jsonPath("$.entries[0].sets[0].reps").value(5))
                .andExpect(jsonPath("$.entries[0].sets[0].weightLbs").value(185.0));

        // ...but Alice, his friend, doesn't
        mockMvc.perform(get("/api/shared-calendar").header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entries[?(@.username == 'calendar_bob')]", hasSize(0)));
    }

    @Test
    void sharedCalendarEndpoint_excludesUserAfterTheyOptOut() throws Exception {
        String today = LocalDate.now().toString();
        makeFriends();

        // Sharing is on by default: log, verify present
        seedLiftingWorkout(aliceToken, today, "Deadlift", 315, 1);

        mockMvc.perform(get("/api/shared-calendar").header("Authorization", "Bearer " + bobToken))
                .andExpect(jsonPath("$.entries[?(@.username == 'calendar_alice')]", hasSize(1)));

        // Opt out
        mockMvc.perform(
                        put("/api/profile/privacy")
                                .header("Authorization", "Bearer " + aliceToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"shareData\": false, \"shareCalendar\": false}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/shared-calendar").header("Authorization", "Bearer " + bobToken))
                .andExpect(jsonPath("$.entries[?(@.username == 'calendar_alice')]", hasSize(0)));
    }

    /** Alice invites Bob and Bob accepts. */
    private void makeFriends() throws Exception {
        mockMvc.perform(
                        post("/api/friends/invites")
                                .header("Authorization", "Bearer " + aliceToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"username\": \"calendar_bob\"}"))
                .andExpect(status().isCreated());
        String json =
                mockMvc.perform(get("/api/friends").header("Authorization", "Bearer " + bobToken))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        long id = objectMapper.readTree(json).get("incoming").get(0).get("id").asLong();
        mockMvc.perform(
                        post("/api/friends/invites/" + id + "/accept")
                                .header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isOk());
    }

    private void seedLiftingWorkout(
            String token, String date, String exercise, double weightLbs, int reps)
            throws Exception {
        String body =
                String.format(
                        """
            {
              "sessionName": "Test",
              "sessionDate": "%s",
              "exercises": [{
                "exerciseName": "%s",
                "sets": [{"setNumber": 1, "reps": %d, "weightLbs": %s}]
              }]
            }
            """,
                        date, exercise, reps, weightLbs);

        mockMvc.perform(
                        post("/api/workouts")
                                .header("Authorization", "Bearer " + token)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(body))
                .andExpect(status().isCreated());
    }
}
