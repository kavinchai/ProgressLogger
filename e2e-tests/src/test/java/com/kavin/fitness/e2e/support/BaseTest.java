package com.kavin.fitness.e2e.support;

import com.kavin.fitness.e2e.pages.LoginPage;
import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Playwright;
import com.microsoft.playwright.options.LoadState;
import org.testng.Reporter;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;

public abstract class BaseTest {
    protected Playwright playwright;
    protected Browser browser;
    protected BrowserContext context;
    protected Page page;
    protected String baseUrl;

    @BeforeClass(alwaysRun = true)
    public void setUpDriverAndLogIn() {
        baseUrl = System.getProperty("env.baseurl", "http://localhost:5173");
        String apiUrl = System.getProperty("env.apiurl", "http://localhost:8080/api");
        String username = System.getProperty("test.user.username", "qaf-test");
        String password = System.getProperty("test.user.password", "qaf-test-password");

        ensureTestUserExists(apiUrl, username, password);

        playwright = Browsers.newPlaywright();
        browser = Browsers.chromium(playwright);
        // Pin the locale so number formatting (e.g. "8,500") doesn't depend on the host.
        context = browser.newContext(new Browser.NewContextOptions()
                .setViewportSize(1920, 1080)
                .setLocale("en-US"));
        // The achievement celebration sheet would cover the page after a save;
        // AchievementsTest checks the screens, the unit tests check the sheet.
        context.addInitScript("try { localStorage.setItem('achievements.celebrate', 'off'); } catch (e) {}");
        page = context.newPage();
        page.setDefaultTimeout(10_000);

        Reporter.log("Logging in as " + username, true);
        new LoginPage(page).open(baseUrl).login(username, password);
        page.waitForURL(url -> !url.contains("/login"));
        waitForPageLoad();
    }

    private void ensureTestUserExists(String apiUrl, String username, String password) {
        try {
            new TestApiClient(apiUrl).register(username, password);
            Reporter.log("Test user setup: created", true);
        } catch (Exception e) {
            // Usually it already exists; if the API is down, the login says so.
            Reporter.log("Test user not created, logging in anyway: " + e.getMessage(), true);
        }
    }

    @AfterClass(alwaysRun = true)
    public void tearDown() {
        if (context != null) context.close();
        if (browser != null) browser.close();
        if (playwright != null) playwright.close();
    }

    protected void waitForPageLoad() {
        page.waitForLoadState(LoadState.NETWORKIDLE);
    }

    protected void navigateToToday() {
        page.navigate(baseUrl + "/");
        waitForPageLoad();
    }

    protected void step(String description) {
        System.out.println("  STEP: " + description);
        Reporter.log(description, false);
    }

    protected void waitForModalClosed() {
        page.locator(".modal-title").first().waitFor(
                new com.microsoft.playwright.Locator.WaitForOptions()
                        .setState(com.microsoft.playwright.options.WaitForSelectorState.HIDDEN));
    }
}
