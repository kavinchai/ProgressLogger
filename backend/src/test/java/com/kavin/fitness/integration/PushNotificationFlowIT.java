package com.kavin.fitness.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.kavin.fitness.service.ApnsClient;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Push notifications for friends: a phone registers its device token, and invites and acceptances
 * are pushed to the other person's phones through Apple (ApnsClient, mocked here).
 */
class PushNotificationFlowIT extends IntegrationTestBase {

    @Autowired private JdbcTemplate jdbcTemplate;
    @MockBean private ApnsClient apns;

    private String kavin;
    private String sam;

    @BeforeEach
    void setUp() throws Exception {
        kavin = registerAndGetToken("kavin", "pass1234");
        sam = registerAndGetToken("sam_squats", "pass1234");
        when(apns.isEnabled()).thenReturn(true);
        when(apns.send(anyString(), anyBoolean(), anyString(), anyString()))
                .thenReturn(ApnsClient.Result.SENT);
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private void registerDevice(String jwt, String deviceToken) throws Exception {
        mockMvc.perform(
                        post("/api/notifications/device")
                                .header("Authorization", "Bearer " + jwt)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        objectMapper.writeValueAsString(
                                                Map.of("token", deviceToken, "sandbox", false))))
                .andExpect(status().isNoContent());
    }

    private ResultActions invite(String jwt, String username) throws Exception {
        return mockMvc.perform(
                post("/api/friends/invites")
                        .header("Authorization", "Bearer " + jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("username", username))));
    }

    private long incomingInviteId(String jwt) throws Exception {
        String json =
                mockMvc.perform(get("/api/friends").header("Authorization", "Bearer " + jwt))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        JsonNode invites = objectMapper.readTree(json).get("incoming");
        return invites.get(0).get("id").asLong();
    }

    private void verifyNothingSent() {
        verify(apns, never()).send(anyString(), anyBoolean(), anyString(), anyString());
    }

    // ── tests ────────────────────────────────────────────────────────────────

    @Test
    void anInviteIsPushedToTheInvitedPersonsPhone() throws Exception {
        registerDevice(sam, "tok-sam");

        invite(kavin, "sam_squats").andExpect(status().isCreated());

        verify(apns).send("tok-sam", false, "Friend Invite", "kavin wants to be friends.");
    }

    @Test
    void acceptingIsPushedToTheInviter() throws Exception {
        registerDevice(kavin, "tok-kavin");
        invite(kavin, "sam_squats").andExpect(status().isCreated());

        mockMvc.perform(
                        post("/api/friends/invites/" + incomingInviteId(sam) + "/accept")
                                .header("Authorization", "Bearer " + sam))
                .andExpect(status().isOk());

        verify(apns)
                .send("tok-kavin", false, "Invite Accepted", "You and sam_squats are now friends.");
    }

    @Test
    void invitingBackAcceptsAndIsPushedToTheFirstInviter() throws Exception {
        registerDevice(kavin, "tok-kavin");
        invite(kavin, "sam_squats").andExpect(status().isCreated());

        invite(sam, "kavin").andExpect(status().isOk());

        verify(apns)
                .send("tok-kavin", false, "Invite Accepted", "You and sam_squats are now friends.");
    }

    @Test
    void aRepeatedInviteIsOnlyPushedOnce() throws Exception {
        registerDevice(sam, "tok-sam");
        invite(kavin, "sam_squats").andExpect(status().isCreated());

        invite(kavin, "sam_squats").andExpect(status().isBadRequest());

        verify(apns, times(1)).send(anyString(), anyBoolean(), anyString(), anyString());
    }

    @Test
    void turningFriendNotificationsOffStopsThem() throws Exception {
        registerDevice(sam, "tok-sam");
        mockMvc.perform(
                        put("/api/notifications/settings")
                                .header("Authorization", "Bearer " + sam)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"friends\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.friends").value(false));
        mockMvc.perform(get("/api/notifications/settings").header("Authorization", "Bearer " + sam))
                .andExpect(jsonPath("$.friends").value(false));

        invite(kavin, "sam_squats").andExpect(status().isCreated());

        verifyNothingSent();
    }

    @Test
    void aPhoneSignedIntoAnotherAccountOnlyGetsTheNewAccountsNotifications() throws Exception {
        String lee = registerAndGetToken("lee", "pass1234");
        registerDevice(kavin, "tok-phone");
        registerDevice(sam, "tok-phone");

        invite(lee, "kavin").andExpect(status().isCreated());
        verifyNothingSent();

        invite(lee, "sam_squats").andExpect(status().isCreated());
        verify(apns).send("tok-phone", false, "Friend Invite", "lee wants to be friends.");
    }

    @Test
    void signingOutRemovesThePhone() throws Exception {
        registerDevice(sam, "tok-sam");

        mockMvc.perform(
                        delete("/api/notifications/device/tok-sam")
                                .header("Authorization", "Bearer " + sam))
                .andExpect(status().isNoContent());
        invite(kavin, "sam_squats").andExpect(status().isCreated());

        verifyNothingSent();
    }

    @Test
    void someoneElseCantRemoveYourPhone() throws Exception {
        registerDevice(sam, "tok-sam");

        mockMvc.perform(
                        delete("/api/notifications/device/tok-sam")
                                .header("Authorization", "Bearer " + kavin))
                .andExpect(status().isNoContent());
        invite(kavin, "sam_squats").andExpect(status().isCreated());

        verify(apns).send("tok-sam", false, "Friend Invite", "kavin wants to be friends.");
    }

    @Test
    void aTokenAppleRejectsIsForgotten() throws Exception {
        when(apns.send(anyString(), anyBoolean(), anyString(), anyString()))
                .thenReturn(ApnsClient.Result.GONE);
        registerDevice(sam, "tok-sam");

        invite(kavin, "sam_squats").andExpect(status().isCreated());

        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM device_token", Long.class))
                .isZero();
    }
}
