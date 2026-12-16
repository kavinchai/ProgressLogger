package com.kavin.fitness.repository;

import com.kavin.fitness.model.WorkoutSession;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface WorkoutSessionRepository extends JpaRepository<WorkoutSession, Long> {

    List<WorkoutSession> findByUserIdAndSessionDate(Long userId, LocalDate sessionDate);

    Optional<WorkoutSession> findByUserIdAndClientId(Long userId, String clientId);

    @Modifying
    @Query(
            "DELETE FROM ExerciseSet e WHERE e.session.id IN "
                    + "(SELECT s.id FROM WorkoutSession s WHERE s.user.id = :userId AND s.sessionDate = :date)")
    void bulkDeleteExerciseSetsByUserAndDate(
            @Param("userId") Long userId, @Param("date") LocalDate date);

    @Modifying
    @Query("DELETE FROM WorkoutSession s WHERE s.user.id = :userId AND s.sessionDate = :date")
    void deleteByUserIdAndSessionDate(@Param("userId") Long userId, @Param("date") LocalDate date);

    @Query(
            "SELECT DISTINCT s FROM WorkoutSession s "
                    + "LEFT JOIN FETCH s.exerciseSets "
                    + "WHERE s.user.id = :userId "
                    + "ORDER BY s.sessionDate ASC")
    List<WorkoutSession> findByUserIdWithSetsOrderByDateAsc(@Param("userId") Long userId);

    @Query(
            "SELECT DISTINCT s FROM WorkoutSession s "
                    + "LEFT JOIN FETCH s.exerciseSets "
                    + "WHERE s.user.id IN :userIds "
                    + "ORDER BY s.sessionDate DESC")
    List<WorkoutSession> findByUserIdInWithSetsOrderByDateDesc(
            @Param("userIds") List<Long> userIds);
}
