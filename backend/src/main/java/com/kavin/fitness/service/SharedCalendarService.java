package com.kavin.fitness.service;

import com.kavin.fitness.dto.SharedCalendarDTO;
import com.kavin.fitness.model.ExerciseSet;
import com.kavin.fitness.model.User;
import com.kavin.fitness.model.WorkoutSession;
import com.kavin.fitness.repository.UserRepository;
import com.kavin.fitness.repository.WorkoutSessionRepository;
import java.util.*;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class SharedCalendarService {

    private final UserRepository userRepository;
    private final WorkoutSessionRepository workoutSessionRepository;
    private final FriendService friendService;

    /** Workouts from the viewer and their friends who keep calendar sharing on. */
    public SharedCalendarDTO getCalendar(String viewer) {
        Set<Long> circle = friendService.circleIds(viewer);
        List<User> sharers =
                userRepository.findByShareCalendarTrue().stream()
                        .filter(u -> circle.contains(u.getId()))
                        .toList();
        if (sharers.isEmpty()) {
            return new SharedCalendarDTO(0, List.of());
        }

        Map<Long, String> userIdToName =
                sharers.stream().collect(Collectors.toMap(User::getId, User::getUsername));

        List<WorkoutSession> sessions =
                workoutSessionRepository.findByUserIdInWithSetsOrderByDateDesc(
                        new ArrayList<>(userIdToName.keySet()));

        List<SharedCalendarDTO.Entry> entries =
                sessions.stream()
                        .filter(s -> !s.getExerciseSets().isEmpty())
                        .map(
                                s ->
                                        new SharedCalendarDTO.Entry(
                                                userIdToName.getOrDefault(
                                                        s.getUser().getId(), "unknown"),
                                                s.getSessionDate(),
                                                s.getSessionName(),
                                                toSets(s.getExerciseSets())))
                        // a session that only held older cardio rows has nothing to show
                        .filter(e -> !e.getSets().isEmpty())
                        .collect(Collectors.toList());

        return new SharedCalendarDTO(sharers.size(), entries);
    }

    private static List<SharedCalendarDTO.Set> toSets(List<ExerciseSet> sets) {
        return sets.stream()
                .filter(s -> !s.isCardio())
                .sorted(
                        Comparator.comparing(
                                        ExerciseSet::getExerciseName,
                                        Comparator.nullsLast(Comparator.naturalOrder()))
                                .thenComparing(
                                        ExerciseSet::getSetNumber,
                                        Comparator.nullsLast(Comparator.naturalOrder())))
                .map(
                        s ->
                                new SharedCalendarDTO.Set(
                                        s.getExerciseName(),
                                        s.getSetNumber(),
                                        s.getReps(),
                                        s.getWeightLbs(),
                                        s.isBodyweight(),
                                        s.getAddedWeightLbs()))
                .collect(Collectors.toList());
    }
}
