package com.example.expensetracker.repository;

import com.example.expensetracker.model.GroupSettlement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface GroupSettlementRepository extends JpaRepository<GroupSettlement, Long> {
    List<GroupSettlement> findByGroupIdOrderBySettledOnDescIdDesc(Long groupId);
    void deleteByGroupId(Long groupId);
}
