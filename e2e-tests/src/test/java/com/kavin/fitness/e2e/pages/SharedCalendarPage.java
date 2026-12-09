package com.kavin.fitness.e2e.pages;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.AriaRole;

public class SharedCalendarPage {
    private final Page page;

    private static final String SUBNAV_LEADERBOARD = "[role='group'][aria-label='View'] button:has-text(\"Leaderboard\")";
    private static final String SUBNAV_CALENDAR    = "[role='group'][aria-label='View'] button:has-text(\"Calendar\")";
    // Everyone / You / each lifter: filters the calendar to one person.
    private static final String PEOPLE             = "[role='group'][aria-label='Whose workouts']";
    private static final String GRID               = ".sc-grid";
    // The day list (today by default, under the calendar on phones) has one row per lifter.
    private static final String DAY_ROW            = ".sc-side .sc-row";
    private static final String DAY_USER           = ".sc-side .sc-row-name";
    // Nothing shared yet, or (with no friends) the Add friends prompt.
    private static final String EMPTY              = ".sc-empty, .fr-prompt";

    public SharedCalendarPage(Page page) {
        this.page = page;
    }

    private boolean awaitVisible(String selector) {
        try {
            page.locator(selector).first().waitFor(
                    new Locator.WaitForOptions().setTimeout(5000));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public void open(String baseUrl) {
        page.navigate(baseUrl + "/community");
        page.locator(".lb-page").waitFor();
    }

    public boolean hasSubnav() {
        return awaitVisible(SUBNAV_LEADERBOARD) && awaitVisible(SUBNAV_CALENDAR);
    }

    public void clickSharedCalendarTab() {
        page.locator(SUBNAV_CALENDAR).click();
    }

    /** Picks a people chip: "Everyone", "You" or a username. */
    public void choosePerson(String label) {
        Locator chip = page.locator(PEOPLE).getByRole(AriaRole.BUTTON,
                new Locator.GetByRoleOptions().setName(label).setExact(true));
        chip.click();
        page.locator(PEOPLE + " button[aria-pressed='true']").filter(
                new Locator.FilterOptions().setHasText(label)).waitFor();
    }

    /** True once either the calendar grid or the empty-state is visible. */
    public boolean awaitCalendarVisible() {
        try {
            page.locator(GRID + ", " + EMPTY).first().waitFor(
                    new Locator.WaitForOptions().setTimeout(5000));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    // :text-is matches the name's own text, so the signed-in user's row
    // ("qaf-test" + a "You" tag) still matches "qaf-test".
    private Locator userRow(String username) {
        return page.locator(DAY_USER + ":text-is(\"" + username + "\")");
    }

    /** Waits up to 5s for the username to be listed in the open day's panel (today by default). */
    public boolean isUsernameOnCalendar(String username) {
        try {
            userRow(username).first().waitFor(new Locator.WaitForOptions().setTimeout(5000));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** True once the "Only you see your days" note shows (calendar sharing off). */
    public boolean isPrivateNoteVisible() {
        try {
            page.locator(".sc-private").waitFor(new Locator.WaitForOptions().setTimeout(5000));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** True when the calendar has rendered without the "Only you see your days" note. */
    public boolean isPrivateNoteAbsent() {
        page.locator(GRID).first().waitFor(new Locator.WaitForOptions().setTimeout(5000));
        return page.locator(".sc-private").count() == 0;
    }

    /** Opens the lifter's row in the day panel to show their sets. */
    public void expandRow(String username) {
        // The has-locator is matched inside each row, so it can't include .sc-side.
        page.locator(DAY_ROW, new Page.LocatorOptions().setHas(
                        page.locator(".sc-row-name:text-is(\"" + username + "\")")))
                .locator(".sc-row-button").click();
    }

    /**
     * Waits up to 5s for an exercise in the open row showing its weight (e.g.
     * "95 lbs") and a pill with the set's reps (e.g. "5").
     */
    public boolean isSetVisible(String weight, String reps) {
        try {
            page.locator(".sc-side .sc-detail-exercise")
                    .filter(new Locator.FilterOptions().setHasText(weight))
                    .locator(".set-pill:text-is(\"" + reps + "\")").first()
                    .waitFor(new Locator.WaitForOptions().setTimeout(5000));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** True if the session name is shown as a lifter's activity in the open day's panel. */
    public boolean isSessionNameOnCalendar(String sessionName) {
        try {
            page.locator(".sc-side .sc-row-label:has-text(\"" + sessionName + "\")")
                    .first().waitFor(new Locator.WaitForOptions().setTimeout(5000));
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
