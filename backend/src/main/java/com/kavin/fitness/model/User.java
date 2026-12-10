package com.kavin.fitness.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 50)
    private String username;

    @Column(nullable = false, length = 255)
    private String password;

    @Column(length = 100)
    private String email;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "calorie_target_training", nullable = false)
    private int calorieTargetTraining = 2600;

    @Column(name = "calorie_target_rest", nullable = false)
    private int calorieTargetRest = 2000;

    @Column(name = "protein_target", nullable = false)
    private int proteinTarget = 180;

    @Column(name = "steps_target", nullable = false)
    private int stepsTarget = 10000;

    @Column(name = "api_key", unique = true, length = 64)
    private String apiKey;

    @Column(name = "share_data", nullable = false)
    private boolean shareData = true;

    @Column(name = "share_calendar", nullable = false)
    private boolean shareCalendar = true;

    /** Apple's user id for the connected Apple ID (Sign in with Apple), or null. */
    @Column(name = "apple_sub", unique = true)
    private String appleSub;

    /** Used to revoke the Apple sign-in when the account is deleted. */
    @Column(name = "apple_refresh_token", length = 1024)
    private String appleRefreshToken;

    /** False for accounts created with Apple until the user sets a password. */
    @Column(name = "password_set", nullable = false)
    private boolean passwordSet = true;

    /** Push notifications for friend invites and acceptances (Settings switch). */
    @Column(name = "notify_friends", nullable = false)
    private boolean notifyFriends = true;
}
