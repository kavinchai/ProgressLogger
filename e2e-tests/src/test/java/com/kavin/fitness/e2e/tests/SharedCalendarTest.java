package com.kavin.fitness.e2e.tests;

import com.kavin.fitness.e2e.pages.SettingsPage;
import com.kavin.fitness.e2e.pages.SharedCalendarPage;
import com.kavin.fitness.e2e.support.BaseTest;
import com.kavin.fitness.e2e.support.TestApiClient;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

import java.time.LocalDate;

/**
 * Verifies the shared-calendar opt-in contract end-to-end:
 *
 * The calendar shows you and your friends. Sharing starts on for new
 * accounts; setup turns it off so each run starts from the same place.
 *
 *   1. With shareCalendar=false, the user still sees their own workout, with an
 *      "Only you see your days" note, and their friend's calendar leaves it out.
 *   2. Toggling "Show My Calendar to Friends" ON in Settings drops the note and
 *      puts the workout on the friend's calendar.
 *   3. Toggling OFF brings the note back and takes it off the friend's calendar.
 */
public class SharedCalendarTest extends BaseTest {
    private SharedCalendarPage calendar;
    private SettingsPage       settings;
    private TestApiClient      apiClient;
    private String             testUsername;

    private static final String FRIEND_PASSWORD = "friend-me-123";
    private final String friend = "qaf-fr-" + System.currentTimeMillis();
    private TestApiClient friendApi;

    @BeforeClass(dependsOnMethods = "setUpDriverAndLogIn")
    public void initPages() {
        testUsername = System.getProperty("test.user.username", "qaf-test");
        String apiUrl = System.getProperty("env.apiurl", "http://localhost:8080/api");
        String password = System.getProperty("test.user.password", "qaf-test-password");

        calendar = new SharedCalendarPage(page);
        settings = new SettingsPage(page);

        apiClient = new TestApiClient(apiUrl);
        apiClient.login(testUsername, password);

        // Seed a workout the calendar could surface
        String today = LocalDate.now().toString();
        apiClient.logLiftingWorkout(today, "Shared Calendar Test", "Overhead Press", 95, 5);

        // The board/calendar is you plus friends: a friend who shares gives the
        // "you're not on it" checks something to look at.
        friendApi = new TestApiClient(apiUrl);
        friendApi.register(friend, FRIEND_PASSWORD);
        friendApi.logLiftingWorkout(today, "Friend Lift", "Overhead Press", 65, 5);
        friendApi.inviteFriend(testUsername);
        apiClient.acceptInviteFrom(friend);

        // Ensure shareCalendar starts as false
        apiClient.setShareCalendar(false);
    }

    @AfterClass(alwaysRun = true)
    public void deleteFriend() {
        // Deleting the account ends the friendship too.
        if (friendApi != null) friendApi.deleteAccount(FRIEND_PASSWORD);
    }

    @Test(priority = 1)
    public void sharedCalendarHasSubnavTab() {
        step("open leaderboard and verify the Leaderboard / Calendar view switch exists");
        calendar.open(baseUrl);
        if (!calendar.hasSubnav()) {
            throw new AssertionError("Expected Leaderboard / Calendar view switch buttons");
        }
    }

    /** Whether the friend's own calendar (fetched as the friend) includes the user. */
    private boolean friendSeesUser() {
        var res = friendApi.get("/shared-calendar");
        if (res.statusCode() != 200 || !res.body().contains("\"username\":\"" + friend + "\"")) {
            throw new AssertionError("Friend's calendar didn't load: " + res.statusCode());
        }
        return res.body().contains("\"username\":\"" + testUsername + "\"");
    }

    @Test(priority = 2, dependsOnMethods = "sharedCalendarHasSubnavTab")
    public void calendarShowsOwnDaysPrivatelyByDefault() {
        step("switch to Shared Calendar with shareCalendar=false");
        calendar.open(baseUrl);
        calendar.clickSharedCalendarTab();
        if (!calendar.awaitCalendarVisible()) {
            throw new AssertionError("Shared Calendar view never rendered");
        }
        if (!calendar.isUsernameOnCalendar(friend)) {
            throw new AssertionError("Expected friend '" + friend + "' on the shared calendar");
        }
        if (!calendar.isUsernameOnCalendar(testUsername)) {
            throw new AssertionError("Expected user '" + testUsername
                    + "' to see their own days with shareCalendar=false");
        }
        if (!calendar.isPrivateNoteVisible()) {
            throw new AssertionError("Expected the 'Only you see your days' note");
        }
        if (friendSeesUser()) {
            throw new AssertionError("Friend should NOT see '" + testUsername
                    + "' when shareCalendar=false");
        }
    }

    @Test(priority = 3, dependsOnMethods = "calendarShowsOwnDaysPrivatelyByDefault")
    public void enablingToggleShowsUserOnCalendar() {
        step("toggle Show my calendar to friends ON via Settings");
        settings.open(baseUrl);
        settings.waitForShareCalendarState("Off");
        settings.clickShareCalendarToggle();
        settings.waitForShareCalendarState("On");
        settings.waitForPrivacySaveComplete();

        step("navigate to leaderboard and switch to Shared Calendar");
        calendar.open(baseUrl);
        calendar.clickSharedCalendarTab();
        calendar.awaitCalendarVisible();

        if (!calendar.isUsernameOnCalendar(testUsername)) {
            throw new AssertionError("Expected user '" + testUsername
                    + "' on shared calendar after enabling shareCalendar");
        }
        if (!calendar.isPrivateNoteAbsent()) {
            throw new AssertionError("Expected no 'Only you see your days' note while sharing");
        }
        if (!friendSeesUser()) {
            throw new AssertionError("Expected friend to see '" + testUsername + "' while sharing");
        }

        step("verify session name appears in today's day panel");
        if (!calendar.isSessionNameOnCalendar("Shared Calendar Test")) {
            throw new AssertionError("Expected session name 'Shared Calendar Test' to appear on the calendar");
        }

        step("open the user's row and verify the seeded set is listed");
        calendar.expandRow(testUsername);
        if (!calendar.isSetVisible("95 lbs", "5")) {
            throw new AssertionError("Expected the seeded Overhead Press set '5 reps @ 95 lbs' in the open row");
        }
    }

    @Test(priority = 4, dependsOnMethods = "enablingToggleShowsUserOnCalendar")
    public void peopleFilterKeepsUser() {
        step("with shareCalendar already ON, verify the calendar shows user");
        calendar.open(baseUrl);
        calendar.clickSharedCalendarTab();
        calendar.awaitCalendarVisible();
        if (!calendar.isUsernameOnCalendar(testUsername)) {
            throw new AssertionError("Expected user on default (month) view");
        }

        step("show only your own days and verify user still visible");
        calendar.choosePerson("You");
        if (!calendar.isUsernameOnCalendar(testUsername)) {
            throw new AssertionError("Expected user with the You filter on");
        }

        step("back to everyone");
        calendar.choosePerson("Everyone");
        if (!calendar.isUsernameOnCalendar(testUsername)) {
            throw new AssertionError("Expected user after switching back to Everyone");
        }
    }

    @Test(priority = 5, dependsOnMethods = "peopleFilterKeepsUser")
    public void disablingToggleRemovesUserFromCalendar() {
        step("toggle Show my calendar to friends OFF via Settings");
        settings.open(baseUrl);
        settings.waitForShareCalendarState("On");
        settings.clickShareCalendarToggle();
        settings.waitForShareCalendarState("Off");
        settings.waitForPrivacySaveComplete();

        step("navigate to leaderboard and switch to Shared Calendar");
        calendar.open(baseUrl);
        calendar.clickSharedCalendarTab();
        calendar.awaitCalendarVisible();

        if (!calendar.isUsernameOnCalendar(friend)) {
            throw new AssertionError("Expected friend '" + friend + "' on the shared calendar");
        }
        if (!calendar.isPrivateNoteVisible()) {
            throw new AssertionError("Expected the 'Only you see your days' note after disabling");
        }
        if (friendSeesUser()) {
            throw new AssertionError("Friend should NOT see '" + testUsername
                    + "' after disabling shareCalendar");
        }

        step("cleanup");
        apiClient.setShareCalendar(false);
    }
}
