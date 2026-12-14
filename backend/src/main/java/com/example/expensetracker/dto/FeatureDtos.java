package com.example.expensetracker.dto;

import com.example.expensetracker.model.*;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** Request and response shapes for recurring rules, category rules, accounts, transfers and goals. */
public final class FeatureDtos {

    private FeatureDtos() { }

    // ---- recurring ----
    public record RecurringRequest(
            @NotNull @DecimalMin("0.01") @DecimalMax("9999999999.99") @Digits(integer = 10, fraction = 2) BigDecimal amount,
            @NotNull TxnType type,
            @NotNull Long categoryId,
            Long accountId,
            @NotNull Frequency frequency,
            @NotNull LocalDate startDate,
            LocalDate endDate,
            @Size(max = 255) String note,
            PaymentMode paymentMode) { }

    public record RecurringResponse(
            Long id, BigDecimal amount, TxnType type, Long categoryId, String category, Long accountId,
            Frequency frequency, LocalDate nextDate, LocalDate endDate, String note, PaymentMode paymentMode,
            boolean active) {
        public static RecurringResponse from(RecurringRule r) {
            return new RecurringResponse(r.getId(), r.getAmount(), r.getType(), r.getCategory().getId(),
                    r.getCategory().getName(), r.getAccount() != null ? r.getAccount().getId() : null,
                    r.getFrequency(), r.getNextDate(), r.getEndDate(), r.getNote(), r.getPaymentMode(), r.isActive());
        }
    }

    public record RunResult(int created) { }

    // ---- category rules ----
    public record CategoryRuleRequest(@NotBlank @Size(max = 80) String keyword, @NotNull Long categoryId) { }

    public record CategoryRuleResponse(Long id, String keyword, Long categoryId, String category) {
        public static CategoryRuleResponse from(CategoryRule r) {
            return new CategoryRuleResponse(r.getId(), r.getKeyword(), r.getCategory().getId(), r.getCategory().getName());
        }
    }

    // ---- accounts ----
    public record AccountRequest(
            @NotBlank @Size(max = 80) String name,
            @NotNull AccountType type,
            @NotNull @DecimalMin("-9999999999.99") @DecimalMax("9999999999.99") @Digits(integer = 10, fraction = 2) BigDecimal openingBalance,
            @DecimalMin("0") @DecimalMax("9999999999.99") @Digits(integer = 10, fraction = 2) BigDecimal creditLimit,
            @Min(1) @Max(28) Integer dueDay) { }

    /** balance: money in the account (negative on a credit card). due: what is owed on a credit card. */
    public record AccountResponse(
            Long id, String name, AccountType type, BigDecimal openingBalance, BigDecimal creditLimit, Integer dueDay,
            BigDecimal balance, BigDecimal due, LocalDate nextDueDate, BigDecimal availableCredit) { }

    public record TransferRequest(
            @NotNull Long fromAccountId,
            @NotNull Long toAccountId,
            @NotNull @DecimalMin("0.01") @DecimalMax("9999999999.99") @Digits(integer = 10, fraction = 2) BigDecimal amount,
            @NotNull LocalDate txnDate,
            @Size(max = 255) String note) { }

    public record TransferResponse(
            Long id, Long fromAccountId, String fromAccount, Long toAccountId, String toAccount,
            BigDecimal amount, LocalDate txnDate, String note) {
        public static TransferResponse from(Transfer t) {
            return new TransferResponse(t.getId(), t.getFromAccount().getId(), t.getFromAccount().getName(),
                    t.getToAccount().getId(), t.getToAccount().getName(), t.getAmount(), t.getTxnDate(), t.getNote());
        }
    }

    // ---- goals ----
    public record GoalRequest(
            @NotBlank @Size(max = 100) String name,
            @NotNull @DecimalMin("1") @DecimalMax("9999999999.99") @Digits(integer = 10, fraction = 2) BigDecimal targetAmount,
            LocalDate targetDate) { }

    public record ContributeRequest(
            @NotNull @DecimalMin("-9999999999.99") @DecimalMax("9999999999.99") @Digits(integer = 10, fraction = 2) BigDecimal amount) { }

    public record GoalResponse(
            Long id, String name, BigDecimal targetAmount, BigDecimal savedAmount, LocalDate targetDate,
            int percent, BigDecimal remaining, BigDecimal monthlyNeeded, boolean completed) { }

    // ---- assets over time ----
    /** Month-end position across all accounts: assets (money you have), liabilities (what you owe), net worth. */
    public record AssetPoint(String month, BigDecimal assets, BigDecimal liabilities, BigDecimal net) { }

    // ---- reminders ----
    public record ReminderStatus(String month, boolean budgetSet, boolean recentActivity, boolean enabled, List<String> todo) { }

    // ---- reports ----
    public record TagTotal(String tag, BigDecimal total, int count) { }

    public record MonthTotal(String month, BigDecimal income, BigDecimal expense) { }

    public record RangeReport(
            LocalDate from, LocalDate to, BigDecimal income, BigDecimal expense, BigDecimal net,
            List<CategoryTotal> byCategory, List<MonthTotal> byMonth, List<TransactionResponse> transactions,
            boolean truncated) { }
}
