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
public class SharedCalendarDTO {
    private int totalUsers;
    private List<Entry> entries;

    /** Whether the viewer shares their own days with friends. */
    private boolean sharing;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Entry {
        private String username;
        private LocalDate sessionDate;
        private String sessionName;
        private List<Set> sets;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Set {
        private String exerciseName;
        private Integer setNumber;
        private Integer reps;
        private BigDecimal weightLbs;
        private boolean bodyweight;
        private BigDecimal addedWeightLbs;
        private BigDecimal distanceMeters; // runs, walks, swims
        private Integer durationSeconds; // a run's time or a hold's length
        private BigDecimal inclinePercent; // incline walks
    }
}
