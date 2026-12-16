package com.kavin.fitness.integration;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

/** V30: incline walks logged as a lift, with every number in the name. */
class InclineWalkMigrationIT extends IntegrationTestBase {

    @Autowired private JdbcTemplate jdbc;

    @Test
    void movesTheNumbersOutOfAnOldInclineWalksName() throws Exception {
        String token = registerAndGetToken("walker", "pass1234");
        String workout =
                """
            {"sessionDate": "2026-11-09", "exercises": [
                {"exerciseName": "Old Walk", "sets": [{"setNumber": 1, "reps": 1, "weightLbs": 0}]},
                {"exerciseName": "Incline Press", "sets": [{"setNumber": 1, "reps": 5, "weightLbs": 95}]}
            ]}
            """;
        mockMvc.perform(
                        post("/api/workouts")
                                .header("Authorization", "Bearer " + token)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(workout))
                .andExpect(status().isCreated());
        jdbc.update(
                "UPDATE exercise_set SET exercise_name ="
                        + " 'Incline Walk (25 min, 3.0 mph, 12% incline)'"
                        + " WHERE exercise_name = 'Old Walk'");

        new ResourceDatabasePopulator(
                        new ClassPathResource("db/migration/V30__old_incline_walks.sql"))
                .execute(jdbc.getDataSource());

        String walk = "$[0].exerciseSets[?(@.exerciseName=='Incline Walk')]";
        String press = "$[0].exerciseSets[?(@.exerciseName=='Incline Press')]";
        mockMvc.perform(get("/api/workouts").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$[0].exerciseSets.length()").value(2))
                .andExpect(jsonPath(walk + ".durationSeconds").value(1500))
                .andExpect(jsonPath(walk + ".distanceMeters").value(2011.7))
                .andExpect(jsonPath(walk + ".inclinePercent").value(12.0))
                .andExpect(jsonPath(walk + ".reps").value(0))
                .andExpect(jsonPath(press + ".reps").value(5));
    }
}
