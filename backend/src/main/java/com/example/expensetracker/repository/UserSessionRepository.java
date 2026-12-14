package com.example.expensetracker.repository;

import com.example.expensetracker.model.UserSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface UserSessionRepository extends JpaRepository<UserSession, String> {

    List<UserSession> findByUserIdAndRevokedFalseOrderByLastSeenAtDesc(Long userId);

    long countByUserIdAndRevokedFalse(Long userId);

    Optional<UserSession> findByIdAndUserId(String id, Long userId);

    @Modifying(clearAutomatically = true)
    @Query("update UserSession s set s.revoked = true where s.user.id = :uid")
    int revokeAll(@Param("uid") Long userId);

    @Modifying(clearAutomatically = true)
    @Query("update UserSession s set s.revoked = true where s.user.id = :uid and s.id <> :keep")
    int revokeOthers(@Param("uid") Long userId, @Param("keep") String keepId);

    @Modifying
    @Query("delete from UserSession s where s.user.id = :uid")
    void deleteByUserId(@Param("uid") Long userId);
}
