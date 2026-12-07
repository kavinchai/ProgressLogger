package com.kavin.fitness.e2e.tests;

import com.kavin.fitness.e2e.pages.ProgressPage;
import com.kavin.fitness.e2e.support.BaseTest;
import com.kavin.fitness.e2e.support.TestApiClient;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

import java.time.LocalDate;

/**
 * Covers /progress (Strength only). Seeds workout sessions for a lift that
 * isn't featured, then adds it through the "Choose lifts" dialog so the page
 * shows its row, then its screen with chart, sessions and PR.
 *
 * Seeding throws on failure (see TestApiClient) so backend/auth issues
 * surface as actionable errors rather than missing-row assertions.
 */
public class ProgressPageTest extends BaseTest {
    private ProgressPage progress;
    private TestApiClient api;
    private final java.util.List<String> seededDates = new java.util.ArrayList<>();

    private static final String STRENGTH_NAME = "E2E Progress Lift";

    @BeforeClass(dependsOnMethods = "setUpDriverAndLogIn")
    public void initPages() {
        progress = new ProgressPage(page);

        String apiUrl = System.getProperty("env.apiurl", "http://localhost:8080/api");
        String username = System.getProperty("test.user.username", "qaf-test");
        String password = System.getProperty("test.user.password", "qaf-test-password");

        api = new TestApiClient(apiUrl);
        api.login(username, password);

        // All three dates fall inside the default 3M range.
        LocalDate now = LocalDate.now();
        String[] dates = {
                now.minusDays(60).toString(),
                now.minusDays(30).toString(),
                now.minusDays(7).toString(),
        };
        double[] weights = {135.0, 155.0, 175.0};
        for (int i = 0; i < dates.length; i++) {
            api.deleteWorkoutsOnDate(dates[i]);
            api.logLiftingWorkout(dates[i], "Progress E2E session",
                    STRENGTH_NAME, weights[i], 5);
            seededDates.add(dates[i]);
        }

        // Verify at least one strength session lands in the DB before driving
        // the UI — surfaces auth/API issues with a clear message.
        if (api.countWorkoutsOnDate(dates[2]) < 1) {
            throw new IllegalStateException(
                    "Expected seeded strength workout on " + dates[2] + " to exist; got 0");
        }

        navigateToToday();
    }

    @AfterClass(alwaysRun = true)
    public void cleanup() {
        try {
            if (api != null) {
                for (String date : seededDates) {
                    api.deleteWorkoutsOnDate(date);
                }
            }
        } catch (Exception ignored) {}
    }

    @Test(priority = 1)
    public void strengthPageLoadsWithoutCardioTabs() {
        step("open /progress/strength");
        progress.openStrength(baseUrl);

        step("verify header rendered");
        if (!progress.isStrengthHeaderVisible()) {
            throw new AssertionError("Expected strength header");
        }

        step("verify the lift view rendered (seeded data exists, so no empty state)");
        if (!progress.isLiftViewVisible()) {
            throw new AssertionError("Expected the Choose lifts button");
        }

        step("verify the Strength / Cardio tabs are gone");
        if (progress.hasProgressTabs()) {
            throw new AssertionError("Did not expect Strength/Cardio tabs on /progress");
        }
    }

    @Test(priority = 2)
    public void cardioUrlRedirectsToStrength() {
        step("open the removed /progress/cardio URL");
        page.navigate(baseUrl + "/progress/cardio");

        step("verify it lands on /progress/strength");
        if (!progress.isStrengthHeaderVisible()) {
            throw new AssertionError("Expected strength header after redirect");
        }
        if (!"/progress/strength".equals(progress.currentPath())) {
            throw new AssertionError("Expected /progress/strength, got: " + progress.currentPath());
        }
    }

    @Test(priority = 3, dependsOnMethods = "strengthPageLoadsWithoutCardioTabs")
    public void chooseLiftsAddsSeededLiftCard() {
        step("tap the filter icon to open Choose lifts and search for the seeded lift");
        progress.openStrength(baseUrl);
        progress.openChooser();
        progress.searchChooser(STRENGTH_NAME);

        step("tick it and press Done");
        progress.chooseLift(STRENGTH_NAME);
        progress.confirmChooser();

        step("verify its row is in the list");
        if (!progress.isLiftCardVisible(STRENGTH_NAME)) {
            throw new AssertionError("Expected a row for '" + STRENGTH_NAME + "' — "
                    + "seeded data may not have been created (check TestApiClient errors)");
        }
    }

    @Test(priority = 4, dependsOnMethods = "chooseLiftsAddsSeededLiftCard")
    public void chosenLiftSurvivesReload() {
        step("reload the page");
        progress.reload();

        step("verify the chosen lift is still shown");
        if (!progress.isLiftCardVisible(STRENGTH_NAME)) {
            throw new AssertionError("Expected '" + STRENGTH_NAME + "' row after reload");
        }
    }

    @Test(priority = 5, dependsOnMethods = "chooseLiftsAddsSeededLiftCard")
    public void liftCardShowsSessionHistoryAndPR() {
        step("tap the seeded lift's row");
        progress.clickLiftCard(STRENGTH_NAME);

        step("verify the lift's screen opens");
        if (!progress.isLiftDetailOpen(STRENGTH_NAME)) {
            throw new AssertionError("Expected '" + STRENGTH_NAME + "' screen to open");
        }

        step("verify session history table renders");
        if (!progress.isSessionTableVisible()) {
            throw new AssertionError("Expected session history table");
        }
        if (progress.getSessionRowCount() < 3) {
            throw new AssertionError("Expected 3 sessions, got: " + progress.getSessionRowCount());
        }

        step("verify a PR row + badge are rendered (latest session was heaviest)");
        if (!progress.hasPRRow()) {
            throw new AssertionError("Expected one row to be marked as a PR");
        }
        if (!progress.hasPRBadge()) {
            throw new AssertionError("Expected a 'PR' badge to be visible");
        }

        step("verify current max reflects 175 lbs (the latest seeded session)");
        String currentMax = progress.getCurrentMaxValue();
        if (!currentMax.contains("175")) {
            throw new AssertionError("Expected current max to contain '175', got: " + currentMax);
        }
    }

    @Test(priority = 6, dependsOnMethods = "liftCardShowsSessionHistoryAndPR")
    public void strengthRangeButtonsToggleActiveState() {
        step("verify 3M is the default range");
        if (!progress.isStrengthRangeActive("3M")) {
            throw new AssertionError("Expected 3M to be active by default");
        }

        step("click 4W range");
        progress.clickStrengthRange("4W");
        if (!progress.isStrengthRangeActive("4W")) {
            throw new AssertionError("Expected 4W to be active");
        }
        if (progress.isStrengthRangeActive("3M")) {
            throw new AssertionError("Did not expect '3M' to be active");
        }

        step("click All");
        progress.clickStrengthRange("All");
        if (!progress.isStrengthRangeActive("All")) {
            throw new AssertionError("Expected 'All' to be active after click");
        }
    }

    @Test(priority = 7, dependsOnMethods = "chooseLiftsAddsSeededLiftCard")
    public void sortSitsOnTheListAndRangeOnTheSubtitle() {
        progress.openStrength(baseUrl);

        step("verify the Lifts header shows the sort, Recent by default");
        if (!progress.isSortOnLiftsHeader("Recent")) {
            throw new AssertionError("Expected 'Sort by: Recent' on the Lifts header");
        }

        step("sort by name from the header");
        progress.sortLiftsBy("Name");
        if (!progress.isSortOnLiftsHeader("Name")) {
            throw new AssertionError("Expected the header to read 'Sort by: Name'");
        }

        step("verify the subtitle shows the range and changes it");
        if (!progress.isListRange("last 3 months")) {
            throw new AssertionError("Expected the subtitle to offer 'last 3 months'");
        }
        progress.setListRange("6 months");
        if (!progress.isListRange("last 6 months")) {
            throw new AssertionError("Expected the subtitle to read 'last 6 months'");
        }
    }
}
