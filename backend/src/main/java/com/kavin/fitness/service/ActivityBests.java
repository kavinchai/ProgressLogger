package com.kavin.fitness.service;

import com.kavin.fitness.dto.PREntryDTO;
import com.kavin.fitness.model.ExerciseSet;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;

/** What counts as best for a timed hold or a run, shared by PRs and the friends' boards. */
public final class ActivityBests {

    private ActivityBests() {}

    public static final double MILE_METERS = 1609.344;
    public static final double FIVE_K_METERS = 5000;
    public static final double TEN_K_METERS = 10000;

    /** "distance" if most sets have a distance, "time" if most have only a time, else "lift". */
    public static String kind(Collection<ExerciseSet> sets) {
        long distance = sets.stream().filter(s -> s.getDistanceMeters() != null).count();
        long timed =
                sets.stream()
                        .filter(
                                s ->
                                        s.getDistanceMeters() == null
                                                && s.getDurationSeconds() != null)
                        .count();
        if (distance * 2 > sets.size()) return "distance";
        if (timed * 2 > sets.size()) return "time";
        return "lift";
    }

    /** Longest hold, then the earliest. */
    public static final Comparator<ExerciseSet> LONGEST_FIRST =
            Comparator.comparing(
                            (ExerciseSet s) -> s.getDurationSeconds(), Comparator.reverseOrder())
                    .thenComparing(s -> s.getSession().getSessionDate());

    public static ExerciseSet longestHold(Collection<ExerciseSet> sets) {
        return sets.stream()
                .filter(s -> s.getDurationSeconds() != null)
                .min(LONGEST_FIRST)
                .orElse(null);
    }

    /**
     * A run's time over `meters`, at its average pace; null if the run was shorter or untimed. A 5
     * km run at 5:00/km counts as a 25:00 5K and a 8:03 mile.
     */
    public static Integer timeOver(ExerciseSet run, double meters) {
        if (run.getDistanceMeters() == null || run.getDurationSeconds() == null) return null;
        double distance = run.getDistanceMeters().doubleValue();
        if (distance < meters || run.getDurationSeconds() <= 0) return null;
        return (int) Math.round(run.getDurationSeconds() * meters / distance);
    }

    /** The fastest run over `meters`, or null when no run was that long. */
    public static ExerciseSet fastestOver(Collection<ExerciseSet> runs, double meters) {
        return runs.stream()
                .filter(r -> timeOver(r, meters) != null)
                .min(
                        Comparator.comparing((ExerciseSet r) -> timeOver(r, meters))
                                .thenComparing(r -> r.getSession().getSessionDate()))
                .orElse(null);
    }

    /** A hold's longest, or a run's best mile / 5K / 10K; null for walks, swims and the like. */
    static PREntryDTO pr(String name, List<ExerciseSet> sets, String kind) {
        PREntryDTO pr = new PREntryDTO(name, java.math.BigDecimal.ZERO, 0, 0, null, false);
        pr.setKind(kind);
        if (kind.equals("time")) {
            ExerciseSet longest = longestHold(sets);
            if (longest == null) return null;
            pr.setDurationSeconds(longest.getDurationSeconds());
            pr.setAddedWeightLbs(longest.getAddedWeightLbs());
            pr.setAchievedDate(longest.getSession().getSessionDate());
            return pr;
        }
        if (!ActivityNames.isRun(name)) return null;
        ExerciseSet mile = fastestOver(sets, MILE_METERS);
        if (mile == null) return null;
        pr.setMileSeconds(timeOver(mile, MILE_METERS));
        pr.setAchievedDate(mile.getSession().getSessionDate());
        ExerciseSet fiveK = fastestOver(sets, FIVE_K_METERS);
        if (fiveK != null) pr.setFiveKSeconds(timeOver(fiveK, FIVE_K_METERS));
        ExerciseSet tenK = fastestOver(sets, TEN_K_METERS);
        if (tenK != null) pr.setTenKSeconds(timeOver(tenK, TEN_K_METERS));
        return pr;
    }
}
