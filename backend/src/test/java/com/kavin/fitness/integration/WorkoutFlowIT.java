package com.kavin.fitness.integration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

/**
 * A user logs a workout, adds exercises, renames the session, reads it back, and deletes it. A
 * second user cannot see or modify it.
 */
class WorkoutFlowIT extends IntegrationTestBase {

    private String token;

    @BeforeEach
    void setUp() throws Exception {
        token = registerAndGetToken("workoutuser_" + 1, "pass1234");
    }

    @Test
    void logWorkout_readBack_rename_delete() throws Exception {
        // 1. Log a workout with exercises
        String workout =
                """
            {
                "sessionDate": "2026-04-01",
                "sessionName": "Push Day",
                "exercises": [
                    {
                        "exerciseName": "Bench Press",
                        "sets": [
                            {"setNumber": 1, "reps": 8, "weightLbs": 135},
                            {"setNumber": 2, "reps": 6, "weightLbs": 135}
                        ]
                    }
                ]
            }
            """;

        MvcResult createResult =
                mockMvc.perform(
                                post("/api/workouts")
                                        .header("Authorization", "Bearer " + token)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(workout))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.sessionName").value("Push Day"))
                        .andExpect(jsonPath("$.exerciseSets").isArray())
                        .andExpect(jsonPath("$.exerciseSets.length()").value(2))
                        .andExpect(jsonPath("$.exerciseSets[0].exerciseName").value("Bench Press"))
                        .andReturn();

        long sessionId =
                objectMapper
                        .readTree(createResult.getResponse().getContentAsString())
                        .get("id")
                        .asLong();

        // 2. Read all workouts — should contain the one we just created
        mockMvc.perform(get("/api/workouts").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].sessionName").value("Push Day"));

        // 3. Rename the session
        mockMvc.perform(
                        patch("/api/workouts/" + sessionId + "/name")
                                .header("Authorization", "Bearer " + token)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"sessionName\": \"Upper Push\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sessionName").value("Upper Push"));

        // 4. Add another exercise to the same session
        String newExercise =
                """
            {
                "exerciseName": "OHP",
                "sets": [{"setNumber": 1, "reps": 10, "weightLbs": 65}]
            }
            """;

        mockMvc.perform(
                        post("/api/workouts/" + sessionId + "/exercises")
                                .header("Authorization", "Bearer " + token)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(newExercise))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.exerciseSets.length()").value(3));

        // 5. Delete an exercise
        mockMvc.perform(
                        delete("/api/workouts/" + sessionId + "/exercises")
                                .header("Authorization", "Bearer " + token)
                                .param("name", "OHP"))
                .andExpect(status().isNoContent());

        // Verify only Bench Press sets remain
        mockMvc.perform(get("/api/workouts").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$[0].exerciseSets.length()").value(2))
                .andExpect(jsonPath("$[0].exerciseSets[0].exerciseName").value("Bench Press"));

        // 6. Delete the session
        mockMvc.perform(
                        delete("/api/workouts/" + sessionId)
                                .header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());

        // Verify empty
        mockMvc.perform(get("/api/workouts").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void otherUser_cannotSeeOrDeleteWorkout() throws Exception {
        // User A logs a workout
        String workout =
                """
            {
                "sessionDate": "2026-04-02",
                "exercises": []
            }
            """;

        MvcResult result =
                mockMvc.perform(
                                post("/api/workouts")
                                        .header("Authorization", "Bearer " + token)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(workout))
                        .andExpect(status().isCreated())
                        .andReturn();

        long sessionId =
                objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();

        // User B registers
        String tokenB = registerAndGetToken("otheruser_" + 1, "pass5678");

        // User B sees no workouts
        mockMvc.perform(get("/api/workouts").header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        // User B cannot delete User A's workout
        mockMvc.perform(
                        delete("/api/workouts/" + sessionId)
                                .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isNotFound());
    }

    @Test
    void bodyweightSets_saveAndReadBack_withTheirExtraWeight() throws Exception {
        String workout =
                """
            {
                "sessionDate": "2026-04-02",
                "exercises": [
                    {
                        "exerciseName": "Dips",
                        "sets": [
                            {"setNumber": 1, "reps": 8, "weightLbs": 197, "bodyweight": true, "addedWeightLbs": 25},
                            {"setNumber": 2, "reps": 10, "weightLbs": 172, "bodyweight": true}
                        ]
                    },
                    {
                        "exerciseName": "Bench Press",
                        "sets": [{"setNumber": 1, "reps": 5, "weightLbs": 185}]
                    }
                ]
            }
            """;

        mockMvc.perform(
                        post("/api/workouts")
                                .header("Authorization", "Bearer " + token)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(workout))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/workouts").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath(
                                        "$[0].exerciseSets[?(@.exerciseName=='Dips' && @.setNumber==1)].bodyweight")
                                .value(true))
                .andExpect(
                        jsonPath(
                                        "$[0].exerciseSets[?(@.exerciseName=='Dips' && @.setNumber==1)].addedWeightLbs")
                                .value(25.0))
                .andExpect(
                        jsonPath(
                                        "$[0].exerciseSets[?(@.exerciseName=='Dips' && @.setNumber==2)].addedWeightLbs")
                                .value(org.hamcrest.Matchers.contains((Object) null)))
                .andExpect(
                        jsonPath("$[0].exerciseSets[?(@.exerciseName=='Bench Press')].bodyweight")
                                .value(false));
    }

    @Test
    void negativeExtraWeight_isRejected() throws Exception {
        String workout =
                """
            {
                "sessionDate": "2026-04-03",
                "exercises": [{"exerciseName": "Dips", "sets": [
                    {"setNumber": 1, "reps": 8, "weightLbs": 172, "bodyweight": true, "addedWeightLbs": -5}
                ]}]
            }
            """;
        mockMvc.perform(
                        post("/api/workouts")
                                .header("Authorization", "Bearer " + token)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(workout))
                .andExpect(status().isBadRequest());
    }

    /** 22.25 kg is 49.05 lbs: rounded to 49.1 it would read back as 22.27 kg. */
    @Test
    void aWeightTypedInKg_keepsItsHundredths() throws Exception {
        String workout =
                """
            {"sessionDate": "2026-04-03", "exercises": [{"exerciseName": "Dips", "sets": [
                {"setNumber": 1, "reps": 8, "weightLbs": 49.05, "bodyweight": true,
                 "addedWeightLbs": 2.76}]}]}
            """;
        logWorkout(token, workout);
        mockMvc.perform(get("/api/workouts").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$[0].exerciseSets[0].weightLbs").value(49.05))
                .andExpect(jsonPath("$[0].exerciseSets[0].addedWeightLbs").value(2.76));
    }

    @Test
    void anInclineTooBigToStore_isRejected() throws Exception {
        String workout =
                """
            {"sessionDate": "2026-04-03", "exercises": [{"exerciseName": "Incline Walk", "sets": [
                {"setNumber": 1, "reps": 0, "weightLbs": 0, "distanceMeters": 2414.0,
                 "durationSeconds": 1800, "inclinePercent": 1250}]}]}
            """;
        mockMvc.perform(
                        post("/api/workouts")
                                .header("Authorization", "Bearer " + token)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(workout))
                .andExpect(status().isBadRequest());
    }

    /** A save whose reply was lost is sent again when the phone is back online. */
    @Test
    void sendingTheSameWorkoutTwice_savesItOnce() throws Exception {
        String workout =
                """
            {"sessionDate": "2026-04-01", "sessionName": "Push Day", "clientId": "phone-1",
             "exercises": [{"exerciseName": "Bench Press",
                            "sets": [{"setNumber": 1, "reps": 8, "weightLbs": 135}]}]}
            """;
        long first = logWorkout(token, workout);
        long second = logWorkout(token, workout);
        assertEquals(first, second);
        mockMvc.perform(get("/api/workouts").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].exerciseSets.length()").value(1));

        // Someone else's workout with the same id is their own.
        String other = registerAndGetToken("workoutuser_2", "pass1234");
        assertNotEquals(first, logWorkout(other, workout));
    }

    private long logWorkout(String userToken, String workout) throws Exception {
        MvcResult result =
                mockMvc.perform(
                                post("/api/workouts")
                                        .header("Authorization", "Bearer " + userToken)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(workout))
                        .andExpect(status().isCreated())
                        .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    }

    private long logDay(String date, String... names) throws Exception {
        StringBuilder exercises = new StringBuilder();
        for (String name : names) {
            if (!exercises.isEmpty()) exercises.append(",");
            exercises.append(exerciseJson(name, null));
        }
        MvcResult result =
                mockMvc.perform(
                                post("/api/workouts")
                                        .header("Authorization", "Bearer " + token)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"sessionDate\": \"%s\", \"exercises\": [%s]}"
                                                        .formatted(date, exercises)))
                        .andExpect(status().isCreated())
                        .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    }

    private String exerciseJson(String name, String renamedFrom) {
        String from = renamedFrom == null ? "" : "\"renamedFrom\": \"" + renamedFrom + "\",";
        return "{\"exerciseName\": \"%s\", %s \"sets\": [{\"setNumber\": 1, \"reps\": 8, \"weightLbs\": 50}]}"
                .formatted(name, from);
    }

    private ResultActions rename(long sessionId, String from, String to) throws Exception {
        return mockMvc.perform(
                post("/api/workouts/" + sessionId + "/exercises")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(exerciseJson(to, from)));
    }

    @Test
    void renamingAnExercise_changesOnlyThatWorkout_andCanBeSentTwice() throws Exception {
        long day = logDay("2026-04-01", "push down");
        logDay("2026-04-02", "push down");

        for (int i = 0; i < 2; i++) {
            rename(day, "push down", "Tricep Pushdown")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.exerciseSets.length()").value(1))
                    .andExpect(jsonPath("$.exerciseSets[0].exerciseName").value("Tricep Pushdown"));
        }
        mockMvc.perform(get("/api/workouts").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$[1].exerciseSets[0].exerciseName").value("push down"));
    }

    @Test
    void renamingAnExercise_fixesItsCapitals() throws Exception {
        long day = logDay("2026-04-01", "push down");
        rename(day, "push down", "Push Down")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.exerciseSets.length()").value(1))
                .andExpect(jsonPath("$.exerciseSets[0].exerciseName").value("Push Down"));
    }

    @Test
    void aNameSavedShorter_canStillBeRenamedAndDeletedByTheOneTyped() throws Exception {
        long day = logDay("2026-04-01", "Bench Press");
        rename(day, "Bench Press", "Running")
                .andExpect(jsonPath("$.exerciseSets[0].exerciseName").value("Run"));
        rename(day, "Running", "Jogging").andExpect(jsonPath("$.exerciseSets.length()").value(1));
        rename(day, "Jogging", "Running").andExpect(jsonPath("$.exerciseSets.length()").value(1));
        mockMvc.perform(
                        delete("/api/workouts/" + day + "/exercises")
                                .header("Authorization", "Bearer " + token)
                                .param("name", "Running"))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/workouts/" + day).header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.exerciseSets.length()").value(0));
    }

    @Test
    void renamingAnExercise_toAnotherInTheWorkout_isRefusedAndLosesNothing() throws Exception {
        long day = logDay("2026-04-01", "Dips", "Squats");
        rename(day, "Dips", "Squats").andExpect(status().isBadRequest());
        rename(day, "Dips", "squat").andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/workouts/" + day).header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.exerciseSets.length()").value(2));
    }
}
