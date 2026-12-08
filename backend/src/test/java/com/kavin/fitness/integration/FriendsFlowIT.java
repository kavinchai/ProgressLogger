package com.kavin.fitness.integration;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.kavin.fitness.service.EmailService;
import java.time.LocalDate;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Friends: find by exact username, invite, accept / decline / cancel, remove (with undo), block and
 * report. The leaderboard and community calendar only show you and your friends.
 */
class FriendsFlowIT extends IntegrationTestBase {

    @Autowired private JdbcTemplate jdbcTemplate;
    @MockBean private EmailService email;

    private String kavin;
    private String sam;

    @BeforeEach
    void setUp() throws Exception {
        kavin = registerAndGetToken("kavin", "pass1234");
        sam = registerAndGetToken("sam_squats", "pass1234");
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private ResultActions lookup(String token, String username) throws Exception {
        return mockMvc.perform(
                get("/api/friends/lookup")
                        .param("username", username)
                        .header("Authorization", "Bearer " + token));
    }

    private ResultActions invite(String token, String username) throws Exception {
        return mockMvc.perform(
                post("/api/friends/invites")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("username", username))));
    }

    private JsonNode friends(String token) throws Exception {
        String json =
                mockMvc.perform(get("/api/friends").header("Authorization", "Bearer " + token))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return objectMapper.readTree(json);
    }

    private ResultActions postAs(String token, String url) throws Exception {
        return mockMvc.perform(post(url).header("Authorization", "Bearer " + token));
    }

    private ResultActions postJson(String token, String url, Object body) throws Exception {
        return mockMvc.perform(
                post(url)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)));
    }

    private ResultActions deleteAs(String token, String url) throws Exception {
        return mockMvc.perform(delete(url).header("Authorization", "Bearer " + token));
    }

    private long incomingInviteId(String token) throws Exception {
        return friends(token).get("incoming").get(0).get("id").asLong();
    }

    private void makeFriends(String inviterToken, String inviteeToken, String inviteeName)
            throws Exception {
        invite(inviterToken, inviteeName).andExpect(status().isCreated());
        postAs(inviteeToken, "/api/friends/invites/" + incomingInviteId(inviteeToken) + "/accept")
                .andExpect(status().isOk());
    }

    private void logBench(String token, double weight) throws Exception {
        String body =
                String.format(
                        """
            {"sessionName": "Push", "sessionDate": "%s",
             "exercises": [{"exerciseName": "Bench Press",
               "sets": [{"setNumber": 1, "reps": 5, "weightLbs": %s}]}]}
            """,
                        LocalDate.now(), weight);
        mockMvc.perform(
                        post("/api/workouts")
                                .header("Authorization", "Bearer " + token)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(body))
                .andExpect(status().isCreated());
    }

    // ── finding someone ──────────────────────────────────────────────────────

    @Test
    void lookup_findsExactUsername_ignoringCapitals() throws Exception {
        lookup(kavin, "Sam_Squats")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("sam_squats"))
                .andExpect(jsonPath("$.relation").value("NONE"))
                .andExpect(jsonPath("$.memberSince").exists());
    }

    @Test
    void lookup_unknownUsername_saysNoOneHasIt() throws Exception {
        lookup(kavin, "samsquat")
                .andExpect(status().isNotFound())
                .andExpect(
                        jsonPath("$.message")
                                .value(
                                        "No one has the username “samsquat”. Check the spelling"
                                                + " with your friend."));
    }

    @Test
    void lookup_doesNotMatchPartOfAName() throws Exception {
        lookup(kavin, "sam").andExpect(status().isNotFound());
    }

    @Test
    void lookup_yourself_isSelf() throws Exception {
        lookup(kavin, "KAVIN")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.relation").value("SELF"));
    }

    @Test
    void lookup_needsSignIn() throws Exception {
        mockMvc.perform(get("/api/friends/lookup").param("username", "sam_squats"))
                .andExpect(status().isUnauthorized());
    }

    // ── inviting ─────────────────────────────────────────────────────────────

    @Test
    void invite_showsAsSentForYouAndIncomingForThem() throws Exception {
        invite(kavin, "SAM_SQUATS")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value("sam_squats"));

        JsonNode mine = friends(kavin);
        org.junit.jupiter.api.Assertions.assertEquals(
                "sam_squats", mine.get("sent").get(0).get("username").asText());
        JsonNode theirs = friends(sam);
        org.junit.jupiter.api.Assertions.assertEquals(
                "kavin", theirs.get("incoming").get(0).get("username").asText());
        org.junit.jupiter.api.Assertions.assertEquals(1, theirs.get("badge").asInt());

        lookup(kavin, "sam_squats").andExpect(jsonPath("$.relation").value("SENT"));
        lookup(sam, "kavin").andExpect(jsonPath("$.relation").value("RECEIVED"));
    }

    @Test
    void invite_twice_isRefused() throws Exception {
        invite(kavin, "sam_squats").andExpect(status().isCreated());
        invite(kavin, "sam_squats")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("You already invited sam_squats."));
    }

    @Test
    void invite_yourself_isRefused() throws Exception {
        invite(kavin, "kavin")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("That's you."));
    }

    @Test
    void invite_unknownUser_isNotFound() throws Exception {
        invite(kavin, "nobody_here").andExpect(status().isNotFound());
    }

    @Test
    void invite_whenTheyAlreadyInvitedYou_makesYouFriends() throws Exception {
        invite(sam, "kavin").andExpect(status().isCreated());

        invite(kavin, "sam_squats").andExpect(status().isOk());

        lookup(kavin, "sam_squats").andExpect(jsonPath("$.relation").value("FRIENDS"));
        org.junit.jupiter.api.Assertions.assertEquals(
                "kavin", friends(sam).get("friends").get(0).get("username").asText());
    }

    @Test
    void invite_atMostTwentyWaiting() throws Exception {
        for (int i = 0; i < 20; i++) {
            registerAndGetToken("lifter" + i, "pass1234");
            invite(kavin, "lifter" + i).andExpect(status().isCreated());
        }
        registerAndGetToken("lifter20", "pass1234");

        invite(kavin, "lifter20")
                .andExpect(status().isBadRequest())
                .andExpect(
                        jsonPath("$.message")
                                .value(
                                        "You have 20 invites waiting. Cancel some or wait for"
                                                + " answers."));
    }

    @Test
    void invite_expiresAfterThirtyDays() throws Exception {
        invite(kavin, "sam_squats").andExpect(status().isCreated());
        jdbcTemplate.update("UPDATE friendship SET created_at = NOW() - INTERVAL '31 days'");

        org.junit.jupiter.api.Assertions.assertEquals(0, friends(sam).get("incoming").size());
        org.junit.jupiter.api.Assertions.assertEquals(0, friends(kavin).get("sent").size());
        lookup(kavin, "sam_squats").andExpect(jsonPath("$.relation").value("NONE"));
        invite(kavin, "sam_squats").andExpect(status().isCreated());
    }

    // ── answering ────────────────────────────────────────────────────────────

    @Test
    void accept_makesFriendsBothWays_andTellsTheInviter() throws Exception {
        makeFriends(kavin, sam, "sam_squats");

        JsonNode mine = friends(kavin);
        org.junit.jupiter.api.Assertions.assertEquals(
                "sam_squats", mine.get("friends").get(0).get("username").asText());
        org.junit.jupiter.api.Assertions.assertEquals(
                "sam_squats", mine.get("activity").get(0).get("username").asText());
        org.junit.jupiter.api.Assertions.assertFalse(
                mine.get("activity").get(0).get("seen").asBoolean());
        org.junit.jupiter.api.Assertions.assertEquals(1, mine.get("badge").asInt());
        org.junit.jupiter.api.Assertions.assertEquals(
                "kavin", friends(sam).get("friends").get(0).get("username").asText());
        org.junit.jupiter.api.Assertions.assertEquals(0, friends(sam).get("badge").asInt());

        postAs(kavin, "/api/friends/seen").andExpect(status().isNoContent());
        org.junit.jupiter.api.Assertions.assertEquals(0, friends(kavin).get("badge").asInt());
        org.junit.jupiter.api.Assertions.assertTrue(
                friends(kavin).get("activity").get(0).get("seen").asBoolean());
    }

    @Test
    void decline_removesTheInviteQuietly_andTheyCanInviteAgain() throws Exception {
        invite(kavin, "sam_squats").andExpect(status().isCreated());

        postAs(sam, "/api/friends/invites/" + incomingInviteId(sam) + "/decline")
                .andExpect(status().isNoContent());

        org.junit.jupiter.api.Assertions.assertEquals(0, friends(sam).get("incoming").size());
        org.junit.jupiter.api.Assertions.assertEquals(0, friends(kavin).get("sent").size());
        org.junit.jupiter.api.Assertions.assertEquals(0, friends(kavin).get("activity").size());
        invite(kavin, "sam_squats").andExpect(status().isCreated());
    }

    @Test
    void cancel_byTheInviter_removesIt() throws Exception {
        invite(kavin, "sam_squats").andExpect(status().isCreated());
        long id = friends(kavin).get("sent").get(0).get("id").asLong();

        deleteAs(kavin, "/api/friends/invites/" + id).andExpect(status().isNoContent());

        org.junit.jupiter.api.Assertions.assertEquals(0, friends(sam).get("incoming").size());
    }

    @Test
    void someoneElse_cannotAnswerOrCancelYourInvite() throws Exception {
        String other = registerAndGetToken("other", "pass1234");
        invite(kavin, "sam_squats").andExpect(status().isCreated());
        long id = incomingInviteId(sam);

        postAs(other, "/api/friends/invites/" + id + "/accept").andExpect(status().isNotFound());
        postAs(kavin, "/api/friends/invites/" + id + "/accept").andExpect(status().isNotFound());
        deleteAs(sam, "/api/friends/invites/" + id).andExpect(status().isNotFound());
    }

    // ── removing ─────────────────────────────────────────────────────────────

    @Test
    void remove_endsTheFriendshipForBoth_andUndoBringsItBack() throws Exception {
        makeFriends(kavin, sam, "sam_squats");

        deleteAs(kavin, "/api/friends/sam_squats").andExpect(status().isNoContent());
        org.junit.jupiter.api.Assertions.assertEquals(0, friends(kavin).get("friends").size());
        org.junit.jupiter.api.Assertions.assertEquals(0, friends(sam).get("friends").size());

        postAs(kavin, "/api/undo").andExpect(status().isOk());
        org.junit.jupiter.api.Assertions.assertEquals(
                "sam_squats", friends(kavin).get("friends").get(0).get("username").asText());
        org.junit.jupiter.api.Assertions.assertEquals(
                "kavin", friends(sam).get("friends").get(0).get("username").asText());
    }

    // ── blocking and reporting ───────────────────────────────────────────────

    @Test
    void block_removesTheFriendship_andHidesYouFromThem() throws Exception {
        makeFriends(kavin, sam, "sam_squats");

        postJson(kavin, "/api/friends/blocks", Map.of("username", "sam_squats"))
                .andExpect(status().isNoContent());

        org.junit.jupiter.api.Assertions.assertEquals(0, friends(kavin).get("friends").size());
        org.junit.jupiter.api.Assertions.assertEquals(
                "sam_squats", friends(kavin).get("blocked").get(0).get("username").asText());
        // To sam, kavin looks like a username that doesn't exist.
        lookup(sam, "kavin").andExpect(status().isNotFound());
        invite(sam, "kavin").andExpect(status().isNotFound());
        lookup(kavin, "sam_squats").andExpect(jsonPath("$.relation").value("BLOCKED"));
        invite(kavin, "sam_squats").andExpect(status().isBadRequest());
    }

    @Test
    void block_dropsAnInviteEitherWay() throws Exception {
        invite(sam, "kavin").andExpect(status().isCreated());

        postJson(kavin, "/api/friends/blocks", Map.of("username", "sam_squats"))
                .andExpect(status().isNoContent());

        org.junit.jupiter.api.Assertions.assertEquals(0, friends(kavin).get("incoming").size());
        org.junit.jupiter.api.Assertions.assertEquals(0, friends(sam).get("sent").size());
    }

    @Test
    void unblock_letsThemFindYouAgain() throws Exception {
        postJson(kavin, "/api/friends/blocks", Map.of("username", "sam_squats"))
                .andExpect(status().isNoContent());

        deleteAs(kavin, "/api/friends/blocks/sam_squats").andExpect(status().isNoContent());

        org.junit.jupiter.api.Assertions.assertEquals(0, friends(kavin).get("blocked").size());
        lookup(sam, "kavin").andExpect(status().isOk());
    }

    @Test
    void report_savesTheReport_andBlocks() throws Exception {
        makeFriends(kavin, sam, "sam_squats");

        postJson(
                        kavin,
                        "/api/friends/reports",
                        Map.of("username", "sam_squats", "reason", "Offensive username"))
                .andExpect(status().isNoContent());

        org.junit.jupiter.api.Assertions.assertEquals(
                1,
                jdbcTemplate.queryForObject(
                        "SELECT COUNT(*) FROM user_report WHERE reason = 'Offensive username'",
                        Integer.class));
        org.junit.jupiter.api.Assertions.assertEquals(0, friends(kavin).get("friends").size());
        lookup(sam, "kavin").andExpect(status().isNotFound());
        org.mockito.Mockito.verify(email)
                .send(
                        org.mockito.ArgumentMatchers.anyString(),
                        org.mockito.ArgumentMatchers.eq("Progress Logger report: sam_squats"),
                        org.mockito.ArgumentMatchers.contains("Reason: Offensive username"));
    }

    @Test
    void report_needsAReason() throws Exception {
        postJson(kavin, "/api/friends/reports", Map.of("username", "sam_squats", "reason", ""))
                .andExpect(status().isBadRequest());
    }

    // ── what friends see ─────────────────────────────────────────────────────

    @Test
    void sharingSwitches_startOn() throws Exception {
        mockMvc.perform(get("/api/profile/privacy").header("Authorization", "Bearer " + kavin))
                .andExpect(jsonPath("$.shareData").value(true))
                .andExpect(jsonPath("$.shareCalendar").value(true));
    }

    @Test
    void leaderboard_showsOnlyYouAndYourFriends() throws Exception {
        String stranger = registerAndGetToken("stranger", "pass1234");
        logBench(kavin, 205);
        logBench(sam, 245);
        logBench(stranger, 315);

        mockMvc.perform(get("/api/leaderboard").header("Authorization", "Bearer " + kavin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.exercises[0].entries", hasSize(1)))
                .andExpect(jsonPath("$.exercises[0].entries[0].username").value("kavin"));

        makeFriends(kavin, sam, "sam_squats");

        mockMvc.perform(get("/api/leaderboard").header("Authorization", "Bearer " + kavin))
                .andExpect(
                        jsonPath("$.exercises[0].entries[*].username")
                                .value(contains("sam_squats", "kavin")));
        mockMvc.perform(get("/api/leaderboard").header("Authorization", "Bearer " + sam))
                .andExpect(
                        jsonPath("$.exercises[0].entries[*].username")
                                .value(contains("sam_squats", "kavin")));
    }

    @Test
    void leaderboard_leavesOutAFriendWhoTurnedSharingOff() throws Exception {
        makeFriends(kavin, sam, "sam_squats");
        logBench(kavin, 205);
        logBench(sam, 245);
        mockMvc.perform(
                        put("/api/profile/privacy")
                                .header("Authorization", "Bearer " + sam)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"shareData\": false, \"shareCalendar\": true}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/leaderboard").header("Authorization", "Bearer " + kavin))
                .andExpect(jsonPath("$.exercises[0].entries[*].username").value(contains("kavin")));
    }

    @Test
    void calendar_showsOnlyYouAndYourFriends() throws Exception {
        String stranger = registerAndGetToken("stranger", "pass1234");
        makeFriends(kavin, sam, "sam_squats");
        logBench(sam, 245);
        logBench(stranger, 315);

        mockMvc.perform(get("/api/shared-calendar").header("Authorization", "Bearer " + kavin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entries[?(@.username == 'sam_squats')]", hasSize(1)))
                .andExpect(jsonPath("$.entries[?(@.username == 'stranger')]", hasSize(0)));
    }

    @Test
    void leaderboardAndCalendar_needSignIn() throws Exception {
        mockMvc.perform(get("/api/leaderboard")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/shared-calendar")).andExpect(status().isUnauthorized());
    }

    // ── usernames ────────────────────────────────────────────────────────────

    @Test
    void signUp_refusesAUsernameThatDiffersOnlyInCapitals() throws Exception {
        mockMvc.perform(
                        post("/api/auth/register")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        objectMapper.writeValueAsString(
                                                Map.of(
                                                        "username", "Sam_Squats",
                                                        "password", "pass1234",
                                                        "email", "other@test.com"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Username already taken."));
    }

    @Test
    void changingUsername_refusesOneThatDiffersOnlyInCapitals_butAllowsRecasingYourOwn()
            throws Exception {
        mockMvc.perform(
                        put("/api/profile/credentials")
                                .header("Authorization", "Bearer " + kavin)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"currentPassword\": \"pass1234\", \"newUsername\":"
                                                + " \"SAM_SQUATS\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Username already taken."));

        mockMvc.perform(
                        put("/api/profile/credentials")
                                .header("Authorization", "Bearer " + kavin)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"currentPassword\": \"pass1234\", \"newUsername\":"
                                                + " \"Kavin\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void deletingAnAccount_removesItsFriendships() throws Exception {
        makeFriends(kavin, sam, "sam_squats");

        postJson(sam, "/api/profile/delete-account", Map.of("password", "pass1234"))
                .andExpect(status().isNoContent());

        org.junit.jupiter.api.Assertions.assertEquals(0, friends(kavin).get("friends").size());
    }
}
