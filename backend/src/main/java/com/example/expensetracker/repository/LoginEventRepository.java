package com.example.expensetracker.repository;

import com.example.expensetracker.model.LoginEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface LoginEventRepository extends JpaRepository<LoginEvent, Long> {

    List<LoginEvent> findTop20ByUserIdOrderByCreatedAtDesc(Long userId);

    @Modifying
    @Query("delete from LoginEvent e where e.user.id = :uid")
    void deleteByUserId(@Param("uid") Long userId);
}
