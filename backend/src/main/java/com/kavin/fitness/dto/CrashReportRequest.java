package com.kavin.fitness.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** A crash in the app: where and what, never who. */
public record CrashReportRequest(
        @NotBlank @Size(max = 40) String page,
        @NotBlank @Size(max = 40) String appVersion,
        @NotBlank @Size(max = 300) String device,
        @NotBlank @Size(max = 500) String error,
        @NotNull @Size(max = 2000) String stack) {}
