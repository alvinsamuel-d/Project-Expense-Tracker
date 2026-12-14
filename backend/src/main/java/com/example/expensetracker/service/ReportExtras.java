package com.example.expensetracker.service;

import com.example.expensetracker.dto.CategoryTotal;
import com.example.expensetracker.dto.FeatureDtos.*;
import com.example.expensetracker.dto.TransactionResponse;
import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.model.Transaction;
import com.example.expensetracker.model.TxnType;
import com.example.expensetracker.model.User;
import com.example.expensetracker.repository.TransactionRepository;
import com.example.expensetracker.util.TagUtil;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;

/** Custom date-range report (for PDF / Excel) and totals per tag. */
@Service
public class ReportExtras {

    private static final int MAX_ROWS = 5000;
    private static final int MAX_DAYS = 366 * 5;

    private final TransactionRepository transactions;
    private final UserLookup users;

    public ReportExtras(TransactionRepository transactions, UserLookup users) {
        this.transactions = transactions;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public List<TagTotal> byTag(String email, LocalDate from, LocalDate to) {
        User u = users.require(email);
        checkRange(from, to);
        Map<String, BigDecimal> totals = new HashMap<>();
        Map<String, Integer> counts = new HashMap<>();
        for (Transaction t : transactions.findByUserIdAndTxnDateBetween(u.getId(), from, to)) {
            if (t.getType() != TxnType.EXPENSE) {
                continue;
            }
            for (String tag : TagUtil.extract(t.getNote())) {
                totals.merge(tag, t.getAmount(), BigDecimal::add);
                counts.merge(tag, 1, Integer::sum);
            }
        }
        List<TagTotal> out = new ArrayList<>();
        totals.forEach((k, v) -> out.add(new TagTotal(k, v, counts.get(k))));
        out.sort((a, b) -> b.total().compareTo(a.total()));
        return out;
    }

    @Transactional(readOnly = true)
    public RangeReport range(String email, LocalDate from, LocalDate to) {
        User u = users.require(email);
        checkRange(from, to);
        List<Transaction> rows = new ArrayList<>(transactions.findByUserIdAndTxnDateBetween(u.getId(), from, to));
        rows.sort(Comparator.comparing(Transaction::getTxnDate).thenComparing(Transaction::getId));
        BigDecimal income = BigDecimal.ZERO;
        BigDecimal expense = BigDecimal.ZERO;
        Map<Long, String> names = new HashMap<>();
        Map<Long, BigDecimal> catTotals = new HashMap<>();
        Map<YearMonth, BigDecimal[]> months = new TreeMap<>();
        for (Transaction t : rows) {
            BigDecimal[] m = months.computeIfAbsent(YearMonth.from(t.getTxnDate()),
                    k -> new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
            if (t.getType() == TxnType.INCOME) {
                income = income.add(t.getAmount());
                m[0] = m[0].add(t.getAmount());
            } else {
                expense = expense.add(t.getAmount());
                m[1] = m[1].add(t.getAmount());
                names.put(t.getCategory().getId(), t.getCategory().getName());
                catTotals.merge(t.getCategory().getId(), t.getAmount(), BigDecimal::add);
            }
        }
        List<CategoryTotal> cats = new ArrayList<>();
        for (Map.Entry<Long, BigDecimal> e : catTotals.entrySet()) {
            int pct = expense.signum() == 0 ? 0
                    : e.getValue().multiply(BigDecimal.valueOf(100)).divide(expense, 0, RoundingMode.HALF_UP).intValue();
            cats.add(new CategoryTotal(e.getKey(), names.get(e.getKey()), e.getValue(), pct));
        }
        cats.sort((a, b) -> b.total().compareTo(a.total()));
        List<MonthTotal> byMonth = new ArrayList<>();
        months.forEach((k, v) -> byMonth.add(new MonthTotal(k.toString(), v[0], v[1])));
        boolean truncated = rows.size() > MAX_ROWS;
        List<TransactionResponse> list = rows.stream().limit(MAX_ROWS).map(t -> TransactionResponse.from(t, null)).toList();
        return new RangeReport(from, to, income, expense, income.subtract(expense), cats, byMonth, list, truncated);
    }

    private static void checkRange(LocalDate from, LocalDate to) {
        if (from == null || to == null) {
            throw ApiException.badRequest("Choose a from and to date");
        }
        if (from.isAfter(to)) {
            throw ApiException.badRequest("'from' date must not be after 'to' date");
        }
        if (from.plusDays(MAX_DAYS).isBefore(to)) {
            throw ApiException.badRequest("Choose a range of at most 5 years");
        }
    }
}
