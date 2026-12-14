package com.example.expensetracker.repository;

import com.example.expensetracker.model.RecurringRule;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface RecurringRuleRepository extends JpaRepository<RecurringRule, Long> {
    List<RecurringRule> findByUserIdOrderByNextDateAsc(Long userId);
    Optional<RecurringRule> findByIdAndUserId(Long id, Long userId);
    List<RecurringRule> findByActiveTrueAndNextDateLessThanEqual(LocalDate date);
    List<RecurringRule> findByUserIdAndActiveTrueAndNextDateLessThanEqual(Long userId, LocalDate date);
    boolean existsByAccountId(Long accountId);
}
