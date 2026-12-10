package com.kavin.fitness.e2e.tests;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

import com.kavin.fitness.e2e.pages.NavigationPage;
import com.kavin.fitness.e2e.support.BaseTest;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

/**
 * Verifies the logout flow: clicking Log out clears the session and prevents
 * authenticated routes from rendering (user is redirected away from /today).
 *
 * Each test class brings up its own browser and logs in fresh via BaseTest,
 * so logging out here only affects this class's session.
 */
public class LogoutTest extends BaseTest {
    private NavigationPage nav;

    @BeforeClass(dependsOnMethods = "setUpDriverAndLogIn")
    public void initPages() {
        nav = new NavigationPage(page);
        navigateToToday();
        nav.waitForSidebar();
    }

    @Test(priority = 2)
    public void clickingLogoutRedirectsAwayFromTodayPage() {
        step("click Log out");
        nav.clickLogout();

        step("wait until /today is no longer accessible");
        // After logout the unauthenticated routes take over (Splash, Login,
        // or the signed-out Community page). The sidebar is not rendered for
        // unauthenticated users.
        assertThat(page.locator(".sidebar")).hasCount(0);
    }

    @Test(priority = 3, dependsOnMethods = "clickingLogoutRedirectsAwayFromTodayPage")
    public void directNavigationToTodayDoesNotRenderProtectedUI() {
        step("attempt to navigate to /today while logged out");
        page.navigate(baseUrl + "/today");
        waitForPageLoad();

        step("verify the protected Today page UI does not render");
        // Unauthenticated routes don't mount the AppLayout, so .sidebar should
        // remain absent regardless of URL.
        assertThat(page.locator(".sidebar")).hasCount(0);
    }
}
