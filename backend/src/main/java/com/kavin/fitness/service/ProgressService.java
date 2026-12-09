package com.kavin.fitness.service;

import com.kavin.fitness.dto.MilestoneDTO;
import com.kavin.fitness.dto.PREntryDTO;
import com.kavin.fitness.dto.StrengthProgressDTO;
import com.kavin.fitness.model.ExerciseSet;
import com.kavin.fitness.repository.ExerciseSetRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class ProgressService {

    // Key lifts to highlight in the UI
    private static final List<String> KEY_LIFTS =
            List.of(
                    "Bench Press",
                    "Lat Pulldowns",
                    "Squats",
                    "Romanian Deadlifts",
                    "Incline DB Press");

    private final ExerciseSetRepository exerciseSetRepository;

    public List<StrengthProgressDTO> getStrengthProgress(Long userId) {
        // One query for every set (sessions fetched with it) rather than one per lift name plus
        // one per session. Set-number order keeps rep schemes like "8/8/6" in the order lifted.
        Map<String, List<ExerciseSet>> setsByName =
                exerciseSetRepository.findByUserIdIn(List.of(userId)).stream()
                        .sorted(Comparator.comparingInt(ExerciseSet::getSetNumber))
                        .collect(
                                Collectors.groupingBy(
                                        ExerciseSet::getExerciseName,
                                        // A–Z ignoring case, as the old database sort did
                                        () ->
                                                new TreeMap<>(
                                                        String.CASE_INSENSITIVE_ORDER.thenComparing(
                                                                Comparator.naturalOrder())),
                                        Collectors.toList()));

        // Show key lifts first, then any others
        List<String> ordered = new ArrayList<>(KEY_LIFTS);
        setsByName.keySet().stream()
                .filter(exerciseName -> !ordered.contains(exerciseName))
                .forEach(ordered::add);

        List<StrengthProgressDTO> result = new ArrayList<>();
        for (String name : ordered) {
            List<ExerciseSet> sets = setsByName.getOrDefault(name, List.of());
            if (sets.isEmpty()) continue;
            if (sets.stream().anyMatch(ExerciseSet::isCardio)) continue;

            boolean bodyweight = ExerciseSet.mostlyBodyweight(sets);
            Map<LocalDate, List<ExerciseSet>> byDate =
                    sets.stream()
                            .collect(
                                    Collectors.groupingBy(
                                            set -> set.getSession().getSessionDate(),
                                            TreeMap::new,
                                            Collectors.toList()));

            // A weighted lift is one entry per (day, weight). A bodyweight exercise is one entry
            // per day: its weight follows the lifter's body weight, so splitting by it says
            // nothing about the lift.
            List<StrengthProgressDTO.SessionData> sessionDataList = new ArrayList<>();
            for (Map.Entry<LocalDate, List<ExerciseSet>> day : byDate.entrySet()) {
                Collection<List<ExerciseSet>> groups =
                        bodyweight
                                ? List.of(day.getValue())
                                : day.getValue().stream()
                                        .collect(Collectors.groupingBy(ExerciseSet::getWeightLbs))
                                        .values();
                for (List<ExerciseSet> group : groups) {
                    sessionDataList.add(sessionData(day.getKey(), group));
                }
            }
            sessionDataList.sort(bodyweight ? bestByReps() : bestByWeight());

            result.add(new StrengthProgressDTO(name, sessionDataList, bodyweight));
        }
        return result;
    }

    private static StrengthProgressDTO.SessionData sessionData(
            LocalDate date, List<ExerciseSet> group) {
        BigDecimal maxWeight =
                group.stream().map(ExerciseSet::getWeightLbs).max(Comparator.naturalOrder()).get();
        String repScheme =
                group.stream()
                        .map(set -> String.valueOf(set.getReps()))
                        .collect(Collectors.joining("/"));
        int maxReps = group.stream().mapToInt(ExerciseSet::getReps).max().orElse(0);
        return new StrengthProgressDTO.SessionData(
                date, maxWeight, group.size(), repScheme, maxReps);
    }

    private static int repTotal(StrengthProgressDTO.SessionData sd) {
        return Arrays.stream(sd.getRepScheme().split("/")).mapToInt(Integer::parseInt).sum();
    }

    /** Heaviest first, then more sets, then more reps in total, then earliest. */
    private static Comparator<StrengthProgressDTO.SessionData> bestByWeight() {
        return Comparator.comparing(
                        StrengthProgressDTO.SessionData::getMaxWeightLbs, Comparator.reverseOrder())
                .thenComparingInt(sd -> -sd.getSetCount())
                .thenComparingInt(sd -> -repTotal(sd))
                .thenComparing(StrengthProgressDTO.SessionData::getSessionDate);
    }

    /** Most reps in one set first, then more reps in total, then earliest. */
    private static Comparator<StrengthProgressDTO.SessionData> bestByReps() {
        return Comparator.comparingInt((StrengthProgressDTO.SessionData sd) -> -sd.getMaxReps())
                .thenComparingInt(sd -> -repTotal(sd))
                .thenComparing(StrengthProgressDTO.SessionData::getSessionDate);
    }

    public List<PREntryDTO> getPRs(Long userId) {
        // One query for every set (sessions fetched with it), instead of one per lift name plus
        // one per session — that was ~200 round trips for a few months of logging.
        Map<String, List<ExerciseSet>> setsByName =
                exerciseSetRepository.findByUserIdIn(List.of(userId)).stream()
                        .collect(Collectors.groupingBy(ExerciseSet::getExerciseName));
        List<PREntryDTO> result = new ArrayList<>();

        for (var nameEntry : setsByName.entrySet()) {
            String name = nameEntry.getKey();
            List<ExerciseSet> sets = nameEntry.getValue();
            // Skip older cardio/timed rows — PRs only apply to lifts
            if (sets.stream().anyMatch(ExerciseSet::isCardio)) continue;

            boolean bodyweight = ExerciseSet.mostlyBodyweight(sets);
            // Group by (date, weight). Each group is one "candidate": (weight, setCount,
            // maxRepsInSet, date). A bodyweight exercise is one candidate per day.
            Map<LocalDate, Map<BigDecimal, List<ExerciseSet>>> byDateAndWeight =
                    sets.stream()
                            .collect(
                                    Collectors.groupingBy(
                                            s -> s.getSession().getSessionDate(),
                                            Collectors.groupingBy(
                                                    s ->
                                                            bodyweight
                                                                    ? BigDecimal.ZERO
                                                                    : s.getWeightLbs())));
            Comparator<PREntryDTO> order = bodyweight ? repsPrComparator() : prComparator();

            PREntryDTO best = null;
            for (var dateEntry : byDateAndWeight.entrySet()) {
                LocalDate date = dateEntry.getKey();
                for (List<ExerciseSet> group : dateEntry.getValue().values()) {
                    int setCount = group.size();
                    int maxReps = group.stream().mapToInt(ExerciseSet::getReps).max().orElse(0);
                    BigDecimal maxWeight =
                            group.stream()
                                    .map(ExerciseSet::getWeightLbs)
                                    .max(Comparator.naturalOrder())
                                    .get();
                    PREntryDTO candidate =
                            new PREntryDTO(name, maxWeight, setCount, maxReps, date, bodyweight);
                    if (best == null || order.compare(candidate, best) < 0) {
                        best = candidate;
                    }
                }
            }
            if (best != null) result.add(best);
        }

        result.sort(Comparator.comparing(PREntryDTO::getExerciseName));
        return result;
    }

    /**
     * Ranks PR candidates: heavier weight first, then more sets, then higher single-set reps, with
     * ties broken by earliest date. Use with `Stream.min` or as a sort comparator.
     */
    private static Comparator<PREntryDTO> prComparator() {
        return Comparator.comparing(PREntryDTO::getMaxWeightLbs, Comparator.reverseOrder())
                .thenComparingInt((PREntryDTO p) -> -p.getSetCount())
                .thenComparingInt((PREntryDTO p) -> -p.getMaxRepsInSet())
                .thenComparing(PREntryDTO::getAchievedDate);
    }

    /** Ranks bodyweight PR candidates: most reps in one set, then more sets, then earliest. */
    private static Comparator<PREntryDTO> repsPrComparator() {
        return Comparator.comparingInt((PREntryDTO p) -> -p.getMaxRepsInSet())
                .thenComparingInt((PREntryDTO p) -> -p.getSetCount())
                .thenComparing(PREntryDTO::getAchievedDate);
    }

    public List<MilestoneDTO> getMilestones(Long userId) {
        // Milestones derived from seed data; extend with DB-driven logic as needed
        List<MilestoneDTO> milestones = new ArrayList<>();
        long id = 1;

        milestones.add(
                new MilestoneDTO(
                        id++,
                        LocalDate.of(2026, 2, 25),
                        "milestone",
                        "Transformation Begins",
                        "Started 11-week lean bulk-to-cut at 149.0 lbs. Target: 149.5–150 lbs at 11–13% BF by May 20."));

        milestones.add(
                new MilestoneDTO(
                        id++,
                        LocalDate.of(2026, 2, 25),
                        "achievement",
                        "Push Day Kickoff — 85% Complete",
                        "Bench Press 135 lbs × 6/6/6/5/3. Solid first session establishing baseline for progressive overload."));

        milestones.add(
                new MilestoneDTO(
                        id++,
                        LocalDate.of(2026, 2, 26),
                        "achievement",
                        "Pull Day — 90% Complete",
                        "Lat Pulldowns at 84 lbs. Strong start on pulling strength. 90% completion rate."));

        milestones.add(
                new MilestoneDTO(
                        id++,
                        LocalDate.of(2026, 3, 1),
                        "achievement",
                        "First 100% Pull Session",
                        "Lat Pulldowns jumped to 96 lbs (+12 lbs). Full session completion on Pull day."));

        milestones.add(
                new MilestoneDTO(
                        id++,
                        LocalDate.of(2026, 3, 2),
                        "achievement",
                        "Rest/Accessory Day — 100% Complete",
                        "19,000 steps. Full accessory work completed. Highest step count in the tracked period."));

        milestones.add(
                new MilestoneDTO(
                        id++,
                        LocalDate.of(2026, 3, 4),
                        "setback",
                        "Pull Day — Only 50% Complete",
                        "Session cut short at 50% completion. Lat Pulldowns stayed at 96 lbs. Recovery or fatigue issue."));

        milestones.add(
                new MilestoneDTO(
                        id++,
                        LocalDate.of(2026, 3, 5),
                        "achievement",
                        "Lat Pulldowns +24 lbs in ~8 Days",
                        "Makeup Pull session: Lat Pulldowns reached 108 lbs (+24 lbs from 84). Exceptional strength progression."));

        milestones.add(
                new MilestoneDTO(
                        id++,
                        LocalDate.of(2026, 3, 6),
                        "achievement",
                        "Squats & RDL +10 lbs",
                        "Squats progressed to 115 lbs (+10). Romanian Deadlifts to 115 lbs (+10). Both hit on the same Legs day."));

        milestones.add(
                new MilestoneDTO(
                        id++,
                        LocalDate.of(2026, 3, 7),
                        "setback",
                        "Upper Day Skipped — 0% Complete",
                        "Scheduled Upper day fully skipped. Triggered a makeup session the following day."));

        milestones.add(
                new MilestoneDTO(
                        id++,
                        LocalDate.of(2026, 3, 8),
                        "achievement",
                        "Bench Press Rep PR — 7/6/6/6/5",
                        "Upper Makeup: Bench Press now 7/6/6/6/5 at 135 lbs (up from 6/6/6/5/3). Attempted 145 lbs for the first time."));

        return milestones;
    }
}
