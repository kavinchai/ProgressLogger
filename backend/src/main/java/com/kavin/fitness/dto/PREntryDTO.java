package com.kavin.fitness.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class PREntryDTO {
    private String exerciseName;
    private BigDecimal maxWeightLbs;
    private int setCount;
    private int maxRepsInSet;
    private LocalDate achievedDate;
    private boolean bodyweight; // a reps PR (pull-ups, dips) rather than a weight PR
    private String kind = "lift"; // "lift", "time" (longest hold) or "distance" (run bests)
    private Integer durationSeconds; // time: the longest hold
    private BigDecimal addedWeightLbs; // time: the weight on it
    private Integer mileSeconds; // distance (runs): best mile, from any run a mile or longer
    private Integer fiveKSeconds;
    private Integer tenKSeconds;

    /** A lift's PR. */
    public PREntryDTO(
            String exerciseName,
            BigDecimal maxWeightLbs,
            int setCount,
            int maxRepsInSet,
            LocalDate achievedDate,
            boolean bodyweight) {
        this.exerciseName = exerciseName;
        this.maxWeightLbs = maxWeightLbs;
        this.setCount = setCount;
        this.maxRepsInSet = maxRepsInSet;
        this.achievedDate = achievedDate;
        this.bodyweight = bodyweight;
    }
}
