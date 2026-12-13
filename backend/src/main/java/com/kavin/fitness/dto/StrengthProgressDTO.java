package com.kavin.fitness.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class StrengthProgressDTO {

    private String exerciseName;
    private List<SessionData> data;

    /** Ranked by reps rather than weight (pull-ups, dips): most of its sets are bodyweight. */
    private boolean bodyweight;

    /**
     * "lift", "time" (a hold: one entry per day, its longest) or "distance" (a run, walk, swim).
     */
    private String kind;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SessionData {
        private LocalDate sessionDate;
        private BigDecimal maxWeightLbs;
        private int setCount;
        private String repScheme; // e.g. "6/6/6/5/3"
        private int maxReps; // most reps in one set
        private BigDecimal distanceMeters; // distance: the day's total
        private Integer durationSeconds; // time: the longest hold; distance: the day's total time
        private BigDecimal addedWeightLbs; // time: the weight on the longest hold
    }
}
