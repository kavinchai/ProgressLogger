package com.kavin.fitness.e2e.pages;

import static com.microsoft.playwright.assertions.PlaywrightAssertions.assertThat;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.AriaRole;
import com.microsoft.playwright.options.WaitForSelectorState;

/**
 * The History calendar: chips pick what shows on each date, one round button
 * folds Month into Week, swiping moves a month (or week), and the card below
 * opens the selected day in a sheet.
 */
public class HistoryPage {
    private final Page page;

    private static final String TITLE = "h1.hcal-title";
    private static final String WEEK_VIEW = ".hcal-page.is-week";
    private static final String MONTH_VIEW = ".hcal-page:not(.is-week)";
    private static final String CHIPS = "[role='group'][aria-label='Show on calendar']";
    private static final String WEEK_CHART = "[role='group'][aria-label='Week chart']";
    private static final String DAY_CARD = "section[aria-label='Selected day']";
    // Days of the shown month (days of the months around it are faded, .is-outside).
    private static final String MONTH_DAYS = ".hcal-day:not(.is-outside)";

    public HistoryPage(Page page) {
        this.page = page;
    }

    private boolean awaitVisible(String selector) {
        return awaitVisible(page.locator(selector).first());
    }

    private boolean awaitVisible(Locator locator) {
        try {
            locator.waitFor(new Locator.WaitForOptions().setTimeout(5000));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private Locator button(String name) {
        return page.getByRole(AriaRole.BUTTON,
                new Page.GetByRoleOptions().setName(name).setExact(true));
    }

    private Locator day(String isoDate) {
        return page.locator("[data-testid='calendar-day-" + isoDate + "']");
    }

    // ── Opening and switching views ─────────────────────────────────────────

    /** The old Week link: opens History in Week view. */
    public void openWeekly(String baseUrl) {
        page.navigate(baseUrl + "/history/weekly");
        page.locator(WEEK_VIEW).waitFor();
    }

    /** The old Month link: opens History in Month view. */
    public void openTotal(String baseUrl) {
        page.navigate(baseUrl + "/history/total");
        page.locator(MONTH_VIEW).waitFor();
    }

    /** The large title: "December 2026" or "Dec 6 – 12"; "" if it isn't shown. */
    public String getTitle() {
        Locator title = page.locator(TITLE);
        return awaitVisible(title) ? title.innerText() : "";
    }

    /** Waits (retrying) until the large title reads exactly {@code text}. */
    public void waitForTitle(String text) {
        assertThat(page.locator(TITLE)).hasText(text);
    }

    /** Waits (retrying) until the large title no longer reads {@code text}. */
    public void waitForTitleNot(String text) {
        assertThat(page.locator(TITLE)).not().hasText(text);
    }

    /** True when the title's full text fits (not cut off with an ellipsis). */
    public boolean isTitleUntruncated() {
        return (Boolean) page.locator(TITLE).evaluate("el => el.scrollWidth <= el.clientWidth");
    }

    /** Taps the round button beside the title: Month folds into Week. */
    public void showWeek() {
        button("Show week").click();
        page.locator(WEEK_VIEW).waitFor();
    }

    /** Taps the round button again: Week unfolds into Month. */
    public void showMonth() {
        button("Show month").click();
        page.locator(MONTH_VIEW).waitFor();
    }

    public boolean isSwitchButtonVisible(String label) {
        return awaitVisible(button(label));
    }

    /** Swipes the calendar like a finger ("right" = earlier, "left" = later). */
    public void swipeCalendar(String direction) {
        page.evaluate("dir => {"
                + "const el = document.querySelector('.hcal-body');"
                + "const y = el.getBoundingClientRect().top + 120;"
                + "const to = dir === 'right' ? 330 : 60;"
                + "const touch = x => new Touch({identifier: 1, target: el, clientX: x, clientY: y});"
                + "const fire = (type, x) => el.dispatchEvent(new TouchEvent(type, {bubbles: true,"
                + " cancelable: true, touches: type === 'touchend' ? [] : [touch(x)], changedTouches: [touch(x)]}));"
                + "fire('touchstart', 200); fire('touchmove', 265); fire('touchmove', to); fire('touchend', to);"
                + "}", direction);
    }

    /** The Today button beside the title, shown while another day is selected. */
    public void clickToday() {
        button("Today").click();
    }

    // ── Chips ───────────────────────────────────────────────────────────────

    private Locator chip(String label) {
        return page.locator(CHIPS).getByRole(AriaRole.BUTTON,
                new Locator.GetByRoleOptions().setName(label).setExact(true));
    }

    public void toggleChip(String label) {
        chip(label).click();
    }

    public boolean isChipPressed(String label) {
        return "true".equals(chip(label).getAttribute("aria-pressed"));
    }

    // ── Month calendar ──────────────────────────────────────────────────────

    public boolean isCalendarVisible() {
        return awaitVisible(MONTH_DAYS);
    }

    public int getMonthDayCount() {
        return page.locator(MONTH_DAYS).count();
    }

    public void clickCalendarDay(String isoDate) {
        day(isoDate).click();
    }

    /** Waits until a calendar day's accessible label contains {@code text}. */
    public void waitForCalendarDayLabel(String isoDate, String text) {
        page.locator("[data-testid='calendar-day-" + isoDate + "'][aria-label*='" + text + "']")
                .waitFor();
    }

    public boolean isTodayMarked() {
        return awaitVisible(".hcal-day[aria-current='date']");
    }

    public void waitForDaySelected(String isoDate) {
        assertThat(day(isoDate)).hasAttribute("aria-pressed", "true");
    }

    /** Waits for a goal ring ("calories", "protein", "steps") on a day. */
    public void waitForRing(String isoDate, String metric) {
        day(isoDate).locator("[data-ring='" + metric + "']").waitFor(
                new Locator.WaitForOptions().setState(WaitForSelectorState.ATTACHED));
    }

    public void waitForNoRing(String isoDate, String metric) {
        day(isoDate).locator("[data-ring='" + metric + "']").waitFor(
                new Locator.WaitForOptions().setState(WaitForSelectorState.DETACHED));
    }

    public boolean hasWorkoutDot(String isoDate) {
        return awaitVisible(day(isoDate).locator(".hcal-dot"));
    }

    // ── Week chart ──────────────────────────────────────────────────────────

    public int getWeekChartColumnCount() {
        return page.locator(WEEK_CHART + " button.hcal-col").count();
    }

    /** One day's column, by its label (e.g. "Sun, Dec 6"). */
    private Locator weekColumn(String dayLabel) {
        return page.locator(WEEK_CHART + " button.hcal-col[aria-label='" + dayLabel + "']");
    }

    public void clickWeekColumn(String dayLabel) {
        weekColumn(dayLabel).click();
    }

    /** Height in px of a day's bar for a measure, or -1 when there's no such bar. */
    public double weekBarHeight(String dayLabel, String metric) {
        Locator bar = weekColumn(dayLabel).locator("[data-bar='" + metric + "']");
        if (bar.count() == 0) return -1;
        return ((Number) bar.evaluate("el => el.getBoundingClientRect().height")).doubleValue();
    }

    public void waitForWeekBar(String dayLabel, String metric, boolean shown) {
        weekColumn(dayLabel).locator("[data-bar='" + metric + "']").waitFor(
                new Locator.WaitForOptions().setState(
                        shown ? WaitForSelectorState.ATTACHED : WaitForSelectorState.DETACHED));
    }

    // ── Day card and sheet ──────────────────────────────────────────────────

    /** Waits until the card's title contains e.g. "Sunday, December 6". */
    public void waitForDayCardTitle(String text) {
        assertThat(page.locator(DAY_CARD + " .hcal-card-title")).containsText(text);
    }

    public boolean dayCardContains(String text) {
        return awaitVisible(page.locator(DAY_CARD).getByText(text).first());
    }

    /** Taps the card: the editable day opens in a sheet titled e.g. "Sun, Dec 6". */
    public void openDaySheet(String title) {
        page.locator(DAY_CARD + " button.hcal-card").click();
        waitForDaySheet(title);
    }

    public void clickAddExerciseInDaySheet() {
        page.locator(".modal-box .status-add-chip:text-is(\"Add exercise\")").click();
    }

    /**
     * How far the day number sits from the middle of its ring, in pixels
     * (the larger of the sideways and up-down distances).
     */
    public double dayNumberOffCenter(String isoDate) {
        Locator day = day(isoDate);
        day.waitFor();
        return ((Number) day.evaluate(
                "el => {"
                        + " const f = el.querySelector('.hcal-day-face').getBoundingClientRect();"
                        + " const n = el.querySelector('.hcal-num').getBoundingClientRect();"
                        + " return Math.max("
                        + "   Math.abs((f.left + f.width / 2) - (n.left + n.width / 2)),"
                        + "   Math.abs((f.top + f.height / 2) - (n.top + n.height / 2)));"
                        + " }")).doubleValue();
    }

    /** True when the day card's tiles named here all sit on its first row. */
    public boolean areTilesOnFirstRow(String... labels) {
        page.locator(".hcal-card .hcal-tile").first().waitFor();
        return (Boolean) page.locator(".hcal-card .hcal-tiles").evaluate(
                "(el, labels) => {"
                        + " const tiles = [...el.querySelectorAll('.hcal-tile')];"
                        + " const top = Math.min(...tiles.map(t => t.getBoundingClientRect().top));"
                        + " return labels.every(l => tiles.some(t =>"
                        + "   t.querySelector('.hcal-tile-label').textContent.trim() === l"
                        + "   && Math.abs(t.getBoundingClientRect().top - top) < 1));"
                        + " }",
                labels);
    }

    /** True when the page is taller than the screen, so it has to scroll. */
    public boolean pageScrolls() {
        page.locator(".hcal-card").waitFor();
        return (Boolean) page.evaluate(
                "() => document.documentElement.scrollHeight > window.innerHeight");
    }

    private Locator daySheet(String title) {
        return page.getByRole(AriaRole.DIALOG, new Page.GetByRoleOptions().setName(title));
    }

    public void waitForDaySheet(String title) {
        assertThat(daySheet(title)).isVisible();
    }

    public boolean daySheetContains(String title, String text) {
        return awaitVisible(daySheet(title).getByText(text).first());
    }

    public void closeDaySheet() {
        page.locator(".modal-box .modal-close").click();
        page.locator(".modal-box").waitFor(
                new Locator.WaitForOptions().setState(WaitForSelectorState.DETACHED));
    }

    /**
     * Drags the open sheet's header down by {@code px}, like a finger. The
     * test browser has no touchscreen, so the touch events are dispatched.
     */
    public void dragDaySheetDown(int px) {
        page.locator(".modal-box .modal-header").evaluate(
                "(el, px) => {"
                        + "  const y0 = el.getBoundingClientRect().top + 10;"
                        + "  const fire = (type, y) => {"
                        + "    const t = new Touch({ identifier: 1, target: el, clientX: 100, clientY: y });"
                        + "    el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true,"
                        + "      touches: type === 'touchend' ? [] : [t], changedTouches: [t] }));"
                        + "  };"
                        + "  fire('touchstart', y0);"
                        + "  fire('touchmove', y0 + px / 2);"
                        + "  fire('touchmove', y0 + px);"
                        + "  fire('touchend', y0 + px);"
                        + "}",
                px);
    }

    public void waitForDaySheetClosed() {
        page.locator(".modal-box").waitFor(
                new Locator.WaitForOptions().setState(WaitForSelectorState.DETACHED));
    }
}
