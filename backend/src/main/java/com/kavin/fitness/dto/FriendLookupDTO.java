package com.kavin.fitness.dto;

import java.time.LocalDate;
import lombok.AllArgsConstructor;
import lombok.Getter;

/**
 * Who a username belongs to, shown before an invite is sent. relation is NONE, SELF, FRIENDS, SENT
 * (you invited them), RECEIVED (they invited you) or BLOCKED (you blocked them). inviteId is set
 * for SENT and RECEIVED.
 */
@Getter
@AllArgsConstructor
public class FriendLookupDTO {
    private String username;
    private LocalDate memberSince;
    private String relation;
    private Long inviteId;
}
