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
import java.util.List;
import java.util.Locale;

/**
 * Covers the History calendar: Week and Month views (opened by the old
 * /history/weekly and /history/total links), the chips, swiping, the day card
 * and its sheet, and the trend charts. Seeds known data via the API before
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
        // UI (e.g. WeightTest can't find "+ Add weight").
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

    /** The card's title, e.g. "Sunday, December 6". */
    private static String longDay(LocalDate d) {
        return d.getDayOfWeek().getDisplayName(TextStyle.FULL, Locale.US) + ", "
                + d.getMonth().getDisplayName(TextStyle.FULL, Locale.US) + " " + d.getDayOfMonth();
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

    @Test(priority = 2, dependsOnMethods = "weekViewOpensFromTheOldWeeklyLink")
    public void weekChartHasOneColumnPerDay() {
        step("verify the week chart has 7 day columns");
        int columns = history.getWeekChartColumnCount();
        if (columns != 7) {
            throw new AssertionError("Expected 7 week chart columns, got: " + columns);
        }
    }

    @Test(priority = 3, dependsOnMethods = "weekViewOpensFromTheOldWeeklyLink")
    public void weekSelectsTodayByDefault() {
        step("today is marked and selected, and the card shows it");
        if (!history.isTodayMarked()) {
            throw new AssertionError("Expected today to be marked in the calendar");
        }
        history.waitForDaySelected(todayDate);
        history.waitForDayCardTitle(longDay(LocalDate.now()));

        step("the card names today's seeded workout");
        if (!history.dayCardContains("History E2E Today")) {
            throw new AssertionError("Expected the card to show the seeded 'History E2E Today' workout");
        }
    }

    @Test(priority = 4, dependsOnMethods = "weekViewOpensFromTheOldWeeklyLink")
    public void chipsChangeTheWeekBars() {
        String today = dayLabel(LocalDate.now());

        step("Steps is off by default: no steps bar");
        if (history.isChipPressed("Steps")) {
            throw new AssertionError("Expected the Steps chip to be off by default");
        }
        history.waitForWeekBar(today, "steps", false);

        step("turn Steps on: today's 8,500 steps get a bar");
        history.toggleChip("Steps");
        history.waitForWeekBar(today, "steps", true);
        page.waitForTimeout(700); // the bar grows into place
        if (history.weekBarHeight(today, "steps") <= 0) {
            throw new AssertionError("Expected today's steps bar to have a height");
        }

        step("turn Steps back off for the tests that follow");
        history.toggleChip("Steps");
        history.waitForWeekBar(today, "steps", false);
    }

    @Test(priority = 5, dependsOnMethods = "weekViewOpensFromTheOldWeeklyLink")
    public void weekSwipesAWeekAtATime() {
        history.openWeekly(baseUrl);
        String thisWeek = history.getTitle();

        step("swiping left on the current week stays put");
        history.swipeCalendar("left");
        page.waitForTimeout(600);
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

        step("click the workout '+ Add exercise' button in the sheet");
        history.clickAddExerciseInDaySheet();

        step("verify it opens the existing session for editing, not a brand-new workout");
        WorkoutBuilderModal modal = new WorkoutBuilderModal(page).waitUntilVisible();
        if (!modal.title().contains("Edit Workout")) {
            throw new AssertionError(
                    "Expected '+ Add exercise' to append to the existing session (Edit Workout), "
                            + "but the modal title was: " + modal.title());
        }

        step("verify the existing exercise is pre-filled and a blank row was appended");
        modal.waitForExerciseCount(2);
        if (!"History E2E Bench".equals(modal.exerciseNameValue(0))) {
            throw new AssertionError(
                    "Expected existing exercise to be pre-filled, got: " + modal.exerciseNameValue(0));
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

    @Test(priority = 8, dependsOnMethods = "monthViewOpensFromTheOldTotalLink")
    public void monthHasADayForEachDateOfTheMonth() {
        step("count the days of this month in the calendar");
        int days = history.getMonthDayCount();
        int expected = LocalDate.now().lengthOfMonth();
        if (days != expected) {
            throw new AssertionError("Expected " + expected + " days in the calendar, got: " + days);
        }
    }

    @Test(priority = 9, dependsOnMethods = "monthViewOpensFromTheOldTotalLink")
    public void selectingADayShowsItInTheCard() {
        LocalDate now = LocalDate.now();
        LocalDate yesterday = now.minusDays(1);

        if (yesterday.getMonthValue() != now.getMonthValue()) {
            step("on the 1st, swipe back to last month first");
            history.swipeCalendar("right");
            history.waitForTitle(monthTitle(yesterday));
        }

        step("tap yesterday: the card shows it");
        history.clickCalendarDay(yesterday.toString());
        history.waitForDaySelected(yesterday.toString());
        history.waitForDayCardTitle(longDay(yesterday));

        step("Today brings the card back to today");
        history.clickToday();
        history.waitForDayCardTitle(longDay(now));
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

    @Test(priority = 11, dependsOnMethods = "monthViewOpensFromTheOldTotalLink")
    public void stepsChipAddsAStepsRing() {
        step("turn Steps on: today gets a steps ring");
        history.openTotal(baseUrl);
        history.toggleChip("Steps");
        if (!history.isChipPressed("Steps")) {
            throw new AssertionError("Expected the Steps chip to be on");
        }
        history.waitForRing(todayDate, "steps");
        if (!history.dayCardContains("8,500")) {
            throw new AssertionError("Expected the card to show today's 8,500 steps");
        }

        step("turn Steps back off: the ring goes away");
        history.toggleChip("Steps");
        history.waitForNoRing(todayDate, "steps");
    }

    @Test(priority = 12, dependsOnMethods = "monthViewOpensFromTheOldTotalLink")
    public void workoutDaysHaveADotAndTheSessionName() {
        step("today's cell is labelled with the seeded session and has a workout dot");
        history.waitForCalendarDayLabel(todayDate, "workout: History E2E Today");
        if (!history.hasWorkoutDot(todayDate)) {
            throw new AssertionError("Expected a workout dot under today's date");
        }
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

    @Test(priority = 14, dependsOnMethods = "monthViewOpensFromTheOldTotalLink")
    public void trendChartsRender() {
        step("verify weight trend, avg calories per week and workout consistency render");
        for (String title : List.of("Weight trend", "Avg calories per week", "Workout consistency")) {
            if (!history.isChartVisible(title)) {
                throw new AssertionError("Expected '" + title + "' chart on the History page");
            }
        }
    }
}
