package com.kavin.fitness.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jws;
import io.jsonwebtoken.Jwts;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.spec.ECGenParameterSpec;
import java.util.Base64;
import org.junit.jupiter.api.Test;

class ApnsClientTest {

    private static final String TOPIC = "com.kavin.progresslog";

    @Test
    void theNotificationShowsTheTitleAndBodyWithSoundAndOpensTheBell() throws Exception {
        JsonNode payload =
                new ObjectMapper()
                        .readTree(
                                ApnsClient.payload("Friend Invite", "kavin wants to be friends."));

        assertThat(payload.at("/aps/alert/title").asText()).isEqualTo("Friend Invite");
        assertThat(payload.at("/aps/alert/body").asText()).isEqualTo("kavin wants to be friends.");
        assertThat(payload.at("/aps/sound").asText()).isEqualTo("default");
        assertThat(payload.at("/open").asText()).isEqualTo("notifications");
    }

    @Test
    void applesAnswerSaysWhetherTheTokenStillWorks() {
        assertThat(ApnsClient.resultFor(200, "")).isEqualTo(ApnsClient.Result.SENT);
        assertThat(ApnsClient.resultFor(410, "{\"reason\":\"Unregistered\"}"))
                .isEqualTo(ApnsClient.Result.GONE);
        assertThat(ApnsClient.resultFor(400, "{\"reason\":\"BadDeviceToken\"}"))
                .isEqualTo(ApnsClient.Result.GONE);
        assertThat(ApnsClient.resultFor(400, "{\"reason\":\"PayloadEmpty\"}"))
                .isEqualTo(ApnsClient.Result.FAILED);
        assertThat(ApnsClient.resultFor(500, "")).isEqualTo(ApnsClient.Result.FAILED);
    }

    @Test
    void theProviderTokenIsSignedWithTheKeyForTheTeam() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        KeyPair keys = generator.generateKeyPair();
        String p8 =
                "-----BEGIN PRIVATE KEY-----\n"
                        + Base64.getMimeEncoder().encodeToString(keys.getPrivate().getEncoded())
                        + "\n-----END PRIVATE KEY-----\n";

        ApnsClient client = new ApnsClient(p8, "KEY123", "TEAM456", TOPIC);
        Jws<Claims> jwt =
                Jwts.parser()
                        .verifyWith(keys.getPublic())
                        .build()
                        .parseSignedClaims(client.providerToken());

        assertThat(client.isEnabled()).isTrue();
        assertThat(jwt.getHeader().getKeyId()).isEqualTo("KEY123");
        assertThat(jwt.getHeader().getAlgorithm()).isEqualTo("ES256");
        assertThat(jwt.getPayload().getIssuer()).isEqualTo("TEAM456");
    }

    @Test
    void withoutAKeyItIsOff() {
        ApnsClient client = new ApnsClient("", "", "TEAM456", TOPIC);

        assertThat(client.isEnabled()).isFalse();
        assertThat(client.send("tok", false, "Title", "Body")).isEqualTo(ApnsClient.Result.FAILED);
    }
}
