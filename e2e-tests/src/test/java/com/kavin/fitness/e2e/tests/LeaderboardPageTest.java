package com.kavin.fitness.e2e.tests;

import com.kavin.fitness.e2e.pages.LeaderboardPage;
import com.kavin.fitness.e2e.support.BaseTest;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

/**
 * Smoke coverage for /community (leaderboard view). The board shows only you and your
 * friends, and what's on it depends on who shares, so these tests only verify the
 * page renders, the title is shown, and the This month / All time switch is wired up.
 * Empty states are acceptable.
 */
public class LeaderboardPageTest extends BaseTest {
    private LeaderboardPage leaderboard;

    @BeforeClass(dependsOnMethods = "setUpDriverAndLogIn")
    public void initPages() {
        leaderboard = new LeaderboardPage(page);
        leaderboard.open(baseUrl);
    }

    @Test(priority = 3)
    public void switchBetweenThisMonthAndAllTime() {
        if (!leaderboard.hasPeriodSwitch()) {
            // No one in your circle shares, so there is no board and no period switch.
            step("no sharers (empty leaderboard) — skipping period switch test");
            return;
        }

        step("verify This month is active by default");
        if (!"This Month".equals(leaderboard.getActivePeriod())) {
            throw new AssertionError("Expected 'This Month' active, got: "
                    + leaderboard.getActivePeriod());
        }

        step("choose All time");
        leaderboard.choosePeriod("All Time");
        leaderboard.waitForActivePeriod("All Time");

        step("switch back to This month");
        leaderboard.choosePeriod("This Month");
        leaderboard.waitForActivePeriod("This Month");
    }
}
