package com.kavin.fitness.e2e.pages;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.AriaRole;
import com.microsoft.playwright.options.LoadState;
import com.microsoft.playwright.options.WaitForSelectorState;

public class ProgressPage {
    private final Page page;

    private static final String SESSION_TABLE = "[data-testid='session-history-table']";
    private static final String LOADING = ".loading-state";

    public ProgressPage(Page page) {
        this.page = page;
    }

    private boolean awaitVisible(Locator locator) {
        try {
            locator.first().waitFor(new Locator.WaitForOptions().setTimeout(5000));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean awaitVisible(String selector) {
        return awaitVisible(page.locator(selector));
    }

    public void openStrength(String baseUrl) {
        page.navigate(baseUrl + "/progress/strength");
        waitForLoaded();
    }

    public void reload() {
        page.reload();
        waitForLoaded();
    }

    // Screens open straight from data saved on the phone, so also wait for the
    // server's fresh data to arrive.
    private void waitForLoaded() {
        page.waitForLoadState(LoadState.NETWORKIDLE);
        // Passes at once when nothing is loading.
        page.locator(LOADING).first().waitFor(
                new Locator.WaitForOptions().setState(WaitForSelectorState.HIDDEN));
    }

    public String currentPath() {
        return java.net.URI.create(page.url()).getPath();
    }

    /** The large "Progress" title of the lift list. */
    public boolean isStrengthHeaderVisible() {
        return awaitVisible(page.getByRole(AriaRole.HEADING,
                new Page.GetByRoleOptions().setName("Progress").setExact(true)));
    }

    /** The filter icon beside the title; it opens Choose lifts. */
    private Locator chooseLiftsButton() {
        return page.getByRole(AriaRole.BUTTON,
                new Page.GetByRoleOptions().setName("Choose Lifts").setExact(true));
    }

    // ── Choose lifts dialog ──────────────────────────────────────────────────

    private Locator chooser() {
        return page.getByRole(AriaRole.DIALOG, new Page.GetByRoleOptions().setName("Choose Lifts"));
    }

    /** The filter icon beside the title opens Choose lifts. */
    public void openChooser() {
        chooseLiftsButton().click();
        chooser().waitFor();
    }

    public void searchChooser(String text) {
        chooser().getByRole(AriaRole.SEARCHBOX, new Locator.GetByRoleOptions().setName("Search exercises"))
                .fill(text);
    }

    /** Unticks the lift's checkbox. */
    public void hideLift(String name) {
        chooser().getByRole(AriaRole.CHECKBOX, new Locator.GetByRoleOptions().setName(name)).uncheck();
    }

    public void showAllLifts() {
        chooser().getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Show All")).click();
    }

    public void confirmChooser() {
        chooser().getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Done")).click();
        chooser().waitFor(new Locator.WaitForOptions().setState(WaitForSelectorState.HIDDEN));
    }

    // ── Lift rows ────────────────────────────────────────────────────────────

    private Locator liftCard(String name) {
        return page.locator("[data-testid='lift-grid'] .lift-row[aria-label='" + name + "']");
    }

    public boolean isLiftCardVisible(String name) {
        return awaitVisible(liftCard(name));
    }

    public boolean isLiftCardHidden(String name) {
        try {
            liftCard(name).waitFor(new Locator.WaitForOptions()
                    .setState(WaitForSelectorState.HIDDEN).setTimeout(5000));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public void clickLiftCard(String name) {
        liftCard(name).click();
    }

    /** Tapping a row opens that lift's screen, titled with its name. */
    public boolean isLiftDetailOpen(String name) {
        return awaitVisible(page.locator(".strength-detail-title",
                new Page.LocatorOptions().setHasText(name)));
    }

    // ── Sort (Lifts header) and range (subtitle) ─────────────────────────────

    private Locator pullDown(String prefix) {
        return page.getByRole(AriaRole.BUTTON,
                new Page.GetByRoleOptions().setName(java.util.regex.Pattern.compile("^" + prefix + ": ")));
    }

    private void pick(String prefix, String option) {
        pullDown(prefix).click();
        page.getByRole(AriaRole.MENU, new Page.GetByRoleOptions().setName(prefix).setExact(true))
                .getByRole(AriaRole.MENUITEMRADIO,
                        new Locator.GetByRoleOptions().setName(option).setExact(true))
                .click();
    }

    /** True when the Lifts header holds the sort menu, e.g. "Sort by: Recent". */
    public boolean isSortOnLiftsHeader(String current) {
        return awaitVisible(page.locator("[data-testid='lift-grid']").locator("xpath=ancestor::section[1]")
                .locator(".ios-section-header")
                .getByRole(AriaRole.BUTTON,
                        new Locator.GetByRoleOptions().setName("Sort by: " + current).setExact(true)));
    }

    /** Picks "Recent", "Biggest Change" or "Name" from the Lifts header. */
    public void sortLiftsBy(String option) {
        pick("Sort by", option);
    }

    /** True when the subtitle names the range, e.g. "last 3 months". */
    public boolean isListRange(String words) {
        return awaitVisible(page.locator("header").getByRole(AriaRole.BUTTON,
                new Locator.GetByRoleOptions().setName("Range: " + words).setExact(true)));
    }

    /** Picks "4 Weeks", "3 Months", "6 Months" or "All Time" from the subtitle. */
    public void setListRange(String option) {
        pick("Range", option);
    }

    // ── Detail ───────────────────────────────────────────────────────────────

    public boolean isSessionTableVisible() {
        return awaitVisible(SESSION_TABLE);
    }

    public int getSessionRowCount() {
        return page.locator(SESSION_TABLE + " .ios-row").count();
    }

    public String getCurrentMaxValue() {
        Locator el = page.locator("[data-testid='stat-current-max']");
        return el.count() == 0 ? "" : el.first().innerText();
    }

    public boolean hasPRRow() {
        return awaitVisible(".strength-pr-row");
    }

    public boolean hasPRBadge() {
        return awaitVisible(SESSION_TABLE + " .strength-pr-tag");
    }

}
