package com.kavin.fitness.e2e.pages;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.AriaRole;
import com.microsoft.playwright.options.WaitForSelectorState;

public class LeaderboardPage {
    private final Page page;

    private static final String PAGE = ".lb-page";
    // The public hero title, or the large "Community" title when signed in.
    private static final String TITLE = ".lb-title, .lb-page .ios-large-title";
    private static final String LOADED = ".lb-board-body, .lb-empty";
    // A chip per chosen lift (the Edit lifts button sits in the same row).
    // Signed in, a chip also shows your rank: "Bench Press #3".
    private static final String LIFT_CHOICES = "[role='group'][aria-label='Lift']";
    // This month | All time switch in the board card.
    private static final String PERIOD = "[role='group'][aria-label='Period']";
    private static final String EMPTY = ".lb-empty";
    // Signed in, Community opens on Calendar; this tab shows the boards.
    private static final String VIEW_LEADERBOARD =
            "[role='group'][aria-label='View'] button:text-is(\"Leaderboard\")";

    public LeaderboardPage(Page page) {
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
        waitForLoaded();
    }

    /**
     * Shows the Leaderboard (the page opens on Calendar) and waits for the board
     * or an empty / error message. Signed in only: signed out there's no board.
     */
    public void waitForLoaded() {
        page.locator(PAGE).waitFor();
        Locator tab = page.locator(VIEW_LEADERBOARD);
        if (tab.count() > 0) tab.click();
        page.locator(LOADED).first().waitFor();
    }

    // The lift's chip, matched by name with or without your rank after it.
    private Locator liftChip(String name) {
        return page.locator(LIFT_CHOICES).getByRole(AriaRole.BUTTON,
                new Locator.GetByRoleOptions().setName(java.util.regex.Pattern.compile(
                        // Escape by hand: the browser's regex has no \Q...\E quoting.
                        "^" + name.replaceAll("[.*+?^${}()|\\[\\]\\\\]", "\\\\$0") + "( #\\d+)?$")));
    }

    /** Shows the given lift's board when it has one; no-op when it doesn't. */
    public void chooseLift(String name) {
        Locator chip = liftChip(name);
        if (chip.count() == 0) return;
        if ("true".equals(chip.getAttribute("aria-pressed"))) return;
        chip.click();
        assertPressed(chip);
    }

    private static void assertPressed(Locator button) {
        com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat(button)
                .hasAttribute("aria-pressed", "true");
    }

    public boolean isTitleVisible() {
        return awaitVisible(TITLE);
    }

    public String getTitle() {
        return page.locator(TITLE).innerText();
    }

    public boolean hasLiftChoices() {
        return awaitVisible(LIFT_CHOICES);
    }

    public boolean hasPeriodSwitch() {
        return awaitVisible(PERIOD);
    }

    private Locator periodButton(String label) {
        return page.locator(PERIOD).getByRole(AriaRole.BUTTON,
                new Locator.GetByRoleOptions().setName(label).setExact(true));
    }

    public String getActivePeriod() {
        return page.locator(PERIOD + " button[aria-pressed='true']").innerText().trim();
    }

    public void choosePeriod(String label) {
        periodButton(label).click();
    }

    public void waitForActivePeriod(String label) {
        assertPressed(periodButton(label));
    }

    public boolean isEmptyMessageVisible() {
        return awaitVisible(EMPTY);
    }

    private Locator boardRow(String username) {
        // The ranked list in the board card.
        return page.locator(".lb-board-body .lb-name").getByText(username,
                new Locator.GetByTextOptions().setExact(true));
    }

    /** True if the username is a row on the current lift's board right now (call after waitForLoaded). */
    public boolean isUsernameOnBoard(String username) {
        return boardRow(username).count() > 0;
    }

    /** Waits up to 5s for the username to appear on the current lift's board. */
    public boolean awaitUsernameOnBoard(String username) {
        try {
            boardRow(username).first().waitFor(new Locator.WaitForOptions().setTimeout(5000));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** Your rank on the lift's chip, e.g. "#3"; "" when the chip shows none. */
    public String getLiftChipRank(String name) {
        Locator rank = liftChip(name).locator(".lb-chip-rank");
        return rank.count() == 0 ? "" : rank.innerText().trim();
    }

    /** Your highlighted row on the current board (waits up to 5s); null if absent. */
    private Locator myRow(String username) {
        Locator row = page.locator(".lb-board-body li.lb-row-me").filter(
                new Locator.FilterOptions().setHasText(username));
        try {
            row.first().waitFor(new Locator.WaitForOptions().setTimeout(5000));
            return row.first();
        } catch (Exception e) {
            return null;
        }
    }

    public boolean isMyRowHighlighted(String username) {
        return myRow(username) != null;
    }

    /** What your row says it takes to move up, e.g. "10 lbs to pass dana (#2)". */
    public String getMyRowGapText(String username) {
        Locator row = myRow(username);
        if (row == null) return "";
        Locator gap = row.locator(".lb-row-gap-to");
        return gap.count() == 0 ? "" : gap.innerText().trim();
    }

    // ── Choose lifts dialog (signed in) ──────────────────────────────────────

    private Locator chooser() {
        return page.getByRole(AriaRole.DIALOG, new Page.GetByRoleOptions().setName("Choose Lifts"));
    }

    public void openChooser() {
        page.getByRole(AriaRole.BUTTON, new Page.GetByRoleOptions().setName("Edit Lifts")).click();
        chooser().waitFor();
    }

    /** Ticks the lift's checkbox in the dialog (no-op if already ticked). */
    public void tickLiftInChooser(String name) {
        chooser().getByRole(AriaRole.CHECKBOX, new Locator.GetByRoleOptions().setName(name)).check();
    }

    /** Waits up to 5s for the lift to be listed in the dialog. */
    public boolean awaitLiftInChooser(String name) {
        try {
            chooser().getByRole(AriaRole.CHECKBOX, new Locator.GetByRoleOptions().setName(name))
                    .waitFor(new Locator.WaitForOptions().setTimeout(5000));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public boolean isLiftTickedInChooser(String name) {
        return chooser().getByRole(AriaRole.CHECKBOX, new Locator.GetByRoleOptions().setName(name)).isChecked();
    }

    public void cancelChooser() {
        chooser().getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Cancel")).click();
        chooser().waitFor(new Locator.WaitForOptions().setState(WaitForSelectorState.HIDDEN));
    }

    public void confirmChooser() {
        chooser().getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName("Done")).click();
        chooser().waitFor(new Locator.WaitForOptions().setState(WaitForSelectorState.HIDDEN));
    }

    /**
     * True if the lift is one of the board's lifts right now: an item in the
     * "Lift" menu, or the board's title when only one lift is chosen.
     */
    public boolean hasLiftChip(String name) {
        return liftChip(name).count() > 0;
    }

    public boolean awaitLiftChip(String name) {
        long deadline = System.currentTimeMillis() + 5000;
        while (System.currentTimeMillis() < deadline) {
            if (hasLiftChip(name)) return true;
            page.waitForTimeout(250);
        }
        return false;
    }
}
