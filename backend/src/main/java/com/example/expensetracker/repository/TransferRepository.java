package com.example.expensetracker.repository;

import com.example.expensetracker.model.Transfer;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface TransferRepository extends JpaRepository<Transfer, Long> {
    List<Transfer> findByUserIdOrderByTxnDateDescIdDesc(Long userId);
    Optional<Transfer> findByIdAndUserId(Long id, Long userId);
    boolean existsByFromAccountIdOrToAccountId(Long fromId, Long toId);
}
