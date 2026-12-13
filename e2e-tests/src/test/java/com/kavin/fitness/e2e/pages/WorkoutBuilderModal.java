package com.kavin.fitness.e2e.pages;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.options.AriaRole;

public class WorkoutBuilderModal {
    private final Page page;

    private static final String TITLE = ".modal-title";
    private static final String SESSION_NAME = "input[placeholder*='push, pull, legs' i]";
    // Exact match — saves it from also catching a "Saving…" in-progress label.
    private static final String SAVE = ".modal-box >> button:text-is(\"Add\")";
    private static final String EXERCISE_NAME_INPUTS = "input[placeholder*='exercise name' i]";
    private static final String ADD_SET_BTNS = "button:has-text(\"+ Set\")";

    public WorkoutBuilderModal(Page page) {
        this.page = page;
    }

    // The topmost modal's title: on History the editor opens over the day sheet.
    private Locator titleLocator() {
        return page.locator(TITLE).last();
    }

    public WorkoutBuilderModal waitUntilVisible() {
        titleLocator().waitFor();
        String actual = titleLocator().innerText();
        if (!actual.contains("Log Workout") && !actual.contains("New Exercise")) {
            throw new AssertionError("Expected 'Log Workout' or 'New Exercise' modal but got: " + actual);
        }
        return this;
    }

    public String title() {
        return titleLocator().innerText();
    }

    public String exerciseNameValue(int idx) {
        return page.locator(EXERCISE_NAME_INPUTS).nth(idx).inputValue();
    }

    public void enterSessionName(String name) {
        page.locator(SESSION_NAME).fill(name);
    }

    public void enterExerciseName(int idx, String name) {
        page.locator(EXERCISE_NAME_INPUTS).nth(idx).fill(name);
    }

    /** Set {@code setIdx} (from 0) of exercise {@code exerciseIdx}. Typing in it ticks the set. */
    private Locator setRow(int exerciseIdx, int setIdx) {
        return page.locator(".wbm-exercise-block").nth(exerciseIdx).locator(".st-row").nth(setIdx);
    }

    public void enterWeight(int exerciseIdx, int setIdx, String weight) {
        retype(setRow(exerciseIdx, setIdx).locator("input[aria-label$=' weight']:not([aria-label$=' added weight'])"), weight);
    }

    public void enterReps(int exerciseIdx, int setIdx, String reps) {
        retype(setRow(exerciseIdx, setIdx).locator("input[aria-label$=' reps']"), reps);
    }

    /** Picks what an exercise logs: "Weights", "Timer" or "Distance". */
    public void chooseLogs(int exerciseIdx, String kind) {
        page.locator(".wbm-exercise-block").nth(exerciseIdx)
                .locator("[aria-label='Logs']")
                .getByRole(AriaRole.BUTTON, new Locator.GetByRoleOptions().setName(kind).setExact(true))
                .click();
    }

    /** The sheet's height in CSS pixels, once it has stopped moving. */
    public double sheetHeight() {
        Locator sheet = page.locator(".modal-box").first();
        double[] last = {-1};
        page.waitForCondition(() -> {
            double now = sheet.boundingBox().height;
            boolean still = Math.abs(now - last[0]) < 0.5;
            last[0] = now;
            if (!still) page.waitForTimeout(150);
            return still;
        });
        return last[0];
    }

    /** A run's distance, in the unit shown (mi or km). */
    public void enterDistance(int exerciseIdx, int setIdx, String distance) {
        retype(setRow(exerciseIdx, setIdx).locator("input[aria-label$=' distance']"), distance);
    }

    /** A run's or hold's time as digits, filled in like a timer: "2744" is 27:44. */
    public void enterTime(int exerciseIdx, int setIdx, String digits) {
        retype(setRow(exerciseIdx, setIdx).locator("input[aria-label$=' time']"), digits);
    }

    /**
     * Tapping a grey box (last time's number) empties it, but a box already
     * filled in keeps its number, so clear it first, as a person would.
     */
    static void retype(Locator input, String value) {
        input.fill("");
        input.fill(value);
    }

    /** Taps the set's ✓, which logs last time's numbers if nothing was typed. */
    public void tickSet(int exerciseIdx, int setIdx) {
        setRow(exerciseIdx, setIdx).locator("button[aria-label^='Log set']").click();
    }

    /** Shows "Last time" for the set, e.g. "120 × 10", or "—" for none. */
    public String lastTime(int exerciseIdx, int setIdx) {
        return setRow(exerciseIdx, setIdx).locator(".st-last").innerText();
    }

    /** Turns on the exercise's "Body Weight" switch, so its weight boxes read BW. */
    public void useBodyWeight(int exerciseIdx, int setIdx) {
        page.locator(".wbm-exercise-block").nth(exerciseIdx)
                .getByRole(AriaRole.SWITCH, new Locator.GetByRoleOptions().setName("Body weight exercise"))
                .click();
    }

    // ── Name matching ("Did you mean…?") ─────────────────────────────────────

    /** Moves focus out of the exercise name field (to the sheet's title). */
    public void leaveExerciseName() {
        titleLocator().click();
    }

    private Locator didYouMean() {
        return page.locator(".wbm-did[role='status']");
    }

    /** Waits up to 5s for "Did you mean {name}?"; false if it never shows. */
    public boolean awaitDidYouMean(String name) {
        try {
            didYouMean().filter(new Locator.FilterOptions().setHasText("Did you mean " + name))
                    .first().waitFor(new Locator.WaitForOptions().setTimeout(5000));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public void useSuggestedName(String name) {
        didYouMean().getByRole(AriaRole.BUTTON,
                new Locator.GetByRoleOptions().setName("Use " + name).setExact(true)).click();
    }

    /** Waits for the "✓ Matches your existing lift" note after a name is accepted. */
    public boolean awaitMatchesExistingLift() {
        try {
            page.locator(".wbm-name-ok").first().waitFor(new Locator.WaitForOptions().setTimeout(5000));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public void clickAddSet(int exerciseIdx) {
        page.locator(ADD_SET_BTNS).nth(exerciseIdx).click();
    }

    public void save() {
        page.locator(SAVE).first().click();
    }
}
