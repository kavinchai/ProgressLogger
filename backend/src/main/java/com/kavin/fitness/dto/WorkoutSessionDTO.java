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
public class WorkoutSessionDTO {

    private Long id;
    private LocalDate sessionDate;
    private String sessionName;
    private List<SetDTO> exerciseSets;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SetDTO {
        private Long id;
        private String exerciseName;
        private Integer setNumber;
        private Integer reps;
        private BigDecimal weightLbs;
        private Boolean completed;
        private boolean bodyweight;
        private BigDecimal addedWeightLbs;
        private BigDecimal distanceMeters; // runs, walks, swims
        private Integer durationSeconds; // a run's time or a hold's length
        private BigDecimal inclinePercent; // incline walks
    }
}
