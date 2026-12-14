package com.example.expensetracker.repository;

import com.example.expensetracker.model.Budget;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface BudgetRepository extends JpaRepository<Budget, Long> {
    List<Budget> findByUserId(Long userId);
    List<Budget> findByUserIdAndMonth(Long userId, String month);
    Optional<Budget> findByUserIdAndCategoryIdAndMonth(Long userId, Long categoryId, String month);
    Optional<Budget> findByIdAndUserId(Long id, Long userId);
    boolean existsByUserIdAndMonth(Long userId, String month);
    void deleteByUserId(Long userId);
    void deleteByCategoryId(Long categoryId);
}
