package com.kavin.fitness.e2e.tests;

import com.kavin.fitness.e2e.pages.EditExerciseModal;
import com.kavin.fitness.e2e.pages.TodayPage;
import com.kavin.fitness.e2e.pages.WorkoutBuilderModal;
import com.kavin.fitness.e2e.support.BaseTest;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

import static org.testng.Assert.assertEquals;

public class WorkoutLiftingTest extends BaseTest {
    private TodayPage today;
    private WorkoutBuilderModal workout;
    private EditExerciseModal editModal;

    @BeforeClass(dependsOnMethods = "setUpDriverAndLogIn")
    public void initPages() {
        today = new TodayPage(page);
        workout = new WorkoutBuilderModal(page);
        editModal = new EditExerciseModal(page);
        navigateToToday();
        today.deleteWorkoutIfExists();
    }

    @Test(priority = 1)
    public void addSingleLiftingExerciseWithOneSet() {
        step("open workout builder");
        today.clickAddWorkout();
        workout.waitUntilVisible();

        step("session 'Push Day', Bench Press 135x8, save");
        workout.enterSessionName("Push Day");
        workout.enterExerciseName(0, "Bench Press");
        workout.enterWeight(0, 0, "135");
        workout.enterReps(0, 0, "8");
        workout.save();

        step("Bench Press 135 lbs x 8 displayed");
        waitForModalClosed();
        today.waitForExercise("Bench Press");
        today.waitForExerciseDetail("Bench Press", "135 lbs");
        today.waitForSetReps("Bench Press", "8");
    }

    @Test(priority = 2, dependsOnMethods = "addSingleLiftingExerciseWithOneSet")
    public void editExistingLiftingExerciseWeight() {
        step("click Edit on exercise 0");
        today.clickEditExercise(0);
        editModal.waitUntilTitleContains("Bench Press");

        step("edit weight to 145, save");
        editModal.editWeight(0, "145");
        editModal.save();

        step("Bench Press shows weight '145 lbs'");
        waitForModalClosed();
        today.waitForExerciseDetail("Bench Press", "145 lbs");
    }

    @Test(priority = 3, dependsOnMethods = "editExistingLiftingExerciseWeight")
    public void deleteExistingExercise() {
        step("click Edit on exercise 0");
        today.clickEditExercise(0);
        editModal.waitUntilTitleContains("Bench Press");

        step("click Delete");
        editModal.deleteExercise();

        step("Bench Press no longer visible");
        waitForModalClosed();
        if (!today.waitForExerciseGone("Bench Press")) {
            throw new AssertionError("Expected Bench Press to be removed");
        }
    }

    @Test(priority = 4, dependsOnMethods = "deleteExistingExercise")
    public void addLiftingExerciseWithMultipleSets() {
        step("open workout builder, add Squat with 2 sets");
        today.clickAddWorkout();
        workout.waitUntilVisible();
        workout.enterExerciseName(0, "Squat");
        workout.enterWeight(0, 0, "225");
        workout.enterReps(0, 0, "5");
        workout.clickAddSet(0);
        workout.enterWeight(0, 1, "245");
        workout.enterReps(0, 1, "3");
        workout.save();

        step("Squat 225 lbs displayed");
        waitForModalClosed();
        today.waitForExercise("Squat");
        today.waitForExerciseDetail("Squat", "225 lbs");
    }

    @Test(priority = 5)
    public void switchingWhatAnExerciseLogsKeepsTheSheetHeight() {
        // No name, so no name check can pop up and change the height mid-test.
        step("open workout builder: a blank exercise logs weights");
        today.clickAddWorkout();
        workout.waitUntilVisible();
        double before = workout.sheetHeight();

        try {
            step("switch to Distance, then Timer: the sheet doesn't change height");
            workout.chooseLogs(0, "Distance");
            assertEquals(workout.sheetHeight(), before, 1.0);
            workout.chooseLogs(0, "Timer");
            assertEquals(workout.sheetHeight(), before, 1.0);
        } finally {
            page.keyboard().press("Escape");
            waitForModalClosed();
        }

        // A run has no Body Weight row, so its sheet saves that space instead of
        // shrinking. The name stays focused, so no name check shows up.
        step("type a run's name into a fresh sheet: it doesn't shrink");
        today.clickAddWorkout();
        workout.waitUntilVisible();
        double blank = workout.sheetHeight();
        try {
            workout.enterExerciseName(0, "Pool Swim");
            assertEquals(workout.sheetHeight(), blank, 1.0);
        } finally {
            page.keyboard().press("Escape");
            waitForModalClosed();
        }
    }

    @Test(priority = 6)
    public void addRunAndSeeItAfterReload() {
        step("add Run: 3 mi in 27:44");
        today.clickAddWorkout();
        workout.waitUntilVisible();
        workout.enterExerciseName(0, "Run");
        workout.enterDistance(0, 0, "3");
        workout.enterTime(0, 0, "2744");
        workout.save();

        step("Run shows its distance and time, and is still there after a reload");
        waitForModalClosed();
        today.waitForExerciseDetail("Run", "3 mi · 27:44");
        page.reload();
        waitForPageLoad();
        today.waitForExerciseDetail("Run", "3 mi · 27:44");
    }
}
