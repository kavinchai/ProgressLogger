package com.kavin.fitness.e2e.tests;

import com.kavin.fitness.e2e.pages.FriendsPage;
import com.kavin.fitness.e2e.pages.LeaderboardPage;
import com.kavin.fitness.e2e.support.BaseTest;
import com.kavin.fitness.e2e.support.TestApiClient;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

import java.time.LocalDate;

/**
 * Friends end-to-end: the test user (signed in through the UI) and a throwaway
 * friend (driven through the API, deleted afterwards).
 *
 *   1. An unknown username says no one has it.
 *   2. Add friend → Send invite; once the friend accepts, they're in the
 *      Friends tab and the bell says they accepted.
 *   3. Remove friend from their sheet takes them off the list.
 *   4. An invite from the friend shows on the bell; accepting it there puts
 *      their lifts on the leaderboard.
 */
public class FriendsTest extends BaseTest {
    private static final String PASSWORD = "friend-me-123";

    private final String friend = "qaf-fr-" + System.currentTimeMillis();
    private TestApiClient friendApi;
    private FriendsPage friends;
    private LeaderboardPage leaderboard;
    private String testUsername;

    @BeforeClass(dependsOnMethods = "setUpDriverAndLogIn")
    public void setUpFriend() {
        testUsername = System.getProperty("test.user.username", "qaf-test");
        friendApi = new TestApiClient(System.getProperty("env.apiurl", "http://localhost:8080/api"));
        friendApi.register(friend, PASSWORD);
        // Sharing is on for new accounts, so this lift reaches friends' boards.
        friendApi.logLiftingWorkout(LocalDate.now().toString(), "Friends Test", "Bench Press", 135, 5);

        friends = new FriendsPage(page);
        leaderboard = new LeaderboardPage(page);
    }

    @AfterClass(alwaysRun = true)
    public void deleteFriend() {
        // Deleting the account takes its friendship and invites with it.
        if (friendApi != null) friendApi.deleteAccount(PASSWORD);
    }

    @Test(priority = 1)
    public void unknownUsernameSaysNoOneHasIt() {
        step("open Add friend from the bell and look up a username no one has");
        friends.open(baseUrl);
        friends.openNotifications();
        friends.openAddFriend();
        friends.findUsername("qaf-nobody-" + System.currentTimeMillis());

        String error = friends.awaitError();
        if (!error.startsWith("No one has the username")) {
            throw new AssertionError("Expected the no-such-user line, got: '" + error + "'");
        }
        friends.closeSheet();
    }

    @Test(priority = 2)
    public void sentInviteOnceAcceptedShowsInFriends() {
        step("find the friend and send an invite");
        friends.open(baseUrl);
        friends.openNotifications();
        friends.openAddFriend();
        friends.findUsername(friend.toUpperCase()); // capitals don't matter
        friends.sendInvite();

        step("the friend accepts");
        friendApi.acceptInviteFrom(testUsername);

        step("the friend is in the Friends tab");
        friends.open(baseUrl);
        friends.showFriendsTab();
        friends.awaitFriend(friend);

        step("the bell says they accepted");
        friends.awaitBellBadge();
        friends.openNotifications();
        page.getByText(friend + " accepted your invite").waitFor();
        friends.closeSheet();
    }

    @Test(priority = 3, dependsOnMethods = "sentInviteOnceAcceptedShowsInFriends")
    public void removeFriendTakesThemOffTheList() {
        step("open the friend's sheet and remove them");
        friends.open(baseUrl);
        friends.showFriendsTab();
        friends.removeFriend(friend);
        friends.awaitNoFriend(friend);
    }

    @Test(priority = 4, dependsOnMethods = "removeFriendTakesThemOffTheList")
    public void acceptingFromTheBellPutsTheirLiftsOnTheBoard() {
        step("the friend invites the test user");
        friendApi.inviteFriend(testUsername);

        step("the bell shows it; accept there");
        friends.open(baseUrl);
        friends.awaitBellBadge();
        friends.openNotifications();
        friends.acceptInviteFrom(friend);
        friends.closeSheet();

        step("the friend's Bench Press is on the leaderboard");
        leaderboard.open(baseUrl);
        leaderboard.chooseLift("Bench Press");
        if (!leaderboard.awaitUsernameOnBoard(friend)) {
            throw new AssertionError("Expected '" + friend + "' on the Bench Press board");
        }
    }
}
