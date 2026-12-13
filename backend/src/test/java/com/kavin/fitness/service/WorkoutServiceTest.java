package com.kavin.fitness.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.kavin.fitness.dto.ExerciseRequest;
import com.kavin.fitness.dto.WorkoutSessionDTO;
import com.kavin.fitness.dto.WorkoutSessionRequest;
import com.kavin.fitness.model.ExerciseSet;
import com.kavin.fitness.model.User;
import com.kavin.fitness.model.WorkoutSession;
import com.kavin.fitness.repository.ExerciseSetRepository;
import com.kavin.fitness.repository.WorkoutSessionRepository;
import jakarta.persistence.EntityNotFoundException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class WorkoutServiceTest {

    @Mock WorkoutSessionRepository workoutSessionRepository;
    @Mock ExerciseSetRepository exerciseSetRepository;
    @Mock DeletionJournalService deletionJournal;
    @InjectMocks WorkoutService workoutService;

    private User user;

    @BeforeEach
    void setUp() {
        user = new User();
        user.setUsername("testuser");
        // Simulate DB-assigned id via reflection
        org.springframework.test.util.ReflectionTestUtils.setField(user, "id", 1L);
    }

    // ── getWorkoutSessions ────────────────────────────────────────────────────

    @Test
    void getWorkoutSessions_returnsMappedDTOs() {
        WorkoutSession s = sessionWithId(10L, LocalDate.of(2026, 1, 1));
        when(workoutSessionRepository.findByUserIdWithSetsOrderByDateAsc(1L))
                .thenReturn(List.of(s));

        List<WorkoutSessionDTO> result = workoutService.getWorkoutSessions(1L, null);

        assertEquals(1, result.size());
        assertEquals(10L, result.get(0).getId());
        assertEquals(LocalDate.of(2026, 1, 1), result.get(0).getSessionDate());
    }

    @Test
    void getWorkoutSessions_emptyListWhenNoSessions() {
        when(workoutSessionRepository.findByUserIdWithSetsOrderByDateAsc(1L)).thenReturn(List.of());

        assertTrue(workoutService.getWorkoutSessions(1L, null).isEmpty());
    }

    // ── save ─────────────────────────────────────────────────────────────────

    @Test
    void save_createsSessionWithNoExercises() {
        WorkoutSessionRequest req = new WorkoutSessionRequest();
        req.setSessionDate(LocalDate.of(2026, 3, 10));

        // Return the argument itself with an id injected, so the service works on the real object
        when(workoutSessionRepository.save(any()))
                .thenAnswer(
                        inv -> {
                            WorkoutSession s = inv.getArgument(0);
                            org.springframework.test.util.ReflectionTestUtils.setField(s, "id", 5L);
                            return s;
                        });

        WorkoutSessionDTO dto = workoutService.save(user, req);

        assertEquals(5L, dto.getId());
        assertEquals(LocalDate.of(2026, 3, 10), dto.getSessionDate());
        assertTrue(dto.getExerciseSets().isEmpty());
    }

    @Test
    void save_createsSessionWithExercises() {
        ExerciseRequest.SetRequest sr = new ExerciseRequest.SetRequest();
        sr.setSetNumber(1);
        sr.setReps(10);
        sr.setWeightLbs(BigDecimal.valueOf(100));

        ExerciseRequest ex = new ExerciseRequest();
        ex.setExerciseName("Squat");
        ex.setSets(List.of(sr));

        WorkoutSessionRequest req = new WorkoutSessionRequest();
        req.setSessionDate(LocalDate.of(2026, 3, 10));
        req.setExercises(List.of(ex));

        when(workoutSessionRepository.save(any()))
                .thenAnswer(
                        inv -> {
                            WorkoutSession s = inv.getArgument(0);
                            org.springframework.test.util.ReflectionTestUtils.setField(s, "id", 6L);
                            return s;
                        });

        WorkoutSessionDTO dto = workoutService.save(user, req);

        assertEquals(1, dto.getExerciseSets().size());
        assertEquals("Squat", dto.getExerciseSets().get(0).getExerciseName());
    }

    // ── upsertExercise ────────────────────────────────────────────────────────

    @Test
    void upsertExercise_replacesExistingExerciseSets() {
        WorkoutSession session = sessionWithId(7L, LocalDate.of(2026, 3, 1));
        ExerciseSet oldSet = new ExerciseSet();
        oldSet.setExerciseName("Bench Press");
        oldSet.setSetNumber(1);
        session.getExerciseSets().add(oldSet);

        when(workoutSessionRepository.findById(7L)).thenReturn(Optional.of(session));
        when(workoutSessionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        ExerciseRequest.SetRequest sr = new ExerciseRequest.SetRequest();
        sr.setSetNumber(1);
        sr.setReps(8);
        sr.setWeightLbs(BigDecimal.valueOf(135));

        ExerciseRequest req = new ExerciseRequest();
        req.setExerciseName("Bench Press");
        req.setSets(List.of(sr));

        WorkoutSessionDTO dto = workoutService.upsertExercise(7L, 1L, req);

        // old set removed, new set added
        assertEquals(1, dto.getExerciseSets().size());
        assertEquals(8, dto.getExerciseSets().get(0).getReps());
    }

    @Test
    void upsertExercise_withTheNumbersInTheName_replacesThatActivitysSets() {
        WorkoutSession session = sessionWithId(8L, LocalDate.of(2026, 3, 1));
        ExerciseSet oldRun = new ExerciseSet();
        oldRun.setExerciseName("Run");
        oldRun.setSetNumber(1);
        oldRun.setDistanceMeters(new BigDecimal("1609.3"));
        session.getExerciseSets().add(oldRun);

        when(workoutSessionRepository.findById(8L)).thenReturn(Optional.of(session));
        when(workoutSessionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        ExerciseRequest.SetRequest sr = new ExerciseRequest.SetRequest();
        sr.setSetNumber(1);
        ExerciseRequest req = new ExerciseRequest();
        req.setExerciseName("Run 3 miles 27:44");
        req.setSets(List.of(sr));

        WorkoutSessionDTO dto = workoutService.upsertExercise(8L, 1L, req);

        assertEquals(1, dto.getExerciseSets().size());
        assertEquals("Run", dto.getExerciseSets().get(0).getExerciseName());
        assertEquals(new BigDecimal("4828.0"), dto.getExerciseSets().get(0).getDistanceMeters());
    }

    // ── updateSession ────────────────────────────────────────────────────────

    @Test
    void updateSession_replacesDateNameAndExercises() {
        WorkoutSession session = sessionWithId(12L, LocalDate.of(2026, 3, 1));
        session.setSessionName("Old Push");
        ExerciseSet oldSet = new ExerciseSet();
        oldSet.setExerciseName("Bench Press");
        oldSet.setSetNumber(1);
        session.getExerciseSets().add(oldSet);

        when(workoutSessionRepository.findById(12L)).thenReturn(Optional.of(session));
        when(workoutSessionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        ExerciseRequest.SetRequest sr = new ExerciseRequest.SetRequest();
        sr.setSetNumber(1);
        sr.setReps(5);
        sr.setWeightLbs(BigDecimal.valueOf(225));

        ExerciseRequest ex = new ExerciseRequest();
        ex.setExerciseName("Squat");
        ex.setSets(List.of(sr));

        WorkoutSessionRequest req = new WorkoutSessionRequest();
        req.setSessionDate(LocalDate.of(2026, 3, 2));
        req.setSessionName("Leg Day");
        req.setExercises(List.of(ex));

        WorkoutSessionDTO dto = workoutService.updateSession(12L, 1L, req);

        assertEquals(LocalDate.of(2026, 3, 2), dto.getSessionDate());
        assertEquals("Leg Day", dto.getSessionName());
        assertEquals(1, dto.getExerciseSets().size());
        assertEquals("Squat", dto.getExerciseSets().get(0).getExerciseName());
        verify(workoutSessionRepository).flush();
    }

    // ── deleteExercise ────────────────────────────────────────────────────────

    @Test
    void deleteExercise_removesAllSetsForExercise() {
        WorkoutSession session = sessionWithId(8L, LocalDate.of(2026, 3, 1));
        ExerciseSet es1 = new ExerciseSet();
        es1.setExerciseName("Deadlift");
        ExerciseSet es2 = new ExerciseSet();
        es2.setExerciseName("Squat");
        session.getExerciseSets().addAll(List.of(es1, es2));

        when(workoutSessionRepository.findById(8L)).thenReturn(Optional.of(session));
        when(workoutSessionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        workoutService.deleteExercise(8L, 1L, "Deadlift");

        // Only "Squat" remains
        assertEquals(1, session.getExerciseSets().size());
        assertEquals("Squat", session.getExerciseSets().get(0).getExerciseName());
    }

    // ── resolveSession (error cases) ──────────────────────────────────────────

    @Test
    void upsertExercise_throwsWhenSessionNotFound() {
        when(workoutSessionRepository.findById(99L)).thenReturn(Optional.empty());

        ExerciseRequest req = new ExerciseRequest();
        req.setExerciseName("X");
        req.setSets(List.of());

        assertThrows(
                EntityNotFoundException.class, () -> workoutService.upsertExercise(99L, 1L, req));
    }

    @Test
    void upsertExercise_throwsWhenSessionBelongsToAnotherUser() {
        WorkoutSession session = sessionWithId(7L, LocalDate.of(2026, 3, 1));
        when(workoutSessionRepository.findById(7L)).thenReturn(Optional.of(session));

        ExerciseRequest req = new ExerciseRequest();
        req.setExerciseName("X");
        req.setSets(List.of());

        // user id 999 does not own this session (owner id is 1)
        assertThrows(
                EntityNotFoundException.class, () -> workoutService.upsertExercise(7L, 999L, req));
    }

    // ── exercise name normalization ─────────────────────────────────────────

    @Test
    void save_normalizesExerciseNameToExistingPlural() {
        // User already has "Barbell Squats" in their history
        when(exerciseSetRepository.findDistinctExerciseNamesByUserId(1L))
                .thenReturn(List.of("Barbell Squats", "Bench Press"));
        when(workoutSessionRepository.save(any()))
                .thenAnswer(
                        inv -> {
                            WorkoutSession s = inv.getArgument(0);
                            org.springframework.test.util.ReflectionTestUtils.setField(s, "id", 9L);
                            return s;
                        });

        ExerciseRequest.SetRequest sr = new ExerciseRequest.SetRequest();
        sr.setSetNumber(1);
        sr.setReps(5);
        sr.setWeightLbs(BigDecimal.valueOf(135));

        ExerciseRequest ex = new ExerciseRequest();
        ex.setExerciseName("Barbell Squat"); // singular — should become "Barbell Squats"
        ex.setSets(List.of(sr));

        WorkoutSessionRequest req = new WorkoutSessionRequest();
        req.setSessionDate(LocalDate.of(2026, 4, 20));
        req.setExercises(List.of(ex));

        WorkoutSessionDTO dto = workoutService.save(user, req);

        assertEquals("Barbell Squats", dto.getExerciseSets().get(0).getExerciseName());
    }

    @Test
    void save_normalizesExerciseNameToExistingSingular() {
        // User already has "Barbell Squat" in their history
        when(exerciseSetRepository.findDistinctExerciseNamesByUserId(1L))
                .thenReturn(List.of("Barbell Squat", "Bench Press"));
        when(workoutSessionRepository.save(any()))
                .thenAnswer(
                        inv -> {
                            WorkoutSession s = inv.getArgument(0);
                            org.springframework.test.util.ReflectionTestUtils.setField(
                                    s, "id", 10L);
                            return s;
                        });

        ExerciseRequest.SetRequest sr = new ExerciseRequest.SetRequest();
        sr.setSetNumber(1);
        sr.setReps(5);
        sr.setWeightLbs(BigDecimal.valueOf(135));

        ExerciseRequest ex = new ExerciseRequest();
        ex.setExerciseName("Barbell Squats"); // plural — should become "Barbell Squat"
        ex.setSets(List.of(sr));

        WorkoutSessionRequest req = new WorkoutSessionRequest();
        req.setSessionDate(LocalDate.of(2026, 4, 20));
        req.setExercises(List.of(ex));

        WorkoutSessionDTO dto = workoutService.save(user, req);

        assertEquals("Barbell Squat", dto.getExerciseSets().get(0).getExerciseName());
    }

    @Test
    void save_keepsExerciseNameWhenNoSingularPluralMatch() {
        when(exerciseSetRepository.findDistinctExerciseNamesByUserId(1L))
                .thenReturn(List.of("Bench Press"));
        when(workoutSessionRepository.save(any()))
                .thenAnswer(
                        inv -> {
                            WorkoutSession s = inv.getArgument(0);
                            org.springframework.test.util.ReflectionTestUtils.setField(
                                    s, "id", 11L);
                            return s;
                        });

        ExerciseRequest.SetRequest sr = new ExerciseRequest.SetRequest();
        sr.setSetNumber(1);
        sr.setReps(5);
        sr.setWeightLbs(BigDecimal.valueOf(200));

        ExerciseRequest ex = new ExerciseRequest();
        ex.setExerciseName("Deadlift"); // brand new exercise
        ex.setSets(List.of(sr));

        WorkoutSessionRequest req = new WorkoutSessionRequest();
        req.setSessionDate(LocalDate.of(2026, 4, 20));
        req.setExercises(List.of(ex));

        WorkoutSessionDTO dto = workoutService.save(user, req);

        assertEquals("Deadlift", dto.getExerciseSets().get(0).getExerciseName());
    }

    // ── helpers ───────────────────────────────────────────────────────────────

    // ── runs, walks and timed holds ──────────────────────────────────────────

    @Test
    void getWorkoutSessions_returnsRunsAndHoldsWithTheirDistanceAndTime() {
        WorkoutSession mixed = sessionWithId(20L, LocalDate.of(2026, 4, 1));
        mixed.getExerciseSets().add(set(mixed, "Bench Press", 5, "185", null, null));
        mixed.getExerciseSets().add(set(mixed, "Run", 0, "0", "4828.0", 1664));
        WorkoutSession plankOnly = sessionWithId(22L, LocalDate.of(2026, 4, 3));
        plankOnly.getExerciseSets().add(set(plankOnly, "Plank", 0, "0", null, 60));
        when(workoutSessionRepository.findByUserIdWithSetsOrderByDateAsc(1L))
                .thenReturn(List.of(mixed, plankOnly));

        List<WorkoutSessionDTO> result = workoutService.getWorkoutSessions(1L, null);

        assertEquals(List.of(20L, 22L), result.stream().map(WorkoutSessionDTO::getId).toList());
        WorkoutSessionDTO.SetDTO run = result.get(0).getExerciseSets().get(1);
        assertEquals("Run", run.getExerciseName());
        assertEquals(new BigDecimal("4828.0"), run.getDistanceMeters());
        assertEquals(1664, run.getDurationSeconds());
        assertEquals(60, result.get(1).getExerciseSets().get(0).getDurationSeconds());
    }

    @Test
    void getWorkoutsByExercise_listsEachSessionOnceWithoutReloadingIt() {
        WorkoutSession push = sessionWithId(60L, LocalDate.of(2026, 4, 6));
        ExerciseSet first = set(push, "Bench Press", 8, "135", null, null);
        ExerciseSet second = set(push, "Bench Press", 6, "155", null, null);
        push.getExerciseSets().addAll(List.of(first, second));
        when(exerciseSetRepository.findByUserIdAndExerciseNameOrderByDate(1L, "Bench Press"))
                .thenReturn(List.of(first, second));

        List<WorkoutSessionDTO> result = workoutService.getWorkoutsByExercise(1L, "Bench Press");

        assertEquals(List.of(60L), result.stream().map(WorkoutSessionDTO::getId).toList());
        verify(workoutSessionRepository, never()).findById(any());
    }

    @Test
    void save_takesTheNumbersOutOfATypedRunName() {
        ExerciseRequest.SetRequest sr = new ExerciseRequest.SetRequest();
        sr.setSetNumber(1);
        sr.setReps(0);
        sr.setWeightLbs(BigDecimal.ZERO);
        WorkoutSessionDTO dto = saveOne("Run 3 miles 27:44", sr);

        WorkoutSessionDTO.SetDTO run = dto.getExerciseSets().get(0);
        assertEquals("Run", run.getExerciseName());
        assertEquals(new BigDecimal("4828.0"), run.getDistanceMeters());
        assertEquals(1664, run.getDurationSeconds());
    }

    @Test
    void save_keepsAWeightedPlanksTimeAndAddedWeight() {
        ExerciseRequest.SetRequest sr = new ExerciseRequest.SetRequest();
        sr.setSetNumber(1);
        sr.setReps(0);
        sr.setWeightLbs(BigDecimal.ZERO);
        sr.setDurationSeconds(50);
        sr.setAddedWeightLbs(new BigDecimal("25"));
        WorkoutSessionDTO dto = saveOne("Plank", sr);

        WorkoutSessionDTO.SetDTO plank = dto.getExerciseSets().get(0);
        assertEquals(50, plank.getDurationSeconds());
        assertEquals(new BigDecimal("25"), plank.getAddedWeightLbs());
        assertNull(plank.getDistanceMeters());
        assertFalse(plank.isBodyweight());
    }

    private WorkoutSessionDTO saveOne(String name, ExerciseRequest.SetRequest sr) {
        ExerciseRequest ex = new ExerciseRequest();
        ex.setExerciseName(name);
        ex.setSets(List.of(sr));
        WorkoutSessionRequest req = new WorkoutSessionRequest();
        req.setSessionDate(LocalDate.of(2026, 4, 7));
        req.setExercises(List.of(ex));
        when(workoutSessionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        return workoutService.save(user, req);
    }

    private static ExerciseSet set(
            WorkoutSession s,
            String name,
            int reps,
            String weight,
            String meters,
            Integer seconds) {
        ExerciseSet e = new ExerciseSet();
        e.setSession(s);
        e.setExerciseName(name);
        e.setSetNumber(1);
        e.setReps(reps);
        e.setWeightLbs(new BigDecimal(weight));
        e.setDistanceMeters(meters == null ? null : new BigDecimal(meters));
        e.setDurationSeconds(seconds);
        return e;
    }

    private WorkoutSession sessionWithId(Long id, LocalDate date) {
        WorkoutSession s = new WorkoutSession();
        s.setUser(user);
        s.setSessionDate(date);
        org.springframework.test.util.ReflectionTestUtils.setField(s, "id", id);
        s.setExerciseSets(new ArrayList<>());
        return s;
    }
}
