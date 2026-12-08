package com.kavin.fitness.model;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * One row per pair of users: a PENDING invite from requester to addressee, or ACCEPTED (friends
 * both ways). Declining deletes the row.
 */
@Entity
@Table(name = "friendship")
@Getter
@Setter
@NoArgsConstructor
public class Friendship {

    public static final String PENDING = "PENDING";
    public static final String ACCEPTED = "ACCEPTED";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "requester_id", nullable = false)
    private User requester;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "addressee_id", nullable = false)
    private User addressee;

    @Column(nullable = false, length = 10)
    private String status = PENDING;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "accepted_at")
    private Instant acceptedAt;

    /** Whether the requester has seen that the invite was accepted. */
    @Column(name = "requester_seen", nullable = false)
    private boolean requesterSeen;

    public boolean isAccepted() {
        return ACCEPTED.equals(status);
    }

    /** The other person in the pair. */
    public User other(User me) {
        return requester.getId().equals(me.getId()) ? addressee : requester;
    }
}
