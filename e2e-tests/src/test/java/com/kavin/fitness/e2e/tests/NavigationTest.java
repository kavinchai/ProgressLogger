package com.kavin.fitness.e2e.tests;

import com.kavin.fitness.e2e.pages.NavigationPage;
import com.kavin.fitness.e2e.support.BaseTest;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

import java.util.List;

public class NavigationTest extends BaseTest {
    private NavigationPage nav;

    @BeforeClass(dependsOnMethods = "setUpDriverAndLogIn")
    public void initPages() {
        nav = new NavigationPage(page);
        navigateToToday();
    }

    @Test(priority = 3)
    public void navigateToSettingsViaLink() {
        step("click Settings in sidebar");
        nav.clickSidebarLink("Settings");
        nav.waitForUrlContains("/settings");
        waitForPageLoad();

        step("verify Settings link is active");
        String active = nav.getActiveLinkLabel();
        if (!"Settings".equals(active)) {
            throw new AssertionError("Expected active link 'Settings' but got: " + active);
        }
    }

    private void assertContains(List<String> list, String expected) {
        if (!list.contains(expected)) {
            throw new AssertionError("Expected sidebar to contain '" + expected + "' but got: " + list);
        }
    }
}
