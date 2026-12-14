package com.example.expensetracker.dto;

import com.example.expensetracker.model.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * The portable copy of a user's data. The cloud server and the browser's local storage both read and write this
 * exact shape, which is what makes "move my data" and the backup file possible. Items point at each other by name.
 */
public record DataBundle(
        int version,
        List<Cat> categories,
        List<Acc> accounts,
        List<Bud> budgets,
        List<Txn> transactions,
        List<Xfer> transfers,
        List<Rec> recurring,
        List<GoalItem> goals,
        List<RuleItem> rules) {

    public static final int CURRENT_VERSION = 1;

    public record Cat(String name, TxnType type, String parent) { }

    public record Acc(String name, AccountType type, BigDecimal openingBalance, BigDecimal creditLimit, Integer dueDay) { }

    public record Bud(String category, String month, BigDecimal limitAmount) { }

    public record Txn(BigDecimal amount, TxnType type, String category, LocalDate date, String note,
                      PaymentMode paymentMode, TxnSource source, String sourceRef, String account,
                      String currency, BigDecimal originalAmount, BigDecimal fxRate) { }

    public record Xfer(String from, String to, BigDecimal amount, LocalDate date, String note) { }

    public record Rec(BigDecimal amount, TxnType type, String category, String account, Frequency frequency,
                      LocalDate nextDate, int anchorDay, LocalDate endDate, String note, PaymentMode paymentMode,
                      boolean active) { }

    public record GoalItem(String name, BigDecimal targetAmount, BigDecimal savedAmount, LocalDate targetDate) { }

    public record RuleItem(String keyword, String category) { }

    public record ImportResult(int categories, int accounts, int budgets, int transactions, int skipped,
                               int transfers, int recurring, int goals, int rules) { }
}
