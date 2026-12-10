package com.kavin.fitness.repository;

import com.kavin.fitness.model.User;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByUsername(String username);

    Optional<User> findByApiKey(String apiKey);

    boolean existsByUsername(String username);

    boolean existsByUsernameIgnoreCase(String username);

    List<User> findByUsernameIgnoreCase(String username);

    List<User> findByEmailIgnoreCase(String email);

    Optional<User> findByAppleSub(String appleSub);

    List<User> findByIdInAndShareDataTrue(Collection<Long> ids);

    List<User> findByShareCalendarTrue();
}
