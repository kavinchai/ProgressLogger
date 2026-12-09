package com.kavin.fitness.e2e.pages;

import com.microsoft.playwright.Locator;
import com.microsoft.playwright.Page;

public class EditExerciseModal {
    private final Page page;

    private static final String TITLE = ".modal-title";
    private static final String SAVE = ".modal-box >> button:text-is(\"Save\")";
    private static final String DELETE = ".modal-box >> button:text-is(\"Delete Exercise\")";

    public EditExerciseModal(Page page) {
        this.page = page;
    }

    public EditExerciseModal waitUntilTitleContains(String expected) {
        page.locator(TITLE).waitFor();
        String actual = page.locator(TITLE).innerText();
        if (!actual.contains(expected)) {
            throw new AssertionError("Expected title to contain '" + expected + "' but got: " + actual);
        }
        return this;
    }

    public void editWeight(int setIdx, String weight) {
        WorkoutBuilderModal.retype(
                page.locator(".modal-box .st-row").nth(setIdx).locator("input[aria-label$=' weight']"), weight);
    }

    public void save() {
        page.locator(SAVE).first().click();
    }

    /**
     * Delete the exercise via the inline confirmation flow:
     * click "Delete Exercise" → click "Confirm Delete" → click "Done".
     */
    public void deleteExercise() {
        page.locator(DELETE).first().click();
        page.locator(".modal-box >> button:text-is(\"Confirm Delete\")").click();
        Locator done = page.locator(".modal-box >> button:has-text(\"Done\")");
        done.waitFor(new Locator.WaitForOptions().setTimeout(30000));
        done.click();
    }
}
