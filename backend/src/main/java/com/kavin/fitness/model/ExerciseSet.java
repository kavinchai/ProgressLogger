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

    // The app only logs lifts now. Older rows may still hold a distance or a
    // duration (runs, walks, timed holds); they are kept in the database but
    // left out of everything the API returns — see isCardio().

    /** Cardio: distance in miles (nullable — only set on older cardio rows). */
    @Column(name = "distance_miles", precision = 6, scale = 2)
    private BigDecimal distanceMiles;

    /** Cardio: duration in seconds (nullable — only set on older cardio / timed rows). */
    @Column(name = "duration_seconds")
    private Integer durationSeconds;

    /**
     * An exercise is ranked by reps (pull-ups, dips) when more than half of its sets are bodyweight
     * sets; otherwise by weight.
     */
    public static boolean mostlyBodyweight(java.util.Collection<ExerciseSet> sets) {
        long bodyweightSets = sets.stream().filter(ExerciseSet::isBodyweight).count();
        return bodyweightSets * 2 > sets.size();
    }

    /** True for an older run / walk / timed row, which the app no longer shows. */
    public boolean isCardio() {
        return distanceMiles != null || durationSeconds != null;
    }
}
