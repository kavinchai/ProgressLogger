package com.kavin.fitness.e2e.support;

import org.testng.Reporter;

import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/**
 * Lightweight HTTP client that logs in to the backend and exposes helpers to
 * seed workouts, weight, steps, and meals. Holds the JWT cookie via a
 * CookieManager scoped to this HttpClient instance — no JVM-wide side effects.
 *
 * Fail-fast: login() and each seed method throw on non-2xx responses so test
 * setup fails with an actionable error instead of leaving the UI empty and
 * producing a confusing "sidebar not visible" assertion failure downstream.
 */
public class TestApiClient {
    private static final String JWT_COOKIE = "jwt";

    private final String apiUrl;
    private final HttpClient http;
    private final CookieManager cookieManager;

    public TestApiClient(String apiUrl) {
        this.apiUrl = apiUrl;
        this.cookieManager = new CookieManager();
        this.cookieManager.setCookiePolicy(CookiePolicy.ACCEPT_ALL);
        this.http = HttpClient.newBuilder().cookieHandler(this.cookieManager).build();
    }

    /** Login. Throws if the response is not 2xx so test setup fails loudly. */
    public void login(String username, String password) {
        String body = "{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}";
        HttpResponse<String> resp = post("/auth/login", body);
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new IllegalStateException("TestApiClient login failed: HTTP "
                    + resp.statusCode() + " body=" + resp.body()
                    + " (apiUrl=" + apiUrl + ", username=" + username + ")");
        }

        // The CookieManager refuses to store a Secure cookie when apiUrl is http://,
        // so a 2xx login can still leave the client unauthenticated. Detect that
        // here instead of letting the next call die with a confusing 401.
        boolean hasJwt = cookieManager.getCookieStore().getCookies().stream()
                .anyMatch(c -> JWT_COOKIE.equals(c.getName()) && !c.getValue().isEmpty());
        if (!hasJwt) {
            String setCookie = resp.headers().firstValue("set-cookie").orElse("<none>");
            throw new IllegalStateException(
                    "TestApiClient login returned HTTP " + resp.statusCode()
                            + " but no '" + JWT_COOKIE + "' cookie was stored. "
                            + "This usually means the backend issued a Secure cookie "
                            + "while apiUrl is http:// (set COOKIE_SECURE=false for "
                            + "the dev/CI backend). Set-Cookie header: " + setCookie
                            + " (apiUrl=" + apiUrl + ")");
        }
    }

    public void logLiftingWorkout(String sessionDate, String sessionName, String exerciseName,
                                  double weightLbs, int reps) {
        String body = "{"
                + "\"sessionName\":\"" + sessionName + "\","
                + "\"sessionDate\":\"" + sessionDate + "\","
                + "\"exercises\":[{"
                + "\"exerciseName\":\"" + exerciseName + "\","
                + "\"sets\":[{\"setNumber\":1,\"reps\":" + reps + ",\"weightLbs\":" + weightLbs + "}]"
                + "}]}";
        assertOk(post("/workouts", body), "seed lifting workout " + exerciseName + " on " + sessionDate);
    }

    public void logWeight(String date, double weightLbs) {
        String body = "{\"logDate\":\"" + date + "\",\"weightLbs\":" + weightLbs + "}";
        assertOk(post("/weight", body), "seed weight on " + date);
    }

    public void logSteps(String date, int steps) {
        String body = "{\"logDate\":\"" + date + "\",\"steps\":" + steps + "}";
        assertOk(post("/steps", body), "seed steps on " + date);
    }

    /** Delete all workout sessions for a given date. No-op if none exist. */
    public void deleteWorkoutsOnDate(String date) {
        HttpResponse<String> list = get("/workouts?date=" + date);
        if (list.statusCode() >= 300) {
            Reporter.log("WARN: list workouts " + date + " -> HTTP " + list.statusCode(), true);
            return;
        }
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"id\"\\s*:\\s*(\\d+)").matcher(list.body());
        while (m.find()) {
            HttpResponse<String> r = delete("/workouts/" + m.group(1));
            if (r.statusCode() >= 300) {
                Reporter.log("WARN: delete workout " + m.group(1) + " -> HTTP " + r.statusCode(), true);
            }
        }
    }

    /** Delete the sessions on a date with the given name; other sessions that day are kept. */
    public void deleteWorkoutsOnDate(String date, String sessionName) {
        HttpResponse<String> list = get("/workouts?date=" + date);
        if (list.statusCode() >= 300) {
            Reporter.log("WARN: list workouts " + date + " -> HTTP " + list.statusCode(), true);
            return;
        }
        java.util.regex.Matcher m = java.util.regex.Pattern.compile(
                "\\{\"id\"\\s*:\\s*(\\d+)\\s*,\\s*\"sessionDate\"\\s*:\\s*\"[^\"]*\"\\s*,"
                        + "\\s*\"sessionName\"\\s*:\\s*\"" + java.util.regex.Pattern.quote(sessionName) + "\"")
                .matcher(list.body());
        while (m.find()) {
            HttpResponse<String> r = delete("/workouts/" + m.group(1));
            if (r.statusCode() >= 300) {
                Reporter.log("WARN: delete workout " + m.group(1) + " -> HTTP " + r.statusCode(), true);
            }
        }
    }

    /** Delete the weight entry for a given date. No-op if none exists. */
    public void deleteWeightOnDate(String date) {
        deleteEntriesOnDate("/weight", date, "weight");
    }

    /** Delete the step entry for a given date. No-op if none exists. */
    public void deleteStepsOnDate(String date) {
        deleteEntriesOnDate("/steps", date, "steps");
    }

    /** Delete the nutrition log (and its meals) for a given date. No-op if none exists. */
    public void deleteNutritionOnDate(String date) {
        deleteEntriesOnDate("/nutrition", date, "nutrition");
    }

    /**
     * Shared cleanup for date-keyed log endpoints. GET /{resource} returns all
     * entries for the user; we filter by logDate and DELETE each match by id.
     * Pattern relies on Jackson serializing DTO fields in declaration order
     * (id, logDate, ...) — true for WeightLogDTO, StepLogDTO and NutritionLogDTO today.
     */
    private void deleteEntriesOnDate(String resource, String date, String label) {
        HttpResponse<String> list = get(resource);
        if (list.statusCode() >= 300) {
            Reporter.log("WARN: list " + label + " -> HTTP " + list.statusCode(), true);
            return;
        }
        java.util.regex.Pattern p = java.util.regex.Pattern.compile(
                "\"id\"\\s*:\\s*(\\d+)\\s*,\\s*\"logDate\"\\s*:\\s*\""
                        + java.util.regex.Pattern.quote(date) + "\"");
        java.util.regex.Matcher m = p.matcher(list.body());
        while (m.find()) {
            HttpResponse<String> r = delete(resource + "/" + m.group(1));
            if (r.statusCode() >= 300) {
                Reporter.log("WARN: delete " + label + " " + m.group(1)
                        + " -> HTTP " + r.statusCode(), true);
            }
        }
    }

    /** Returns the number of workout sessions on a given date — used to verify seeding. */
    public int countWorkoutsOnDate(String date) {
        HttpResponse<String> list = get("/workouts?date=" + date);
        if (list.statusCode() >= 300) return -1;
        int count = 0;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"id\"\\s*:\\s*\\d+").matcher(list.body());
        while (m.find()) count++;
        return count;
    }

    private static void assertOk(HttpResponse<String> resp, String label) {
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new IllegalStateException(
                    "TestApiClient " + label + " failed: HTTP " + resp.statusCode()
                            + " body=" + resp.body());
        }
    }

    public HttpResponse<String> get(String path) {
        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(apiUrl + path))
                    .timeout(Duration.ofSeconds(10))
                    .GET().build();
            return http.send(req, HttpResponse.BodyHandlers.ofString());
        } catch (Exception e) {
            throw new RuntimeException("GET " + path + " failed: " + e.getMessage(), e);
        }
    }

    public HttpResponse<String> post(String path, String json) {
        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(apiUrl + path))
                    .header("Content-Type", "application/json")
                    .timeout(Duration.ofSeconds(10))
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();
            return http.send(req, HttpResponse.BodyHandlers.ofString());
        } catch (Exception e) {
            throw new RuntimeException("POST " + path + " failed: " + e.getMessage(), e);
        }
    }

    public HttpResponse<String> put(String path, String json) {
        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(apiUrl + path))
                    .header("Content-Type", "application/json")
                    .timeout(Duration.ofSeconds(10))
                    .PUT(HttpRequest.BodyPublishers.ofString(json))
                    .build();
            return http.send(req, HttpResponse.BodyHandlers.ofString());
        } catch (Exception e) {
            throw new RuntimeException("PUT " + path + " failed: " + e.getMessage(), e);
        }
    }

    public void setShareData(boolean shareData) {
        assertOk(put("/profile/privacy",
                        "{\"shareData\":" + shareData + ",\"shareCalendar\":false}"),
                "set shareData=" + shareData);
    }

    public void setShareCalendar(boolean shareCalendar) {
        assertOk(put("/profile/privacy",
                        "{\"shareData\":false,\"shareCalendar\":" + shareCalendar + "}"),
                "set shareCalendar=" + shareCalendar);
    }

    /** Registers a throwaway user and keeps this client signed in as them. */
    public void register(String username, String password) {
        HttpResponse<String> resp = post("/auth/register", "{\"username\":\"" + username + "\","
                + "\"password\":\"" + password + "\","
                + "\"email\":\"" + username + "@test.local\"}");
        if (resp.statusCode() != 201) {
            throw new IllegalStateException("TestApiClient register failed: HTTP "
                    + resp.statusCode() + " body=" + resp.body());
        }
    }

    public void inviteFriend(String username) {
        assertOk(post("/friends/invites", "{\"username\":\"" + username + "\"}"),
                "invite " + username);
    }

    /** Accepts the invite waiting from the given user. */
    public void acceptInviteFrom(String username) {
        HttpResponse<String> resp = get("/friends");
        assertOk(resp, "list friends");
        java.util.regex.Matcher m = java.util.regex.Pattern.compile(
                "\\{\"id\":(\\d+),\"username\":\"" + java.util.regex.Pattern.quote(username) + "\"")
                .matcher(resp.body().substring(resp.body().indexOf("\"incoming\"")));
        if (!m.find()) {
            throw new IllegalStateException("No invite from " + username + " in " + resp.body());
        }
        assertOk(post("/friends/invites/" + m.group(1) + "/accept", ""), "accept " + username);
    }

    /** Ends the friendship, if there is one. */
    public void removeFriend(String username) {
        delete("/friends/" + username);
    }

    public void deleteAccount(String password) {
        assertOk(post("/profile/delete-account", "{\"password\":\"" + password + "\"}"),
                "delete account");
    }

    public HttpResponse<String> delete(String path) {
        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(apiUrl + path))
                    .timeout(Duration.ofSeconds(10))
                    .DELETE().build();
            return http.send(req, HttpResponse.BodyHandlers.ofString());
        } catch (Exception e) {
            throw new RuntimeException("DELETE " + path + " failed: " + e.getMessage(), e);
        }
    }
}
