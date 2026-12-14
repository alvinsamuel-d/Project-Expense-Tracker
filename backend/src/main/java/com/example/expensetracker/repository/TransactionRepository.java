package com.example.expensetracker.repository;

import com.example.expensetracker.model.Transaction;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface TransactionRepository extends JpaRepository<Transaction, Long>, JpaSpecificationExecutor<Transaction> {

    Optional<Transaction> findByIdAndUserId(Long id, Long userId);

    /** Amounts are encrypted in the database, so totals are summed in Java from these rows. */
    @EntityGraph(attributePaths = "category")
    List<Transaction> findByUserIdAndTxnDateBetween(Long userId, LocalDate from, LocalDate to);

    boolean existsByCategoryId(Long categoryId);

    boolean existsByUserIdAndTxnDateGreaterThanEqual(Long userId, LocalDate date);

    boolean existsByAccountId(Long accountId);

    long countByUserId(Long userId);

    List<Transaction> findByUserIdAndAccountIdIsNotNull(Long userId);

    @EntityGraph(attributePaths = {"category", "account"})
    List<Transaction> findByUserIdOrderByTxnDateAscIdAsc(Long userId);

    boolean existsByUserIdAndSourceRef(Long userId, String sourceRef);

    @Query("select t.sourceRef from Transaction t where t.user.id = :userId and t.sourceRef in :refs")
    List<String> findExistingSourceRefs(@Param("userId") Long userId, @Param("refs") Collection<String> refs);

    void deleteByUserId(Long userId);
}
