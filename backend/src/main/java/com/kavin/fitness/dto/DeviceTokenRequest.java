package com.kavin.fitness.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class DeviceTokenRequest {
    @NotBlank
    @Size(max = 200)
    private String token;

    /** True for Xcode builds, which use Apple's test push server. */
    private boolean sandbox;
}
