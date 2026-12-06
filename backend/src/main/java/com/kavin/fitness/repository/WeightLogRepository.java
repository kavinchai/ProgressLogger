package com.kavin.fitness.repository;

import com.kavin.fitness.model.WeightLog;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface WeightLogRepository extends JpaRepository<WeightLog, Long> {

    List<WeightLog> findByUserIdOrderByLogDateAsc(Long userId);

    java.util.Optional<WeightLog> findByUserIdAndLogDate(Long userId, LocalDate logDate);
}
