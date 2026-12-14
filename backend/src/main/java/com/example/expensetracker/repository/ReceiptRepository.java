package com.example.expensetracker.repository;

import com.example.expensetracker.model.Receipt;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ReceiptRepository extends JpaRepository<Receipt, Long> {
    Optional<Receipt> findByTransactionIdAndUserId(Long transactionId, Long userId);
    void deleteByTransactionId(Long transactionId);
}
