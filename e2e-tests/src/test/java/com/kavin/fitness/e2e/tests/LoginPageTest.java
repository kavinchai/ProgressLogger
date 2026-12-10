package com.kavin.fitness.e2e.tests;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

import com.kavin.fitness.e2e.support.Browsers;
import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Playwright;
import org.testng.Reporter;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

/**
 * Tests for the Login page UI elements and error handling.
 * Uses a separate Page (not logged in) to test unauthenticated flows.
 */
public class LoginPageTest {
    private Playwright playwright;
    private Browser browser;
    private BrowserContext context;
    private Page page;
    private String baseUrl;

    @BeforeClass(alwaysRun = true)
    public void setUp() {
        baseUrl = System.getProperty("env.baseurl", "http://localhost:5173");
        playwright = Browsers.newPlaywright();
        browser = Browsers.chromium(playwright);
        context = browser.newContext(new Browser.NewContextOptions().setViewportSize(1920, 1080));
        page = context.newPage();
        page.setDefaultTimeout(10_000);
    }

    @AfterClass(alwaysRun = true)
    public void tearDown() {
        if (context != null) context.close();
        if (browser != null) browser.close();
        if (playwright != null) playwright.close();
    }

    private void step(String msg) {
        System.out.println("  STEP: " + msg);
        Reporter.log(msg, false);
    }

    @Test(priority = 5)
    public void invalidLoginShowsError() {
        step("navigate to /login");
        page.navigate(baseUrl + "/login");
        page.locator("#username").waitFor();

        step("enter invalid credentials and submit");
        page.locator("#username").fill("nonexistent_user_xyz");
        page.locator("#password").fill("wrong_password_123");
        page.locator("button.login-btn[type='submit']").click();

        step("verify error message is displayed");
        page.locator(".login-error").waitFor();
        String error = page.locator(".login-error").innerText();
        if (error == null || error.trim().isEmpty()) {
            throw new AssertionError("Expected an error message but got empty text");
        }
    }

    @Test(priority = 6)
    public void unauthenticatedUserRedirectsToSplashOrLogin() {
        step("navigate to /today without login");
        page.navigate(baseUrl + "/today");
        page.waitForCondition(() -> {
            String url = page.url();
            return url.endsWith("/") || url.contains("/login") || url.contains("/today");
        });

        step("verify not on a protected page (redirected to splash or login)");
        String url = page.url();
        if (url.contains("/today")) {
            Locator sidebar = page.locator(".sidebar");
            if (sidebar.count() > 0 && sidebar.first().isVisible()) {
                throw new AssertionError("Should not be able to access /today without login");
            }
        }
    }

    private void assertElementExists(String cssSelector, String description) {
        try {
            assertThat(page.locator(cssSelector).first()).isAttached();
        } catch (AssertionError e) {
            throw new AssertionError("Expected " + description + " (" + cssSelector + ") to exist", e);
        }
    }
}
