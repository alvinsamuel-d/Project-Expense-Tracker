package com.example.expensetracker.repository;

import com.example.expensetracker.model.GroupExpense;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface GroupExpenseRepository extends JpaRepository<GroupExpense, Long> {
    List<GroupExpense> findByGroupIdOrderByExpenseDateDescIdDesc(Long groupId);
    Optional<GroupExpense> findByIdAndGroupId(Long id, Long groupId);
    void deleteByGroupId(Long groupId);
}
