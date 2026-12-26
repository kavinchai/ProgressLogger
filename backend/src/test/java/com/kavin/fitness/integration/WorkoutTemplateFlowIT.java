package com.kavin.fitness.integration;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.Arrays;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** Everyone starts with Push, Pull and Legs, and changes only their own templates. */
class WorkoutTemplateFlowIT extends IntegrationTestBase {

    private String token;

    @BeforeEach
    void setUp() throws Exception {
        token = registerAndGetToken("templateuser", "pass1234");
    }

    private ResultActions getTemplates(String as) throws Exception {
        return mockMvc.perform(
                        get("/api/workout-templates").header("Authorization", "Bearer " + as))
                .andExpect(status().isOk());
    }

    private ResultActions saveTemplates(String json) throws Exception {
        return mockMvc.perform(
                put("/api/workout-templates")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json));
    }

    private void logWorkout(String date, String name, String... exercises) throws Exception {
        String sets =
                Arrays.stream(exercises)
                        .map(
                                e ->
                                        """
                                        {"exerciseName": "%s", "sets": [
                                          {"setNumber": 1, "reps": 8, "weightLbs": 100},
                                          {"setNumber": 2, "reps": 8, "weightLbs": 100}]}
                                        """
                                                .formatted(e))
                        .collect(Collectors.joining(","));
        mockMvc.perform(
                        post("/api/workouts")
                                .header("Authorization", "Bearer " + token)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {"sessionDate": "%s", "sessionName": "%s", "exercises": [%s]}
                                        """
                                                .formatted(date, name, sets)))
                .andExpect(status().isCreated());
    }

    @Test
    void newUser_startsWithPushPullLegs() throws Exception {
        getTemplates(token)
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].name").value("Push"))
                .andExpect(jsonPath("$[0].exercises[0]").value("Bench Press"))
                .andExpect(jsonPath("$[1].name").value("Pull"))
                .andExpect(jsonPath("$[2].name").value("Legs"));
    }

    @Test
    void someoneWhoLogsPush_startsFromTheirLastPush_whichLaterWorkoutsDontChange()
            throws Exception {
        logWorkout("2026-12-01", "Push", "Dips");
        logWorkout("2026-12-08", "push ", "Overhead Press", "Cable Flys");
        logWorkout("2026-12-10", "Push", new String[0]);

        getTemplates(token)
                .andExpect(jsonPath("$[0].name").value("Push"))
                .andExpect(jsonPath("$[0].exercises.length()").value(2))
                .andExpect(jsonPath("$[0].exercises[0]").value("Overhead Press"))
                .andExpect(jsonPath("$[0].exercises[1]").value("Cable Flys"))
                .andExpect(jsonPath("$[1].exercises[0]").value("Lat Pulldowns"));

        // Skipping an exercise one day leaves the template alone.
        logWorkout("2026-12-15", "Push", "Overhead Press");
        getTemplates(token).andExpect(jsonPath("$[0].exercises.length()").value(2));
    }

    @Test
    void changes_areKept_andOnlyForThatUser() throws Exception {
        saveTemplates(
                        """
                        {"templates": [{"name": " Arm Day ", "exercises": ["Bicep Curls", "Dips"]}]}
                        """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Arm Day"));

        getTemplates(token)
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Arm Day"))
                .andExpect(jsonPath("$[0].exercises[1]").value("Dips"));

        getTemplates(registerAndGetToken("othertemplateuser", "pass1234"))
                .andExpect(jsonPath("$.length()").value(3));

        // Deleting them all doesn't bring the first three back.
        saveTemplates("{\"templates\": []}").andExpect(status().isOk());
        getTemplates(token).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void aTemplateWithoutAName_isTurnedDown() throws Exception {
        saveTemplates("{\"templates\": [{\"name\": \" \", \"exercises\": [\"Dips\"]}]}")
                .andExpect(status().isBadRequest());
        saveTemplates("{\"templates\": [{\"name\": \"Arms\", \"exercises\": [\"\"]}]}")
                .andExpect(status().isBadRequest());
    }
}
