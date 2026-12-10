package com.kavin.fitness.e2e.tests;

import com.kavin.fitness.e2e.pages.EditExerciseModal;
import com.kavin.fitness.e2e.pages.TodayPage;
import com.kavin.fitness.e2e.pages.WorkoutBuilderModal;
import com.kavin.fitness.e2e.support.BaseTest;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

public class WorkoutMultiExerciseTest extends BaseTest {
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
    public void addMultipleExercisesInOneSession() {
        step("start the workout with Overhead Press 95x10");
        addExercise("Overhead Press", "95", "10");

        step("Add Exercise: Bicep Curls 30x12");
        addExercise("Bicep Curls", "30", "12");

        step("Add Exercise: Lateral Raises 20x15");
        addExercise("Lateral Raises", "20", "15");

        step("verify all three exercises displayed");
        today.waitForExercise("Overhead Press");
        today.waitForExerciseDetail("Overhead Press", "95 lbs");
        today.waitForExercise("Bicep Curls");
        today.waitForExerciseDetail("Bicep Curls", "30 lbs");
        today.waitForExercise("Lateral Raises");
        today.waitForExerciseDetail("Lateral Raises", "20 lbs");
    }

    @Test(priority = 2, dependsOnMethods = "addMultipleExercisesInOneSession")
    public void deleteMiddleExerciseLeavesOthers() {
        step("click Edit on Bicep Curls");
        today.clickEditExercise("Bicep Curls");
        editModal.waitUntilTitleContains("Bicep Curls");

        step("delete Bicep Curls");
        editModal.deleteExercise();
        waitForModalClosed();

        step("verify Bicep Curls is gone but others remain");
        if (!today.waitForExerciseGone("Bicep Curls")) {
            throw new AssertionError("Expected Bicep Curls to be deleted");
        }
        today.waitForExercise("Overhead Press");
        today.waitForExercise("Lateral Raises");
    }

    /** One exercise per sheet: Start workout first, then Add Exercise. */
    private void addExercise(String name, String weight, String reps) {
        today.clickAddWorkout();
        workout.waitUntilVisible();
        workout.enterExerciseName(0, name);
        workout.enterWeight(0, 0, weight);
        workout.enterReps(0, 0, reps);
        workout.save();
        waitForModalClosed();
        today.waitForExercise(name);
    }
}
