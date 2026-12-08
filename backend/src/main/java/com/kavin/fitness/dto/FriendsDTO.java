package com.kavin.fitness.dto;

import java.time.Instant;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Everything the bell and the Friends tab show. badge = invites waiting for you plus acceptances
 * you haven't seen.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class FriendsDTO {
    private List<Friend> friends;
    private List<Invite> incoming;
    private List<Invite> sent;
    private List<Activity> activity;
    private List<Blocked> blocked;
    private int badge;

    @Getter
    @AllArgsConstructor
    public static class Friend {
        private String username;
        private Instant since;
    }

    @Getter
    @AllArgsConstructor
    public static class Invite {
        private Long id;
        private String username;
        private Instant sentAt;
    }

    /** Someone accepted your invite. */
    @Getter
    @AllArgsConstructor
    public static class Activity {
        private String username;
        private Instant at;
        private boolean seen;
    }

    @Getter
    @AllArgsConstructor
    public static class Blocked {
        private String username;
    }
}
