package com.kavin.fitness.e2e.tests;

import com.kavin.fitness.e2e.pages.TodayPage;
import com.kavin.fitness.e2e.pages.WorkoutBuilderModal;
import com.kavin.fitness.e2e.support.BaseTest;
import com.kavin.fitness.e2e.support.TestApiClient;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

import java.time.LocalDate;

/**
 * Logging sets against last time: each set starts with last session's numbers, ✓ logs them,
 * and a bodyweight exercise saves as "BW" with the day's weigh-in, never "0 lbs".
 */
public class SetEntryTest extends BaseTest {
    private static final String LIFT = "E2E Lat Pulldown";
    private static final String BW_LIFT = "E2E Pull-ups";

    private TodayPage today;
    private WorkoutBuilderModal workout;
    private TestApiClient api;
    private String todayDate;
    private String yesterday;

    @BeforeClass(dependsOnMethods = "setUpDriverAndLogIn")
    public void initPages() {
        today = new TodayPage(page);
        workout = new WorkoutBuilderModal(page);
        todayDate = LocalDate.now().toString();
        yesterday = LocalDate.now().minusDays(1).toString();

        String apiUrl = System.getProperty("env.apiurl", "http://localhost:8080/api");
        String username = System.getProperty("test.user.username", "qaf-test");
        String password = System.getProperty("test.user.password", "qaf-test-password");
        api = new TestApiClient(apiUrl);
        api.login(username, password);
        cleanup();
        api.logLiftingWorkout(yesterday, "E2E last time", LIFT, 120.0, 10);
        api.logWeight(todayDate, 172.0);

        navigateToToday();
    }

    @AfterClass(alwaysRun = true)
    public void cleanup() {
        try {
            if (api != null) {
                api.deleteWorkoutsOnDate(todayDate);
                api.deleteWorkoutsOnDate(yesterday, "E2E last time");
                api.deleteWeightOnDate(todayDate);
            }
        } catch (Exception ignored) {}
    }

    @Test(priority = 1)
    public void tickingASetLogsLastTimesNumbers() {
        step("open the workout builder and add " + LIFT);
        today.clickAddWorkout();
        workout.waitUntilVisible();
        workout.clickAddExercise();
        workout.waitForExerciseCount(1);
        workout.enterExerciseName(0, LIFT);
        workout.leaveExerciseName();

        step("set 1 shows last time, 120 × 10");
        String last = workout.lastTime(0, 0);
        if (!last.contains("120 × 10")) {
            throw new AssertionError("Expected last time '120 × 10' but got: " + last);
        }

        step("tap ✓ without typing, then add a bodyweight exercise");
        workout.tickSet(0, 0);
        workout.clickAddExercise();
        workout.waitForExerciseCount(2);
        workout.enterExerciseName(1, BW_LIFT);
        workout.leaveExerciseName();
        workout.useBodyWeight(1, 0);
        workout.enterReps(1, 0, "12");
        workout.save();

        step("Today shows last time's 120 lbs × 10 and the pull-ups as BW × 12");
        waitForModalClosed();
        today.waitForExerciseDetail(LIFT, "120 lbs");
        today.waitForSetReps(LIFT, "10");
        today.waitForExerciseDetail(BW_LIFT, "BW");
        today.waitForSetReps(BW_LIFT, "12");
    }
}
