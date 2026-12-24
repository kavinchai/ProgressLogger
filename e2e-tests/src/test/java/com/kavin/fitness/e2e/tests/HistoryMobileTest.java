package com.kavin.fitness.e2e.tests;

import com.kavin.fitness.e2e.pages.HistoryPage;
import com.kavin.fitness.e2e.pages.TodayPage;
import com.kavin.fitness.e2e.support.BaseTest;
import com.kavin.fitness.e2e.support.TestApiClient;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

import java.time.LocalDate;
import java.time.format.TextStyle;
import java.util.Locale;

/**
 * The History calendar at phone width (390×844): the titles fit on one line,
 * the week chart can be swiped and tapped, tapping a day opens it in a bottom
 * sheet (dragged down to close), the month fits on screen with no scrolling,
 * and dates fit inside their rings.
 */
public class HistoryMobileTest extends BaseTest {
    private HistoryPage history;
    private TestApiClient api;
    private String todayDate;

    @BeforeClass(dependsOnMethods = "setUpDriverAndLogIn")
    public void initPages() {
        history = new HistoryPage(page);
        todayDate = LocalDate.now().toString();

        String apiUrl = System.getProperty("env.apiurl", "http://localhost:8080/api");
        String username = System.getProperty("test.user.username", "qaf-test");
        String password = System.getProperty("test.user.password", "qaf-test-password");
        api = new TestApiClient(apiUrl);
        api.login(username, password);
        api.deleteStepsOnDate(todayDate);
        api.deleteWeightOnDate(todayDate);
        api.logSteps(todayDate, 8500);
        api.logWeight(todayDate, 180.0);

        page.setViewportSize(390, 844);
    }

    @AfterClass(alwaysRun = true)
    public void cleanup() {
        try {
            if (api != null) {
                api.deleteStepsOnDate(todayDate);
                api.deleteWeightOnDate(todayDate);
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

    @Test(priority = 0)
    public void weekTitleFitsOnOneLine() {
        step("open /history/weekly at phone width");
        history.openWeekly(baseUrl);

        step("the week's full date range is shown as the title");
        String title = history.getTitle();
        if (!title.matches("[A-Z][a-z]{2} \\d{1,2} – .+")) {
            throw new AssertionError("Expected a date range title like 'Nov 15 – 21', got: '" + title + "'");
        }
        if (!history.isTitleUntruncated()) {
            throw new AssertionError("Expected the date range title to fit without an ellipsis");
        }
    }

    @Test(priority = 1)
    public void monthTitleFitsBesideTheTodayButton() {
        step("open /history/total at phone width and pick a day other than today");
        history.openTotal(baseUrl);
        LocalDate now = LocalDate.now();
        LocalDate other = now.getDayOfMonth() > 1 ? now.minusDays(1) : now;
        history.clickCalendarDay(other.toString());
        history.closeDaySheet();

        step("the month and year still fit on one line");
        if (!history.isTitleUntruncated()) {
            throw new AssertionError("Expected '" + history.getTitle() + "' to fit without an ellipsis");
        }
    }

    @Test(priority = 2)
    public void swipeToLastWeekAndTapADay() {
        LocalDate now = LocalDate.now();
        LocalDate lastSaturday = now.minusDays(now.getDayOfWeek().getValue() % 7 + 1);

        step("open /history/weekly and swipe right to last week");
        history.openWeekly(baseUrl);
        String thisWeek = history.getTitle();
        history.swipeCalendar("right");
        history.waitForTitleNot(thisWeek);

        step("tap last Saturday's column: the card shows it");
        history.clickWeekColumn(dayLabel(lastSaturday));
        history.waitForDayCardTitle(longDay(lastSaturday));
    }

    @Test(priority = 3)
    public void dayOpensInBottomSheet() {
        String sheet = dayLabel(LocalDate.now());

        step("open /history/total at phone width and turn on Steps");
        history.openTotal(baseUrl);
        history.toggleChip("Steps");
        history.waitForRing(todayDate, "steps");

        step("tap today: it opens in a bottom sheet");
        history.clickCalendarDay(todayDate);
        history.waitForDaySheet(sheet);
        if (!history.daySheetContains(sheet, "180 lbs")) {
            throw new AssertionError("Expected today's sheet to show the seeded 180 lbs weight");
        }

        step("close the sheet and turn Steps back off");
        history.closeDaySheet();
        history.toggleChip("Steps");
        history.waitForNoRing(todayDate, "steps");
    }

    @Test(priority = 4)
    public void dragDaySheetDownToClose() {
        String sheet = dayLabel(LocalDate.now());

        step("open today's day sheet from /history/total at phone width");
        history.openTotal(baseUrl);
        history.clickCalendarDay(todayDate);
        history.waitForDaySheet(sheet);

        step("a short drag springs back and the sheet stays open");
        history.dragDaySheetDown(40);
        history.waitForDaySheet(sheet);

        step("dragging far enough closes the sheet");
        history.dragDaySheetDown(200);
        history.waitForDaySheetClosed();
    }

    @Test(priority = 5)
    public void monthFitsWithoutScrolling() {
        step("open /history/total at phone width");
        history.openTotal(baseUrl);

        step("verify the month and the day card fit on screen with no scrolling");
        if (history.pageScrolls()) {
            throw new AssertionError(
                    "Expected the History month and day card to fit a 390x844 screen"
                            + " without scrolling");
        }
    }

    @Test(priority = 6)
    public void dateSitsInTheMiddleOfItsRing() {
        step("open /history/total at phone width");
        history.openTotal(baseUrl);

        step("verify today's number is centered in its ring");
        double off = history.dayNumberOffCenter(todayDate);
        if (off > 0.5) {
            throw new AssertionError("Expected today's number centered in its ring, but it is "
                    + off + "px off");
        }
    }

    @Test(priority = 7)
    public void dateFitsInsideItsRings() {
        step("open /history/total at phone width with all three rings on");
        history.openTotal(baseUrl);
        history.toggleChip("Steps");
        history.waitForRing(todayDate, "steps");
        double inHistory = history.dayNumberClearance(todayDate);
        history.toggleChip("Steps");
        history.waitForNoRing(todayDate, "steps");

        step("open Today's week strip");
        navigateToToday();
        double onToday = new TodayPage(page).weekStripDateClearance();

        step("verify a two-digit date doesn't touch the inner ring on either page");
        if (inHistory < 1 || onToday < 1) {
            throw new AssertionError("Expected at least 1px between the date and its inner ring, got "
                    + inHistory + "px in History and " + onToday + "px on Today");
        }
    }

    @Test(priority = 8)
    public void weightSharesTheFirstRowOfTheDayCard() {
        step("open /history/total at phone width");
        history.openTotal(baseUrl);

        step("verify Calories, Steps and Weight sit on the day card's first row");
        if (!history.areTilesOnFirstRow("Calories", "Steps", "Weight")) {
            throw new AssertionError(
                    "Expected Calories, Steps and Weight on the first row of the day card");
        }
    }
}
