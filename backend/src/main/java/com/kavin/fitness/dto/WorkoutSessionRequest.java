package com.kavin.fitness.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class WorkoutSessionRequest {

    @NotNull private LocalDate sessionDate;

    private String sessionName;

    @Valid private List<ExerciseRequest> exercises;

    @Size(max = 36)
    private String clientId; // optional: the same id again is the same workout, not a new one
}
