package com.kavin.fitness.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.kavin.fitness.dto.WorkoutTemplate;
import com.kavin.fitness.model.ExerciseSet;
import com.kavin.fitness.model.WorkoutSession;
import com.kavin.fitness.repository.WorkoutSessionRepository;
import java.util.Comparator;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Each user's own workout templates, saved as one list. */
@Service
@RequiredArgsConstructor
public class WorkoutTemplateService {

    private static final List<WorkoutTemplate> DEFAULTS =
            List.of(
                    new WorkoutTemplate(
                            "Push",
                            List.of(
                                    "Bench Press",
                                    "Incline Dumbbell Press",
                                    "Shoulder Press",
                                    "Lateral Raises",
                                    "Tricep Pushdowns")),
                    new WorkoutTemplate(
                            "Pull",
                            List.of(
                                    "Lat Pulldowns",
                                    "Barbell Rows",
                                    "Face Pulls",
                                    "Bicep Curls",
                                    "Hammer Curls")),
                    new WorkoutTemplate(
                            "Legs",
                            List.of(
                                    "Squats",
                                    "Romanian Deadlifts",
                                    "Leg Press",
                                    "Leg Curls",
                                    "Calf Raises")));

    private final JdbcTemplate jdbcTemplate;
    private final WorkoutSessionRepository workoutSessionRepository;
    private final ObjectMapper objectMapper;

    /** The first time, saves Push, Pull and Legs to start from. */
    @Transactional
    public List<WorkoutTemplate> get(Long userId) {
        List<WorkoutTemplate> saved = find(userId);
        if (saved != null) return saved;
        // Loaded twice at once: the first one in stays.
        jdbcTemplate.update(
                "INSERT INTO workout_templates (user_id, templates) VALUES (?, ?)"
                        + " ON CONFLICT DO NOTHING",
                userId,
                toJson(startingTemplates(userId)));
        return find(userId);
    }

    @Transactional
    public List<WorkoutTemplate> save(Long userId, List<WorkoutTemplate> templates) {
        List<WorkoutTemplate> trimmed =
                templates.stream()
                        .map(
                                t ->
                                        new WorkoutTemplate(
                                                t.name().trim(),
                                                t.exercises().stream().map(String::trim).toList()))
                        .toList();
        jdbcTemplate.update(
                "INSERT INTO workout_templates (user_id, templates) VALUES (?, ?)"
                        + " ON CONFLICT (user_id) DO UPDATE SET templates = EXCLUDED.templates",
                userId,
                toJson(trimmed));
        return trimmed;
    }

    private List<WorkoutTemplate> find(Long userId) {
        return jdbcTemplate
                .queryForList(
                        "SELECT templates FROM workout_templates WHERE user_id = ?",
                        String.class,
                        userId)
                .stream()
                .findFirst()
                .map(this::fromJson)
                .orElse(null);
    }

    /** The defaults, each with the exercises from the last workout of that name, if any. */
    private List<WorkoutTemplate> startingTemplates(Long userId) {
        List<WorkoutSession> sessions =
                workoutSessionRepository.findByUserIdWithSetsOrderByDateAsc(userId);
        return DEFAULTS.stream()
                .map(
                        template ->
                                sessions.stream()
                                        .filter(s -> isNamed(s, template.name()))
                                        .filter(s -> !s.getExerciseSets().isEmpty())
                                        .reduce((earlier, later) -> later)
                                        .map(
                                                s ->
                                                        new WorkoutTemplate(
                                                                template.name(), exercises(s)))
                                        .orElse(template))
                .toList();
    }

    private static boolean isNamed(WorkoutSession session, String name) {
        return session.getSessionName() != null
                && session.getSessionName().trim().equalsIgnoreCase(name);
    }

    /** Each exercise once, in the order they were logged. */
    private static List<String> exercises(WorkoutSession session) {
        return session.getExerciseSets().stream()
                .sorted(Comparator.comparing(ExerciseSet::getId))
                .map(ExerciseSet::getExerciseName)
                .distinct()
                .toList();
    }

    private String toJson(List<WorkoutTemplate> templates) {
        try {
            return objectMapper.writeValueAsString(templates);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private List<WorkoutTemplate> fromJson(String json) {
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }
}
