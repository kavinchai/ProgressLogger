package com.kavin.fitness.service;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class ActivityNamesTest {

    private static void assertSplit(
            String typed, String name, String meters, Integer seconds) {
        ActivityNames.Split split = ActivityNames.split(typed);
        assertNotNull(split, typed);
        assertEquals(name, split.name(), typed);
        assertEquals(meters == null ? null : new BigDecimal(meters), split.distanceMeters(), typed);
        assertEquals(seconds, split.durationSeconds(), typed);
    }

    @Test
    void split_takesTheDistanceAndTimeOutOfARunName() {
        assertSplit("Run 3 miles 27:44", "Run", "4828.0", 27 * 60 + 44);
        assertSplit("Ran 5k 26:10", "Run", "5000.0", 26 * 60 + 10);
        assertSplit("run 2.5mi", "Run", "4023.4", null);
        assertSplit("Swim 1500m", "Swim", "1500.0", null);
        assertSplit("Walking 2 miles in 1:02:30", "Walk", "3218.7", 3750);
    }

    @Test
    void split_takesTheTimeOutOfAKnownTimedExercise() {
        assertSplit("Plank 60s", "Plank", null, 60);
        assertSplit("Plank 1 min", "Plank", null, 60);
        assertSplit("Dead Hang 1:15", "Dead Hang", null, 75);
        assertSplit("Run - treadmill 20 min", "Run - Treadmill", null, 1200);
        assertSplit("Side Plank 2m", "Side Plank", null, 120);
    }

    @Test
    void savedName_givesEveryRunOneName_andLeavesLiftsAsTyped() {
        assertEquals("Run", ActivityNames.savedName("Running"));
        assertEquals("Run", ActivityNames.savedName("Run 3 miles"));
        assertEquals("Treadmill Run", ActivityNames.savedName("treadmill running"));
        assertEquals("Walking Lunges", ActivityNames.savedName("Walking Lunges"));
        assertEquals("bench press", ActivityNames.savedName("bench press"));
    }

    @Test
    void split_leavesLiftsAndPlainNamesAlone() {
        assertNull(ActivityNames.split("Bench Press"));
        assertNull(ActivityNames.split("Bicep Curls 21s"));
        assertNull(ActivityNames.split("Walking Lunges 20m"));
        assertNull(ActivityNames.split("Walking Lunges 30s"));
        assertNull(ActivityNames.split("Sled Push 20m"));
        assertNull(ActivityNames.split("Farmer's Walk 40m"));
        assertNull(ActivityNames.split("Bench Press 3k"));
        assertNull(ActivityNames.split("Plank 3k"));
        assertNull(ActivityNames.split("Run"));
        assertNull(ActivityNames.split("Plank"));
        assertNull(ActivityNames.split("3 miles"));
    }

    @Test
    void isRun_matchesRunsAndJogsOnly() {
        assertTrue(ActivityNames.isRun("Run"));
        assertTrue(ActivityNames.isRun("Treadmill Run"));
        assertTrue(ActivityNames.isRun("Jog"));
        assertFalse(ActivityNames.isRun("Walk"));
        assertFalse(ActivityNames.isRun("Swim"));
        assertFalse(ActivityNames.isRun("Bench Press"));
    }
}
