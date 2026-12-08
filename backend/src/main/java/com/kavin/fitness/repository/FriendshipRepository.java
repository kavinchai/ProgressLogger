package com.kavin.fitness.repository;

import com.kavin.fitness.model.Friendship;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface FriendshipRepository extends JpaRepository<Friendship, Long> {

    /** Every row the user is part of, with both people loaded. */
    @Query(
            "SELECT f FROM Friendship f JOIN FETCH f.requester JOIN FETCH f.addressee"
                    + " WHERE f.requester.id = :userId OR f.addressee.id = :userId")
    List<Friendship> findAllInvolving(@Param("userId") Long userId);

    @Query(
            "SELECT f FROM Friendship f WHERE (f.requester.id = :a AND f.addressee.id = :b)"
                    + " OR (f.requester.id = :b AND f.addressee.id = :a)")
    Optional<Friendship> findBetween(@Param("a") Long a, @Param("b") Long b);
}
