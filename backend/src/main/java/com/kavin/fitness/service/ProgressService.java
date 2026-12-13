package com.kavin.fitness.service;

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
            String kind = ActivityBests.kind(sets);
            if (!kind.equals("lift")) {
                result.add(new StrengthProgressDTO(name, activityData(sets, kind), false, kind));
                continue;
            }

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

            result.add(new StrengthProgressDTO(name, sessionDataList, bodyweight, "lift"));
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
                date, maxWeight, group.size(), repScheme, maxReps, null, null, null);
    }

    /**
     * One entry per day, best first: a hold's longest (and the weight on it); a run, walk or swim's
     * total distance and time.
     */
    private static List<StrengthProgressDTO.SessionData> activityData(
            List<ExerciseSet> sets, String kind) {
        Map<LocalDate, List<ExerciseSet>> byDate =
                sets.stream()
                        .collect(
                                Collectors.groupingBy(
                                        set -> set.getSession().getSessionDate(),
                                        TreeMap::new,
                                        Collectors.toList()));
        List<StrengthProgressDTO.SessionData> data = new ArrayList<>();
        for (Map.Entry<LocalDate, List<ExerciseSet>> day : byDate.entrySet()) {
            List<ExerciseSet> group = day.getValue();
            String scheme =
                    group.stream()
                            .map(s -> String.valueOf(s.getDurationSeconds()))
                            .collect(Collectors.joining("/"));
            if (kind.equals("time")) {
                ExerciseSet longest = ActivityBests.longestHold(group);
                data.add(
                        new StrengthProgressDTO.SessionData(
                                day.getKey(),
                                BigDecimal.ZERO,
                                group.size(),
                                scheme,
                                0,
                                null,
                                longest.getDurationSeconds(),
                                longest.getAddedWeightLbs()));
            } else {
                BigDecimal meters =
                        group.stream()
                                .map(ExerciseSet::getDistanceMeters)
                                .filter(Objects::nonNull)
                                .reduce(BigDecimal.ZERO, BigDecimal::add);
                boolean timed = group.stream().allMatch(s -> s.getDurationSeconds() != null);
                Integer seconds =
                        timed
                                ? group.stream().mapToInt(ExerciseSet::getDurationSeconds).sum()
                                : null;
                data.add(
                        new StrengthProgressDTO.SessionData(
                                day.getKey(),
                                BigDecimal.ZERO,
                                group.size(),
                                scheme,
                                0,
                                meters,
                                seconds,
                                null));
            }
        }
        Comparator<StrengthProgressDTO.SessionData> best =
                kind.equals("time")
                        ? Comparator.comparing(
                                StrengthProgressDTO.SessionData::getDurationSeconds,
                                Comparator.reverseOrder())
                        : Comparator.comparing(
                                StrengthProgressDTO.SessionData::getDistanceMeters,
                                Comparator.reverseOrder());
        data.sort(best.thenComparing(StrengthProgressDTO.SessionData::getSessionDate));
        return data;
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
            // Runs and holds have their own bests; walks and swims have none.
            String kind = ActivityBests.kind(sets);
            if (!kind.equals("lift")) {
                PREntryDTO best = ActivityBests.pr(name, sets, kind);
                if (best != null) result.add(best);
                continue;
            }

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
}
