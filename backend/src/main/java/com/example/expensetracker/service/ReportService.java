package com.example.expensetracker.service;

import com.example.expensetracker.dto.CategoryTotal;
import com.example.expensetracker.dto.SummaryResponse;
import com.example.expensetracker.dto.TrendPoint;
import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.model.Transaction;
import com.example.expensetracker.model.TxnType;
import com.example.expensetracker.model.User;
import com.example.expensetracker.repository.TransactionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.*;

@Service
public class ReportService {

    private final TransactionRepository transactions;
    private final UserLookup users;

    public ReportService(TransactionRepository transactions, UserLookup users) {
        this.transactions = transactions;
        this.users = users;
    }

    /** Parses "2026-11"; a missing value means the current month. */
    static YearMonth parseMonth(String month) {
        if (month == null || month.isBlank()) {
            return YearMonth.now();
        }
        try {
            return YearMonth.parse(month.trim());
        } catch (DateTimeParseException e) {
            throw ApiException.badRequest("Month must look like 2026-11");
        }
    }

    @Transactional(readOnly = true)
    public SummaryResponse summary(String email, String month) {
        User user = users.require(email);
        YearMonth ym = parseMonth(month);
        BigDecimal income = BigDecimal.ZERO;
        BigDecimal expense = BigDecimal.ZERO;
        for (Transaction t : monthRows(user, ym)) {
            if (t.getType() == TxnType.INCOME) {
                income = income.add(t.getAmount());
            } else {
                expense = expense.add(t.getAmount());
            }
        }
        return new SummaryResponse(ym.toString(), income, expense, income.subtract(expense));
    }

    @Transactional(readOnly = true)
    public List<CategoryTotal> byCategory(String email, String month, TxnType type) {
        User user = users.require(email);
        TxnType wanted = type == null ? TxnType.EXPENSE : type;
        Map<Long, String> names = new HashMap<>();
        Map<Long, BigDecimal> totals = new HashMap<>();
        BigDecimal grand = BigDecimal.ZERO;
        for (Transaction t : monthRows(user, parseMonth(month))) {
            if (t.getType() == wanted) {
                Long id = t.getCategory().getId();
                names.put(id, t.getCategory().getName());
                totals.merge(id, t.getAmount(), BigDecimal::add);
                grand = grand.add(t.getAmount());
            }
        }
        List<CategoryTotal> result = new ArrayList<>();
        for (Map.Entry<Long, BigDecimal> e : totals.entrySet()) {
            int percent = grand.signum() == 0 ? 0
                    : e.getValue().multiply(BigDecimal.valueOf(100)).divide(grand, 0, RoundingMode.HALF_UP).intValue();
            result.add(new CategoryTotal(e.getKey(), names.get(e.getKey()), e.getValue(), percent));
        }
        result.sort((a, b) -> b.total().compareTo(a.total()));
        return result;
    }

    /** Income and expense per month for the last N months, oldest first (for the bar chart). */
    @Transactional(readOnly = true)
    public List<TrendPoint> trend(String email, int months) {
        User user = users.require(email);
        int n = Math.min(Math.max(months, 1), 24);
        YearMonth end = YearMonth.now();
        YearMonth start = end.minusMonths(n - 1L);
        Map<YearMonth, BigDecimal[]> buckets = new LinkedHashMap<>();
        for (int i = 0; i < n; i++) {
            buckets.put(start.plusMonths(i), new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
        }
        for (Transaction t : transactions.findByUserIdAndTxnDateBetween(user.getId(), start.atDay(1), end.atEndOfMonth())) {
            BigDecimal[] b = buckets.get(YearMonth.from(t.getTxnDate()));
            if (b != null) {
                int idx = t.getType() == TxnType.INCOME ? 0 : 1;
                b[idx] = b[idx].add(t.getAmount());
            }
        }
        List<TrendPoint> points = new ArrayList<>();
        buckets.forEach((ym, v) -> points.add(new TrendPoint(ym.toString(), v[0], v[1])));
        return points;
    }

    @Transactional(readOnly = true)
    public byte[] exportCsv(String email, String month) {
        User user = users.require(email);
        List<Transaction> rows = new ArrayList<>(monthRows(user, parseMonth(month)));
        rows.sort(Comparator.comparing(Transaction::getTxnDate).thenComparing(Transaction::getId));
        StringBuilder sb = new StringBuilder("﻿Date,Type,Category,Amount,Payment mode,Note\r\n");
        for (Transaction t : rows) {
            sb.append(t.getTxnDate()).append(',')
                    .append(t.getType()).append(',')
                    .append(cell(t.getCategory().getName())).append(',')
                    .append(t.getAmount().toPlainString()).append(',')
                    .append(t.getPaymentMode()).append(',')
                    .append(cell(t.getNote())).append("\r\n");
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    private List<Transaction> monthRows(User user, YearMonth ym) {
        return transactions.findByUserIdAndTxnDateBetween(user.getId(), ym.atDay(1), ym.atEndOfMonth());
    }

    /** Quotes the value and neutralises spreadsheet formulas (a note starting with = + - @ would otherwise run). */
    static String cell(String value) {
        if (value == null) {
            return "";
        }
        String v = value;
        if (!v.isEmpty() && "=+-@\t\r".indexOf(v.charAt(0)) >= 0) {
            v = "'" + v;
        }
        return "\"" + v.replace("\"", "\"\"") + "\"";
    }
}
