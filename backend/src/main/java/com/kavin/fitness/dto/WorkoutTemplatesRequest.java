package com.kavin.fitness.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** All of a user's templates, in order; they replace the ones saved before. */
public record WorkoutTemplatesRequest(
        @NotNull @Size(max = 50) List<@NotNull @Valid WorkoutTemplate> templates) {}
