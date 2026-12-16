package com.kavin.fitness.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "exercise_set")
@Getter
@Setter
@NoArgsConstructor
public class ExerciseSet {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "session_id", nullable = false)
    private WorkoutSession session;

    @Column(name = "exercise_name", nullable = false, length = 100)
    private String exerciseName;

    @Column(name = "set_number", nullable = false)
    private Integer setNumber;

    @Column(nullable = false)
    private Integer reps;

    @Column(name = "weight_lbs", nullable = false, precision = 6, scale = 1)
    private BigDecimal weightLbs;

    @Column(nullable = false)
    private Boolean completed = true;

    /** A bodyweight set: weightLbs is the lifter's body weight that day plus any extra. */
    @Column(nullable = false)
    private boolean bodyweight;

    /** Extra weight on a bodyweight set (a dip belt); null when there is none. */
    @Column(name = "added_weight_lbs", precision = 6, scale = 1)
    private BigDecimal addedWeightLbs;

    // Runs, walks and swims have a distance (and usually a time); timed holds
    // (planks, dead hangs) a time, plus addedWeightLbs on a weighted hold. Their
    // reps and weightLbs are 0. Lift totals, PRs and boards leave them out — see isCardio().

    /** Distance in meters; null for lifts and timed holds. */
    @Column(name = "distance_meters", precision = 9, scale = 1)
    private BigDecimal distanceMeters;

    /** Time in seconds: a run's time or a hold's length; null for lifts. */
    @Column(name = "duration_seconds")
    private Integer durationSeconds;

    /** An incline walk's treadmill incline, in percent; null when not given. */
    @Column(name = "incline_percent", precision = 4, scale = 1)
    private BigDecimal inclinePercent;

    /**
     * An exercise is ranked by reps (pull-ups, dips) when more than half of its sets are bodyweight
     * sets; otherwise by weight.
     */
    public static boolean mostlyBodyweight(java.util.Collection<ExerciseSet> sets) {
        long bodyweightSets = sets.stream().filter(ExerciseSet::isBodyweight).count();
        return bodyweightSets * 2 > sets.size();
    }

    /** True for a run, walk, swim or timed hold: anything that isn't a lift. */
    public boolean isCardio() {
        return distanceMeters != null || durationSeconds != null;
    }
}
