package com.kavin.fitness.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** A named list of exercises to start a workout from. */
public record WorkoutTemplate(
        @NotBlank @Size(max = 100) String name,
        @NotNull @Size(max = 50) List<@NotBlank @Size(max = 100) String> exercises) {}
