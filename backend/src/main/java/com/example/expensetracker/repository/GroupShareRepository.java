package com.example.expensetracker.repository;

import com.example.expensetracker.model.GroupShare;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface GroupShareRepository extends JpaRepository<GroupShare, Long> {

    @Query("select s from GroupShare s join fetch s.user where s.expense.group.id = :groupId")
    List<GroupShare> findByExpenseGroupId(@Param("groupId") Long groupId);

    @Query("select s from GroupShare s join fetch s.user where s.expense.id = :expenseId")
    List<GroupShare> findByExpenseId(@Param("expenseId") Long expenseId);

    @Modifying
    @Query("delete from GroupShare s where s.expense.id in (select e.id from GroupExpense e where e.group.id = :groupId)")
    void deleteByExpenseGroupId(@Param("groupId") Long groupId);

    @Modifying
    @Query("delete from GroupShare s where s.expense.id = :expenseId")
    void deleteByExpenseId(@Param("expenseId") Long expenseId);
}
