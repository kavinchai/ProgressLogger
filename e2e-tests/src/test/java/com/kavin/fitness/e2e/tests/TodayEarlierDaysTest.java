package com.kavin.fitness.e2e.tests;

import com.kavin.fitness.e2e.pages.TodayPage;
import com.kavin.fitness.e2e.support.BaseTest;
import com.kavin.fitness.e2e.support.TestApiClient;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import org.testng.Assert;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

/**
 * Swiping Today: right shows the day before with its own log, left goes forward
 * but never past today, and the Today button jumps back. The title is the date.
 */
public class TodayEarlierDaysTest extends BaseTest {
    private static final DateTimeFormatter TITLE = DateTimeFormatter.ofPattern("EEE, MMM d", Locale.US);
    private final String yesterday = LocalDate.now().minusDays(1).toString();
    private final String todayTitle = LocalDate.now().format(TITLE);
    private final String yesterdayTitle = LocalDate.now().minusDays(1).format(TITLE);
    private TestApiClient api;
    private TodayPage today;

    @BeforeClass(dependsOnMethods = "setUpDriverAndLogIn")
    public void seedYesterday() {
        api = new TestApiClient(System.getProperty("env.apiurl", "http://localhost:8080/api"));
        api.login(System.getProperty("test.user.username", "qaf-test"),
                System.getProperty("test.user.password", "qaf-test-password"));
        api.deleteWeightOnDate(yesterday);
        api.logWeight(yesterday, 181.2);

        today = new TodayPage(page);
        navigateToToday();
    }

    @AfterClass(alwaysRun = true)
    public void removeYesterday() {
        if (api != null) api.deleteWeightOnDate(yesterday);
    }

    @Test(priority = 1)
    public void cannotSwipePastToday() {
        step("swipe left on today");
        today.swipeDay("left");
        page.waitForTimeout(600);
        Assert.assertTrue(today.waitForTitle(todayTitle), "Expected to stay on today");
    }

    @Test(priority = 2)
    public void swipingRightShowsYesterday() {
        step("swipe right");
        today.swipeDay("right");
        Assert.assertTrue(today.waitForTitle(yesterdayTitle), "Expected yesterday's date as the title");

        step("yesterday's weight shows");
        today.waitForWeightValue("181.2 lbs");
    }

    @Test(priority = 3, dependsOnMethods = "swipingRightShowsYesterday")
    public void todayLinkJumpsBack() {
        step("tap Today");
        today.clickBackToToday();
        Assert.assertTrue(today.waitForTitle(todayTitle), "Expected to be back on today");
    }
}
