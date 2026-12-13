package com.kavin.fitness.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.kavin.fitness.dto.PREntryDTO;
import com.kavin.fitness.dto.StrengthProgressDTO;
import com.kavin.fitness.model.ExerciseSet;
import com.kavin.fitness.model.User;
import com.kavin.fitness.model.WorkoutSession;
import com.kavin.fitness.repository.ExerciseSetRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
class ProgressServiceTest {

    @Mock ExerciseSetRepository exerciseSetRepository;
    @InjectMocks ProgressService progressService;

    private User user;

    @BeforeEach
    void setUp() {
        user = new User();
        user.setUsername("testuser");
        ReflectionTestUtils.setField(user, "id", 1L);
    }

    // ── getStrengthProgress ──────────────────────────────────────────────────

    @Test
    void getStrengthProgress_returnsEmptyWhenNoExercises() {
        when(exerciseSetRepository.findByUserIdIn(List.of(1L))).thenReturn(List.of());

        List<StrengthProgressDTO> result = progressService.getStrengthProgress(1L);

        assertTrue(result.isEmpty());
    }

    @Test
    void getStrengthProgress_groupsByExerciseAndDate() {
        WorkoutSession session = session(LocalDate.of(2026, 3, 1));
        ExerciseSet set1 = exerciseSet(session, "Bench Press", 1, 6, "135");
        ExerciseSet set2 = exerciseSet(session, "Bench Press", 2, 6, "135");

        when(exerciseSetRepository.findByUserIdIn(List.of(1L))).thenReturn(List.of(set1, set2));

        List<StrengthProgressDTO> result = progressService.getStrengthProgress(1L);

        assertEquals(1, result.size());
        assertEquals("Bench Press", result.get(0).getExerciseName());
        assertEquals(1, result.get(0).getData().size());

        StrengthProgressDTO.SessionData data = result.get(0).getData().get(0);
        assertEquals(LocalDate.of(2026, 3, 1), data.getSessionDate());
        assertEquals(new BigDecimal("135"), data.getMaxWeightLbs());
        assertEquals(2, data.getSetCount());
        assertEquals("6/6", data.getRepScheme());
    }

    @Test
    void getStrengthProgress_keyLiftsAppearFirst() {
        // "Squats" is a key lift; "Curls" is not
        WorkoutSession session = session(LocalDate.of(2026, 3, 1));

        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(
                        List.of(
                                exerciseSet(session, "Curls", 1, 12, "30"),
                                exerciseSet(session, "Squats", 1, 5, "225")));

        List<StrengthProgressDTO> result = progressService.getStrengthProgress(1L);

        assertEquals(2, result.size());
        assertEquals("Squats", result.get(0).getExerciseName());
        assertEquals("Curls", result.get(1).getExerciseName());
    }

    @Test
    void getStrengthProgress_separatesSessionsByWeight() {
        WorkoutSession session = session(LocalDate.of(2026, 3, 1));
        ExerciseSet light = exerciseSet(session, "Bench Press", 1, 10, "95");
        ExerciseSet heavy = exerciseSet(session, "Bench Press", 2, 5, "135");

        when(exerciseSetRepository.findByUserIdIn(List.of(1L))).thenReturn(List.of(light, heavy));

        List<StrengthProgressDTO> result = progressService.getStrengthProgress(1L);

        // Two entries for the same date — one per weight, heavier first
        assertEquals(2, result.get(0).getData().size());
        assertEquals(new BigDecimal("135"), result.get(0).getData().get(0).getMaxWeightLbs());
        assertEquals(new BigDecimal("95"), result.get(0).getData().get(1).getMaxWeightLbs());
    }

    @Test
    void getStrengthProgress_sortsHigherSetCountBeforeLowerWhenWeightTied() {
        WorkoutSession session = session(LocalDate.of(2026, 3, 1));
        // Three sets at 135 lbs
        ExerciseSet s1 = exerciseSet(session, "Bench Press", 1, 6, "135");
        ExerciseSet s2 = exerciseSet(session, "Bench Press", 2, 6, "135");
        ExerciseSet s3 = exerciseSet(session, "Bench Press", 3, 6, "135");

        WorkoutSession session2 = session(LocalDate.of(2026, 3, 2));
        ReflectionTestUtils.setField(session2, "id", 2L);
        // Two sets at 135 lbs on a different date
        ExerciseSet s4 = exerciseSet(session2, "Bench Press", 1, 6, "135");
        ExerciseSet s5 = exerciseSet(session2, "Bench Press", 2, 6, "135");

        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(List.of(s1, s2, s3, s4, s5));

        List<StrengthProgressDTO> result = progressService.getStrengthProgress(1L);
        List<StrengthProgressDTO.SessionData> data = result.get(0).getData();

        assertEquals(2, data.size());
        assertEquals(3, data.get(0).getSetCount()); // 3-set entry first
        assertEquals(2, data.get(1).getSetCount());
    }

    @Test
    void getStrengthProgress_sortsHigherTotalRepsBeforeLowerWhenWeightAndSetsTied() {
        WorkoutSession session1 = session(LocalDate.of(2026, 3, 1));
        WorkoutSession session2 = session(LocalDate.of(2026, 3, 2));
        ReflectionTestUtils.setField(session2, "id", 2L);

        // Same weight, same set count, but different reps
        ExerciseSet lowReps = exerciseSet(session1, "Bench Press", 1, 5, "135"); // 5 reps
        ExerciseSet highReps = exerciseSet(session2, "Bench Press", 1, 8, "135"); // 8 reps

        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(List.of(lowReps, highReps));

        List<StrengthProgressDTO> result = progressService.getStrengthProgress(1L);
        List<StrengthProgressDTO.SessionData> data = result.get(0).getData();

        assertEquals(2, data.size());
        assertEquals("8", data.get(0).getRepScheme()); // higher total reps first
        assertEquals("5", data.get(1).getRepScheme());
    }

    @Test
    void getStrengthProgress_includesHoldsAndRunsWithTheirKind() {
        WorkoutSession session = session(LocalDate.of(2026, 4, 1));
        ExerciseSet heavy = timedSet(session, "Plank", 2, 45);
        heavy.setAddedWeightLbs(new BigDecimal("25"));
        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(
                        List.of(
                                exerciseSet(session, "Bench Press", 1, 5, "135"),
                                timedSet(session, "Plank", 1, 60),
                                heavy,
                                cardioSet(session, "Run", 1, "4828.0", 1664)));

        Map<String, StrengthProgressDTO> byName =
                progressService.getStrengthProgress(1L).stream()
                        .collect(Collectors.toMap(StrengthProgressDTO::getExerciseName, p -> p));

        assertEquals("lift", byName.get("Bench Press").getKind());
        StrengthProgressDTO plank = byName.get("Plank");
        assertEquals("time", plank.getKind());
        assertEquals(60, plank.getData().get(0).getDurationSeconds());
        assertEquals(2, plank.getData().get(0).getSetCount());
        StrengthProgressDTO run = byName.get("Run");
        assertEquals("distance", run.getKind());
        assertEquals(new BigDecimal("4828.0"), run.getData().get(0).getDistanceMeters());
        assertEquals(1664, run.getData().get(0).getDurationSeconds());
    }

    @Test
    void getStrengthProgress_sortsByDateAscWhenAllElseEqual() {
        WorkoutSession earlier = session(LocalDate.of(2026, 3, 1));
        WorkoutSession later = session(LocalDate.of(2026, 3, 5));
        ReflectionTestUtils.setField(later, "id", 2L);

        ExerciseSet e1 = exerciseSet(earlier, "Bench Press", 1, 6, "135");
        ExerciseSet e2 = exerciseSet(later, "Bench Press", 1, 6, "135");

        when(exerciseSetRepository.findByUserIdIn(List.of(1L))).thenReturn(List.of(e1, e2));

        List<StrengthProgressDTO> result = progressService.getStrengthProgress(1L);
        List<StrengthProgressDTO.SessionData> data = result.get(0).getData();

        assertEquals(LocalDate.of(2026, 3, 1), data.get(0).getSessionDate());
        assertEquals(LocalDate.of(2026, 3, 5), data.get(1).getSessionDate());
    }

    @Test
    void getStrengthProgress_loadsAllSetsInOneQuery() {
        WorkoutSession session = session(LocalDate.of(2026, 4, 1));

        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(
                        List.of(
                                exerciseSet(session, "Curls", 1, 10, "30"),
                                exerciseSet(session, "Squats", 1, 5, "225"),
                                cardioSet(session, "Running", 1, "4828.0", 1800)));

        List<StrengthProgressDTO> result = progressService.getStrengthProgress(1L);

        // Key lifts (Squats) still come first.
        assertEquals(
                List.of("Squats", "Curls", "Running"),
                result.stream().map(StrengthProgressDTO::getExerciseName).toList());
        verify(exerciseSetRepository, times(1)).findByUserIdIn(List.of(1L));
        verify(exerciseSetRepository, never())
                .findByUserIdAndExerciseNameOrderByDate(anyLong(), anyString());
    }

    @Test
    void getStrengthProgress_sortsOtherLiftsAlphabeticallyIgnoringCase() {
        WorkoutSession session = session(LocalDate.of(2026, 4, 1));

        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(
                        List.of(
                                exerciseSet(session, "Zottman Curl", 1, 10, "20"),
                                exerciseSet(session, "bicep curl", 1, 10, "30")));

        assertEquals(
                List.of("bicep curl", "Zottman Curl"),
                progressService.getStrengthProgress(1L).stream()
                        .map(StrengthProgressDTO::getExerciseName)
                        .toList());
    }

    @Test
    void getStrengthProgress_keepsRepSchemeInSetOrder() {
        WorkoutSession session = session(LocalDate.of(2026, 4, 1));

        // The single query doesn't order by set number, so sets can arrive shuffled.
        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(
                        List.of(
                                exerciseSet(session, "Squats", 3, 4, "225"),
                                exerciseSet(session, "Squats", 1, 6, "225"),
                                exerciseSet(session, "Squats", 2, 5, "225")));

        assertEquals(
                "6/5/4",
                progressService.getStrengthProgress(1L).get(0).getData().get(0).getRepScheme());
    }

    // ── getPRs ───────────────────────────────────────────────────────────────

    @Test
    void getPRs_returnsEmptyWhenNoExercises() {
        when(exerciseSetRepository.findByUserIdIn(List.of(1L))).thenReturn(List.of());

        assertTrue(progressService.getPRs(1L).isEmpty());
    }

    @Test
    void getPRs_returnsSortedByExerciseName() {
        WorkoutSession bench = session(LocalDate.of(2026, 3, 1));
        WorkoutSession squat = session(LocalDate.of(2026, 3, 5));
        ReflectionTestUtils.setField(squat, "id", 2L);

        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(
                        List.of(
                                exerciseSet(squat, "Squat", 1, 5, "225"),
                                exerciseSet(bench, "Bench Press", 1, 5, "135")));

        List<PREntryDTO> result = progressService.getPRs(1L);

        assertEquals(2, result.size());
        assertEquals("Bench Press", result.get(0).getExerciseName());
        assertEquals("Squat", result.get(1).getExerciseName());
        assertEquals(new BigDecimal("225"), result.get(1).getMaxWeightLbs());
        assertEquals(LocalDate.of(2026, 3, 5), result.get(1).getAchievedDate());
    }

    @Test
    void getPRs_picksHighestWeight() {
        WorkoutSession early = session(LocalDate.of(2026, 3, 1));
        WorkoutSession later = session(LocalDate.of(2026, 3, 8));
        ReflectionTestUtils.setField(later, "id", 2L);

        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(
                        List.of(
                                exerciseSet(
                                        early, "Bench Press", 1, 8, "135"), // lighter, more reps
                                exerciseSet(
                                        later,
                                        "Bench Press",
                                        1,
                                        3,
                                        "155") // heavier — wins on weight
                                ));

        PREntryDTO pr = progressService.getPRs(1L).get(0);
        assertEquals(new BigDecimal("155"), pr.getMaxWeightLbs());
        assertEquals(1, pr.getSetCount());
        assertEquals(3, pr.getMaxRepsInSet());
        assertEquals(LocalDate.of(2026, 3, 8), pr.getAchievedDate());
    }

    @Test
    void getPRs_breaksWeightTieBySetCount() {
        WorkoutSession threeSets = session(LocalDate.of(2026, 3, 1));
        WorkoutSession fiveSets = session(LocalDate.of(2026, 3, 8));
        ReflectionTestUtils.setField(fiveSets, "id", 2L);

        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(
                        List.of(
                                // Date 1: 3×6 @ 135
                                exerciseSet(threeSets, "Bench Press", 1, 6, "135"),
                                exerciseSet(threeSets, "Bench Press", 2, 6, "135"),
                                exerciseSet(threeSets, "Bench Press", 3, 6, "135"),
                                // Date 2: 5×5 @ 135 — same weight, more sets
                                exerciseSet(fiveSets, "Bench Press", 1, 5, "135"),
                                exerciseSet(fiveSets, "Bench Press", 2, 5, "135"),
                                exerciseSet(fiveSets, "Bench Press", 3, 5, "135"),
                                exerciseSet(fiveSets, "Bench Press", 4, 5, "135"),
                                exerciseSet(fiveSets, "Bench Press", 5, 5, "135")));

        PREntryDTO pr = progressService.getPRs(1L).get(0);
        assertEquals(new BigDecimal("135"), pr.getMaxWeightLbs());
        assertEquals(5, pr.getSetCount());
        assertEquals(5, pr.getMaxRepsInSet());
        assertEquals(LocalDate.of(2026, 3, 8), pr.getAchievedDate());
    }

    @Test
    void getPRs_breaksWeightAndSetTieByMaxSingleSetReps() {
        WorkoutSession evenSpread = session(LocalDate.of(2026, 3, 1));
        WorkoutSession bigSet = session(LocalDate.of(2026, 3, 8));
        ReflectionTestUtils.setField(bigSet, "id", 2L);

        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(
                        List.of(
                                // Date 1: 3 sets of 5/5/5 — max rep in any set is 5
                                exerciseSet(evenSpread, "Bench Press", 1, 5, "135"),
                                exerciseSet(evenSpread, "Bench Press", 2, 5, "135"),
                                exerciseSet(evenSpread, "Bench Press", 3, 5, "135"),
                                // Date 2: 3 sets of 10/3/2 — max rep in any set is 10 (wins)
                                exerciseSet(bigSet, "Bench Press", 1, 10, "135"),
                                exerciseSet(bigSet, "Bench Press", 2, 3, "135"),
                                exerciseSet(bigSet, "Bench Press", 3, 2, "135")));

        PREntryDTO pr = progressService.getPRs(1L).get(0);
        assertEquals(new BigDecimal("135"), pr.getMaxWeightLbs());
        assertEquals(3, pr.getSetCount());
        assertEquals(10, pr.getMaxRepsInSet());
        assertEquals(LocalDate.of(2026, 3, 8), pr.getAchievedDate());
    }

    @Test
    void getPRs_keepsEarliestDateWhenTupleFullyTied() {
        WorkoutSession first = session(LocalDate.of(2026, 3, 1));
        WorkoutSession second = session(LocalDate.of(2026, 3, 15));
        ReflectionTestUtils.setField(second, "id", 2L);

        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(
                        List.of(
                                // Same (weight, setCount, maxReps) tuple on both dates
                                exerciseSet(first, "Bench Press", 1, 5, "135"),
                                exerciseSet(first, "Bench Press", 2, 5, "135"),
                                exerciseSet(second, "Bench Press", 1, 5, "135"),
                                exerciseSet(second, "Bench Press", 2, 5, "135")));

        assertEquals(LocalDate.of(2026, 3, 1), progressService.getPRs(1L).get(0).getAchievedDate());
    }

    @Test
    void getPRs_keepsLiftPRsApartAndAddsLongestHoldsAndRunBests() {
        WorkoutSession day1 = session(LocalDate.of(2026, 4, 1));
        WorkoutSession day2 = session(LocalDate.of(2026, 4, 8));
        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(
                        List.of(
                                exerciseSet(day1, "Bench Press", 1, 5, "135"),
                                timedSet(day1, "Plank", 1, 60),
                                timedSet(day2, "Plank", 1, 75),
                                // 5 km at 5:00/km: an 8:03 mile, a 25:00 5K, no 10K
                                cardioSet(day1, "Run", 1, "5000.0", 1500),
                                // just over a mile in 7:00
                                cardioSet(day2, "Run", 1, "1610.0", 420),
                                // walks aren't on the run boards and get no PR
                                cardioSet(day2, "Walk", 1, "3000.0", 1800)));

        List<PREntryDTO> result = progressService.getPRs(1L);

        assertEquals(
                List.of("Bench Press", "Plank", "Run"),
                result.stream().map(PREntryDTO::getExerciseName).toList());
        assertEquals("lift", result.get(0).getKind());
        PREntryDTO plank = result.get(1);
        assertEquals("time", plank.getKind());
        assertEquals(75, plank.getDurationSeconds());
        assertEquals(LocalDate.of(2026, 4, 8), plank.getAchievedDate());
        PREntryDTO run = result.get(2);
        assertEquals("distance", run.getKind());
        assertEquals(420, run.getMileSeconds());
        assertEquals(1500, run.getFiveKSeconds());
        assertNull(run.getTenKSeconds());
    }

    @Test
    void getPRs_loadsAllSetsInOneQuery() {
        WorkoutSession session = session(LocalDate.of(2026, 4, 1));

        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(
                        List.of(
                                exerciseSet(session, "Squat", 1, 5, "225"),
                                exerciseSet(session, "Bench Press", 1, 5, "135"),
                                cardioSet(session, "Walk", 1, "4828.0", 1800)));

        List<PREntryDTO> result = progressService.getPRs(1L);

        assertEquals(
                List.of("Bench Press", "Squat"),
                result.stream().map(PREntryDTO::getExerciseName).toList());
        verify(exerciseSetRepository, times(1)).findByUserIdIn(List.of(1L));
        verify(exerciseSetRepository, never())
                .findByUserIdAndExerciseNameOrderByDate(anyLong(), anyString());
    }

    // ── helpers ───────────────────────────────────────────────────────────────

    private ExerciseSet cardioSet(
            WorkoutSession session, String name, int setNum, String distance, int duration) {
        ExerciseSet es = new ExerciseSet();
        es.setSession(session);
        es.setExerciseName(name);
        es.setSetNumber(setNum);
        es.setReps(0);
        es.setWeightLbs(BigDecimal.ZERO);
        es.setCompleted(true);
        es.setDistanceMeters(new BigDecimal(distance));
        es.setDurationSeconds(duration);
        return es;
    }

    private WorkoutSession session(LocalDate date) {
        WorkoutSession s = new WorkoutSession();
        s.setUser(user);
        s.setSessionDate(date);
        ReflectionTestUtils.setField(s, "id", 1L);
        return s;
    }

    private ExerciseSet exerciseSet(
            WorkoutSession session, String name, int setNum, int reps, String weight) {
        ExerciseSet es = new ExerciseSet();
        es.setSession(session);
        es.setExerciseName(name);
        es.setSetNumber(setNum);
        es.setReps(reps);
        es.setWeightLbs(new BigDecimal(weight));
        es.setCompleted(true);
        return es;
    }

    private ExerciseSet timedSet(WorkoutSession session, String name, int setNum, int duration) {
        ExerciseSet es = new ExerciseSet();
        es.setSession(session);
        es.setExerciseName(name);
        es.setSetNumber(setNum);
        es.setReps(0);
        es.setWeightLbs(BigDecimal.ZERO);
        es.setCompleted(true);
        es.setDurationSeconds(duration);
        return es;
    }

    // ── bodyweight exercises: ranked by reps ─────────────────────────────────

    private ExerciseSet bodyweightSet(
            WorkoutSession session, String name, int setNum, int reps, String weight) {
        ExerciseSet es = exerciseSet(session, name, setNum, reps, weight);
        es.setBodyweight(true);
        return es;
    }

    @Test
    void getStrengthProgress_bodyweightExercise_isOneEntryPerDayWithBestReps() {
        // Body weight changed between sets' days; each day is still one entry, best reps first.
        WorkoutSession day1 = session(LocalDate.of(2026, 3, 1));
        WorkoutSession day2 = session(LocalDate.of(2026, 3, 8));
        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(
                        List.of(
                                bodyweightSet(day1, "Pull-ups", 1, 8, "174"),
                                bodyweightSet(day1, "Pull-ups", 2, 7, "174"),
                                bodyweightSet(day2, "Pull-ups", 1, 13, "172"),
                                bodyweightSet(day2, "Pull-ups", 2, 10, "172")));

        StrengthProgressDTO pullUps = progressService.getStrengthProgress(1L).get(0);

        assertTrue(pullUps.isBodyweight());
        assertEquals(2, pullUps.getData().size());
        StrengthProgressDTO.SessionData best = pullUps.getData().get(0);
        assertEquals(LocalDate.of(2026, 3, 8), best.getSessionDate());
        assertEquals(13, best.getMaxReps());
        assertEquals("13/10", best.getRepScheme());
    }

    @Test
    void getStrengthProgress_weightedLift_isNotBodyweightAndReportsMaxReps() {
        WorkoutSession session = session(LocalDate.of(2026, 3, 1));
        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(
                        List.of(
                                exerciseSet(session, "Bench Press", 1, 6, "135"),
                                exerciseSet(session, "Bench Press", 2, 8, "135")));

        StrengthProgressDTO bench = progressService.getStrengthProgress(1L).get(0);

        assertFalse(bench.isBodyweight());
        assertEquals(8, bench.getData().get(0).getMaxReps());
    }

    @Test
    void getPRs_bodyweightExercise_isTheMostRepsInOneSet_notTheHeaviestBodyWeight() {
        // Heavier on Mar 1 but more reps on Mar 8: the PR is Mar 8.
        WorkoutSession heavier = session(LocalDate.of(2026, 3, 1));
        WorkoutSession moreReps = session(LocalDate.of(2026, 3, 8));
        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(
                        List.of(
                                bodyweightSet(heavier, "Pull-ups", 1, 9, "180"),
                                bodyweightSet(moreReps, "Pull-ups", 1, 13, "172")));

        PREntryDTO pr = progressService.getPRs(1L).get(0);

        assertTrue(pr.isBodyweight());
        assertEquals(13, pr.getMaxRepsInSet());
        assertEquals(LocalDate.of(2026, 3, 8), pr.getAchievedDate());
    }

    @Test
    void getPRs_weightedLift_isNotBodyweight() {
        WorkoutSession session = session(LocalDate.of(2026, 3, 1));
        when(exerciseSetRepository.findByUserIdIn(List.of(1L)))
                .thenReturn(List.of(exerciseSet(session, "Bench Press", 1, 5, "185")));

        assertFalse(progressService.getPRs(1L).get(0).isBodyweight());
    }
}
