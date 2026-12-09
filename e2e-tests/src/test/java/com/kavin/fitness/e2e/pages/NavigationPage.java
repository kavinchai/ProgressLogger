package com.kavin.fitness.e2e.pages;

import com.microsoft.playwright.Page;

public class NavigationPage {
    private final Page page;

    private static final String SIDEBAR_ACTIVE_LINK = ".sidebar-nav .sidebar-link.active";
    private static final String SIDEBAR_LOGO = ".sidebar-logo";
    private static final String SIDEBAR_LOGOUT = ".sidebar-logout";

    public NavigationPage(Page page) {
        this.page = page;
    }

    public void waitForSidebar() {
        page.locator(SIDEBAR_LOGO).waitFor();
    }

    public String getActiveLinkLabel() {
        return page.locator(SIDEBAR_ACTIVE_LINK).innerText();
    }

    public void clickSidebarLink(String label) {
        page.locator("nav.sidebar-nav a", new Page.LocatorOptions().setHasText(label)).click();
    }

    public void waitForUrlContains(String path) {
        page.waitForURL(url -> url.contains(path));
    }

    public void clickLogout() {
        page.locator(SIDEBAR_LOGOUT).click();
    }
}
