package com.kavin.fitness.e2e.tests;

import static org.testng.Assert.assertTrue;

import com.kavin.fitness.e2e.pages.OfflineMode;
import com.kavin.fitness.e2e.pages.TodayPage;
import com.kavin.fitness.e2e.support.BaseTest;
import com.kavin.fitness.e2e.support.TestApiClient;
import java.time.LocalDate;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

/**
 * With no connection the app opens from the data it saved on the phone and
 * says it's offline. What you log then is kept on the phone, and uploads once
 * the connection is back.
 */
public class OfflineTest extends BaseTest {
    private TodayPage today;
    private OfflineMode offline;
    private TestApiClient api;
    private String todayDate;

    @BeforeClass(dependsOnMethods = "setUpDriverAndLogIn")
    public void initPages() {
        today = new TodayPage(page);
        offline = new OfflineMode(page);
        todayDate = LocalDate.now().toString();

        String apiUrl = System.getProperty("env.apiurl", "http://localhost:8080/api");
        String username = System.getProperty("test.user.username", "qaf-test");
        String password = System.getProperty("test.user.password", "qaf-test-password");
        api = new TestApiClient(apiUrl);
        api.login(username, password);
        api.deleteStepsOnDate(todayDate);
        api.deleteWeightOnDate(todayDate);
        api.logWeight(todayDate, 182.5);

        navigateToToday();
        today.waitForWeightValue("182.5");
    }

    @AfterClass(alwaysRun = true)
    public void cleanup() {
        try {
            offline.reconnect();
        } catch (Exception ignored) {}
        try {
            api.deleteStepsOnDate(todayDate);
            api.deleteWeightOnDate(todayDate);
        } catch (Exception ignored) {}
    }

    @Test(priority = 1)
    public void opensWithSavedDataWhenTheServerCantBeReached() {
        step("cut off the server and reload Today");
        offline.cutOffServer();
        page.reload();

        step("the offline banner shows and today's weight is still there");
        offline.waitForBanner("Offline · showing data from");
        today.waitForWeightValue("182.5");
    }

    @Test(priority = 2, dependsOnMethods = "opensWithSavedDataWhenTheServerCantBeReached")
    public void whatYouLogOfflineIsKeptOnThePhone() {
        step("Add steps, enter 8500, Save");
        today.clickAddSteps();
        today.waitForStepsSheet("Log Steps");
        today.enterSteps("8500");
        today.saveSteps();
        today.waitForStepsValue("8,500");
        offline.waitForBanner("Offline · your changes will upload later");

        step("the steps are still there after reopening the app");
        page.reload();
        today.waitForStepsValue("8,500");
    }

    @Test(priority = 3, dependsOnMethods = "whatYouLogOfflineIsKeptOnThePhone")
    public void uploadsOnceTheConnectionIsBack() {
        step("reconnect and reopen the app");
        offline.reconnect();
        page.reload();

        step("the steps are still on Today and the banner goes away");
        today.waitForStepsValue("8,500");
        offline.waitForNoBanner();

        step("the server has the steps");
        String steps = api.get("/steps").body();
        assertTrue(
                steps.contains("\"logDate\":\"" + todayDate + "\",\"steps\":8500"),
                "steps for today should have uploaded, got: " + steps);
    }
}
