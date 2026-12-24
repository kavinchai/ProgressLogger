package com.kavin.fitness.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.List;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class ExerciseRequest {

    @NotBlank private String exerciseName;

    @NotNull @Valid private List<SetRequest> sets;

    /** The name these sets were saved under, when this renames the exercise; else null. */
    private String renamedFrom;

    @Getter
    @Setter
    @NoArgsConstructor
    public static class SetRequest {
        @NotNull
        @Min(1)
        private Integer setNumber;

        @NotNull
        @Min(0)
        private Integer reps;

        @NotNull
        @DecimalMin("0.0")
        private BigDecimal weightLbs;

        /** A bodyweight set; missing means a regular lift. */
        private Boolean bodyweight;

        /** Extra weight on a bodyweight set or a timed hold; null when there is none. */
        @DecimalMin("0.0")
        private BigDecimal addedWeightLbs;

        /** A run, walk or swim's distance; null for lifts and holds. */
        @DecimalMin("0.0")
        private BigDecimal distanceMeters;

        /** A run's time or a hold's length; null for lifts. */
        @Min(0)
        private Integer durationSeconds;

        /** An incline walk's incline; null when not given. */
        @DecimalMin("0.0")
        @DecimalMax("999.9")
        private BigDecimal inclinePercent;
    }
}
