package com.kavin.fitness.e2e.tests;

import com.kavin.fitness.e2e.pages.HistoryPage;
import com.kavin.fitness.e2e.pages.WorkoutBuilderModal;
import com.kavin.fitness.e2e.support.BaseTest;
import com.kavin.fitness.e2e.support.TestApiClient;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

import java.time.LocalDate;
import java.time.format.TextStyle;
import java.util.Locale;

/**
 * Covers the History calendar: Week and Month views (opened by the old
 * /history/weekly and /history/total links), the chips, swiping, the day card
 * and its sheet. Seeds known data via the API before
 * driving the UI so the page shows something to assert against — otherwise a
 * freshly created test user shows only empty states.
 *
 * Seeding fails loudly (see TestApiClient) so a backend issue produces an
 * actionable error rather than a misleading "X not visible" assertion.
 *
 * @AfterClass deletes the seeded today workout so later workout test classes
 * (which expect to start from a clean Today page) aren't polluted.
 */
public class HistoryPageTest extends BaseTest {
    private HistoryPage history;
    private TestApiClient api;
    private String todayDate;
    private String pastDate;

    @BeforeClass(dependsOnMethods = "setUpDriverAndLogIn")
    public void initPages() {
        history = new HistoryPage(page);

        LocalDate now = LocalDate.now();
        todayDate = now.toString();
        pastDate = now.minusDays(40).toString();

        String apiUrl = System.getProperty("env.apiurl", "http://localhost:8080/api");
        String username = System.getProperty("test.user.username", "qaf-test");
        String password = System.getProperty("test.user.password", "qaf-test-password");

        api = new TestApiClient(apiUrl);
        api.login(username, password);

        api.deleteWorkoutsOnDate(todayDate);
        api.deleteWorkoutsOnDate(pastDate);

        api.logWeight(todayDate, 180.0);
        api.logSteps(todayDate, 8500);
        api.logLiftingWorkout(todayDate, "History E2E Today",
                "History E2E Bench", 135.0, 8);
        api.logLiftingWorkout(pastDate, "History E2E Past",
                "History E2E Squat", 200.0, 5);
        api.logWeight(pastDate, 182.5);

        // Verify the workouts actually exist before driving the UI. If this
        // fails the issue is with the API/auth, not with the page rendering.
        int todayCount = api.countWorkoutsOnDate(todayDate);
        if (todayCount < 1) {
            throw new IllegalStateException(
                    "Expected seeded today workout to exist; countWorkoutsOnDate(" + todayDate
                            + ") = " + todayCount);
        }

        navigateToToday();
    }

    @AfterClass(alwaysRun = true)
    public void cleanup() {
        // Best-effort: clean up everything we seeded so the next test class
        // sees an empty Today page. Leftover weight/steps bleed into the Today
        // UI (e.g. WeightTest can't find "Add weight").
        try {
            if (api != null) {
                api.deleteWorkoutsOnDate(todayDate);
                api.deleteWorkoutsOnDate(pastDate);
                api.deleteWeightOnDate(todayDate);
                api.deleteWeightOnDate(pastDate);
                api.deleteStepsOnDate(todayDate);
            }
        } catch (Exception ignored) {}
    }

    /** The date in the card's title, e.g. "Sun, Dec 6" (after "Today · " / "Yesterday · "). */
    private static String longDay(LocalDate d) {
        return d.getDayOfWeek().getDisplayName(TextStyle.SHORT, Locale.US) + ", "
                + d.getMonth().getDisplayName(TextStyle.SHORT, Locale.US) + " " + d.getDayOfMonth();
    }

    /** The sheet's title and the week column labels, e.g. "Sun, Dec 6". */
    private static String dayLabel(LocalDate d) {
        return d.getDayOfWeek().getDisplayName(TextStyle.SHORT, Locale.US) + ", "
                + d.getMonth().getDisplayName(TextStyle.SHORT, Locale.US) + " " + d.getDayOfMonth();
    }

    /** The month title, e.g. "December 2026". */
    private static String monthTitle(LocalDate d) {
        return d.getMonth().getDisplayName(TextStyle.FULL, Locale.US) + " " + d.getYear();
    }

    // ── Week ─────────────────────────────────────────────────────────────────

    @Test(priority = 1)
    public void weekViewOpensFromTheOldWeeklyLink() {
        step("open /history/weekly");
        history.openWeekly(baseUrl);

        step("the title is the week's date range and the round button offers Month");
        String title = history.getTitle();
        if (!title.matches("[A-Z][a-z]{2} \\d{1,2} – .+")) {
            throw new AssertionError("Expected a date range title like 'Dec 6 – 12', got: '" + title + "'");
        }
        if (!history.isSwitchButtonVisible("Show month")) {
            throw new AssertionError("Expected the 'Show month' button in Week view");
        }
    }

    @Test(priority = 5, dependsOnMethods = "weekViewOpensFromTheOldWeeklyLink")
    public void weekSwipesAWeekAtATime() {
        history.openWeekly(baseUrl);
        String thisWeek = history.getTitle();

        step("swiping left on the current week stays put");
        history.swipeCalendar("left");
        // Two frames: long enough for React to show a (wrong) new week.
        page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))");
        history.waitForTitle(thisWeek);

        step("swiping right shows last week");
        history.swipeCalendar("right");
        history.waitForTitleNot(thisWeek);

        step("swiping left comes back to this week");
        history.swipeCalendar("left");
        history.waitForTitle(thisWeek);
    }

    @Test(priority = 6, dependsOnMethods = "weekViewOpensFromTheOldWeeklyLink")
    public void weekAddExerciseAppendsToExistingSession() {
        String sheet = dayLabel(LocalDate.now());

        step("open /history/weekly and today's day sheet");
        history.openWeekly(baseUrl);
        history.clickCalendarDay(todayDate);
        history.openDaySheet(sheet);
        if (!history.daySheetContains(sheet, "History E2E Bench")) {
            throw new AssertionError("Expected today's sheet to show the seeded workout");
        }

        step("click the workout 'Add Exercise' button in the sheet");
        history.clickAddExerciseInDaySheet();

        step("verify it adds to the existing session, not a brand-new workout");
        WorkoutBuilderModal modal = new WorkoutBuilderModal(page).waitUntilVisible();
        if (!modal.title().contains("New Exercise")) {
            throw new AssertionError(
                    "Expected 'Add Exercise' to add to the existing session (New Exercise), "
                            + "but the modal title was: " + modal.title());
        }

        step("verify it shows one blank exercise, not the existing ones");
        if (!"".equals(modal.exerciseNameValue(0))) {
            throw new AssertionError(
                    "Expected a blank exercise, got: " + modal.exerciseNameValue(0));
        }
    }

    // ── Month ────────────────────────────────────────────────────────────────

    @Test(priority = 7)
    public void monthViewOpensFromTheOldTotalLink() {
        step("open /history/total");
        history.openTotal(baseUrl);

        step("the title is this month and the round button offers Week");
        history.waitForTitle(monthTitle(LocalDate.now()));
        if (!history.isSwitchButtonVisible("Show week")) {
            throw new AssertionError("Expected the 'Show week' button in Month view");
        }
        if (!history.isCalendarVisible()) {
            throw new AssertionError("Expected the month calendar to be visible");
        }
    }

    @Test(priority = 10, dependsOnMethods = "monthViewOpensFromTheOldTotalLink")
    public void cardOpensTheEditableDay() {
        String sheet = dayLabel(LocalDate.now());

        step("tap today, then the card: the day opens in a sheet");
        history.openTotal(baseUrl);
        history.clickCalendarDay(todayDate);
        history.openDaySheet(sheet);
        if (!history.daySheetContains(sheet, "History E2E Bench")) {
            throw new AssertionError("Expected the sheet to show the seeded 'History E2E Bench'");
        }

        step("close the sheet");
        history.closeDaySheet();
    }

    @Test(priority = 13, dependsOnMethods = "monthViewOpensFromTheOldTotalLink")
    public void roundButtonFoldsMonthIntoWeekAndBack() {
        history.openTotal(baseUrl);

        step("tap the round button: the month folds into this week");
        history.showWeek();
        if (!history.getTitle().matches("[A-Z][a-z]{2} \\d{1,2} – .+")) {
            throw new AssertionError("Expected a week title, got: '" + history.getTitle() + "'");
        }

        step("tap it again: back to the month");
        history.showMonth();
        history.waitForTitle(monthTitle(LocalDate.now()));
    }
}
