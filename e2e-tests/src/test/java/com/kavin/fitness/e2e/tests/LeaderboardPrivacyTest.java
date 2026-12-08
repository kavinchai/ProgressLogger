package com.kavin.fitness.e2e.tests;

import com.kavin.fitness.e2e.pages.LeaderboardPage;
import com.kavin.fitness.e2e.pages.NavigationPage;
import com.kavin.fitness.e2e.pages.SettingsPage;
import com.kavin.fitness.e2e.support.BaseTest;
import com.kavin.fitness.e2e.support.TestApiClient;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

import java.time.LocalDate;

/**
 * Verifies the leaderboard privacy contract end-to-end:
 *
 * The board shows you and your friends. Sharing starts on for new accounts;
 * setup turns it off so each run starts from the same place.
 *
 * 1. With shareData=false your own row does NOT appear on the leaderboard.
 * 2. After toggling shareData ON via the Settings UI, your row DOES appear.
 * 3. After toggling shareData back OFF, the user's data is removed.
 * 4. Same flow using sidebar navigation (client-side routing, no full page reload).
 *
 * This reproduces the reported bug where unticking the lifts sharing switch
 * did not remove a user's data from the leaderboard once it had been shared.
 */
public class LeaderboardPrivacyTest extends BaseTest {
    private LeaderboardPage leaderboard;
    private SettingsPage settings;
    private NavigationPage nav;
    private TestApiClient apiClient;
    private String testUsername;

    private static final String FRIEND_PASSWORD = "friend-me-123";
    private final String friend = "qaf-fr-" + System.currentTimeMillis();
    private TestApiClient friendApi;

    @BeforeClass(dependsOnMethods = "setUpDriverAndLogIn")
    public void initPages() {
        testUsername = System.getProperty("test.user.username", "qaf-test");
        String apiUrl = System.getProperty("env.apiurl", "http://localhost:8080/api");
        String password = System.getProperty("test.user.password", "qaf-test-password");

        leaderboard = new LeaderboardPage(page);
        settings = new SettingsPage(page);
        nav = new NavigationPage(page);

        apiClient = new TestApiClient(apiUrl);
        apiClient.login(testUsername, password);

        // Seed a workout so the user has data that could appear on the leaderboard
        String today = LocalDate.now().toString();
        apiClient.logLiftingWorkout(today, "Privacy Test", "Bench Press", 185, 5);

        // The board/calendar is you plus friends: a friend who shares gives the
        // "you're not on it" checks something to look at.
        friendApi = new TestApiClient(apiUrl);
        friendApi.register(friend, FRIEND_PASSWORD);
        friendApi.logLiftingWorkout(today, "Friend Lift", "Bench Press", 135, 5);
        friendApi.inviteFriend(testUsername);
        apiClient.acceptInviteFrom(friend);

        // Ensure shareData starts as false
        apiClient.setShareData(false);
    }

    @AfterClass(alwaysRun = true)
    public void deleteFriend() {
        // Deleting the account ends the friendship too.
        if (friendApi != null) friendApi.deleteAccount(FRIEND_PASSWORD);
    }

    // The board loaded with a row on it, so a missing row really means hidden.
    private void awaitFriendOnBoard() {
        if (!leaderboard.awaitUsernameOnBoard(friend)) {
            throw new AssertionError("Expected friend '" + friend + "' on the Bench Press board");
        }
    }

    @Test(priority = 1)
    public void leaderboardDoesNotShowUserByDefault() {
        step("navigate to leaderboard with shareData=false");
        leaderboard.open(baseUrl);
        leaderboard.chooseLift("Bench Press"); // the seeded lift

        step("verify test user is NOT on the leaderboard");
        awaitFriendOnBoard();
        boolean onBoard = leaderboard.isUsernameOnBoard(testUsername);
        if (onBoard) {
            throw new AssertionError("Expected user '" + testUsername
                    + "' NOT to appear on leaderboard when shareData is false");
        }
    }

    @Test(priority = 2, dependsOnMethods = "leaderboardDoesNotShowUserByDefault")
    public void enableShareDataShowsUserOnLeaderboard() {
        step("navigate to Settings and toggle share data ON");
        settings.open(baseUrl);
        settings.waitForShareDataState("Off");
        settings.clickShareDataToggle();
        settings.waitForShareDataState("On");
        settings.waitForPrivacySaveComplete();

        step("navigate to leaderboard and verify user IS on the board");
        leaderboard.open(baseUrl);
        leaderboard.chooseLift("Bench Press"); // the seeded lift

        boolean onBoard = leaderboard.awaitUsernameOnBoard(testUsername);
        if (!onBoard) {
            throw new AssertionError("Expected user '" + testUsername
                    + "' to appear on leaderboard after enabling shareData");
        }
    }

    @Test(priority = 2, dependsOnMethods = "enableShareDataShowsUserOnLeaderboard")
    public void sharingShowsYourRankOnTheChipAndYourRow() {
        step("verify the Bench Press chip shows your rank");
        String rank = leaderboard.getLiftChipRank("Bench Press");
        if (!rank.matches("#\\d+")) {
            throw new AssertionError("Expected a rank like '#3' on the Bench Press chip, got: '"
                    + rank + "'");
        }

        step("verify your row is highlighted and says what it takes to move up");
        if (!leaderboard.isMyRowHighlighted(testUsername)) {
            throw new AssertionError("Expected '" + testUsername + "' row to be highlighted");
        }
        String gap = leaderboard.getMyRowGapText(testUsername);
        if (!(gap.equals("You're #1") || gap.contains("to pass"))) {
            throw new AssertionError("Expected your row to say what moving up takes, got: '"
                    + gap + "'");
        }
    }

    @Test(priority = 3, dependsOnMethods = "enableShareDataShowsUserOnLeaderboard")
    public void disableShareDataRemovesUserFromLeaderboard() {
        step("navigate to Settings and toggle share data OFF");
        settings.open(baseUrl);
        settings.waitForShareDataState("On");
        settings.clickShareDataToggle();
        settings.waitForShareDataState("Off");
        settings.waitForPrivacySaveComplete();

        step("navigate to leaderboard and verify user is NO LONGER on the board");
        leaderboard.open(baseUrl);
        leaderboard.chooseLift("Bench Press"); // the seeded lift

        awaitFriendOnBoard();
        boolean onBoard = leaderboard.isUsernameOnBoard(testUsername);
        if (onBoard) {
            throw new AssertionError("Expected user '" + testUsername
                    + "' NOT to appear on leaderboard after disabling shareData, "
                    + "but they were still visible (reported privacy bug)");
        }
    }

    @Test(priority = 4, dependsOnMethods = "disableShareDataRemovesUserFromLeaderboard")
    public void sidebarNavigationToggleOnThenOffRemovesUser() {
        step("ensure shareData starts OFF, then toggle ON via Settings");
        apiClient.setShareData(false);
        settings.open(baseUrl);
        settings.waitForShareDataState("Off");
        settings.clickShareDataToggle();
        settings.waitForShareDataState("On");
        settings.waitForPrivacySaveComplete();

        step("use sidebar to navigate to Community (client-side routing)");
        nav.clickSidebarLink("Community");
        nav.waitForUrlContains("/community");
        waitForPageLoad();
        leaderboard.waitForLoaded();
        leaderboard.chooseLift("Bench Press");

        boolean onBoardAfterOn = leaderboard.awaitUsernameOnBoard(testUsername);
        if (!onBoardAfterOn) {
            throw new AssertionError("Expected user on leaderboard after enabling shareData via sidebar nav");
        }

        step("use sidebar to navigate to Settings and toggle OFF");
        nav.clickSidebarLink("Settings");
        nav.waitForUrlContains("/settings");
        waitForPageLoad();

        settings.waitForShareDataState("On");
        settings.clickShareDataToggle();
        settings.waitForShareDataState("Off");
        settings.waitForPrivacySaveComplete();

        step("use sidebar to navigate back to Community");
        nav.clickSidebarLink("Community");
        nav.waitForUrlContains("/community");
        waitForPageLoad();
        leaderboard.waitForLoaded();
        leaderboard.chooseLift("Bench Press");

        awaitFriendOnBoard();
        boolean onBoardAfterOff = leaderboard.isUsernameOnBoard(testUsername);
        if (onBoardAfterOff) {
            throw new AssertionError("Expected user '" + testUsername
                    + "' NOT on leaderboard after toggling OFF via sidebar navigation, "
                    + "but they were still visible (reported privacy bug)");
        }

        step("cleanup: ensure share data is off");
        apiClient.setShareData(false);
    }
}
