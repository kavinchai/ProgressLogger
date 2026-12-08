package com.kavin.fitness.dto.snapshot;

import java.time.Instant;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** A removed friendship, so Undo can bring it back. */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class FriendshipSnapshot {
    private Long friendId;
    private Instant since;
}
