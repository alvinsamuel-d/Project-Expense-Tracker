package com.example.expensetracker.service;

import com.example.expensetracker.dto.BudgetRequest;
import com.example.expensetracker.dto.BudgetResponse;
import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.exception.ResourceNotFoundException;
import com.example.expensetracker.model.Budget;
import com.example.expensetracker.model.Category;
import com.example.expensetracker.model.Transaction;
import com.example.expensetracker.model.TxnType;
import com.example.expensetracker.model.User;
import com.example.expensetracker.repository.BudgetRepository;
import com.example.expensetracker.repository.CategoryRepository;
import com.example.expensetracker.repository.TransactionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class BudgetService {

    private final BudgetRepository budgets;
    private final CategoryRepository categories;
    private final TransactionRepository transactions;
    private final UserLookup users;

    public BudgetService(BudgetRepository budgets, CategoryRepository categories,
                         TransactionRepository transactions, UserLookup users) {
        this.budgets = budgets;
        this.categories = categories;
        this.transactions = transactions;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public List<BudgetResponse> list(String email, String month) {
        User user = users.require(email);
        YearMonth ym = ReportService.parseMonth(month);
        Map<Long, BigDecimal> spent = spentByCategory(user.getId(), ym);
        return budgets.findByUserIdAndMonth(user.getId(), ym.toString()).stream()
                .map(b -> toResponse(b, spent.getOrDefault(b.getCategory().getId(), BigDecimal.ZERO)))
                .sorted((a, b) -> a.category().compareToIgnoreCase(b.category()))
                .toList();
    }

    /** Creates the budget, or changes its limit when one already exists for that category and month. */
    @Transactional
    public BudgetResponse upsert(String email, BudgetRequest req) {
        User user = users.require(email);
        Category category = categories.findByIdAndUserId(req.categoryId(), user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
        if (category.getType() != TxnType.EXPENSE) {
            throw ApiException.badRequest("Budgets can only be set for expense categories");
        }
        Budget budget = budgets.findByUserIdAndCategoryIdAndMonth(user.getId(), category.getId(), req.month())
                .orElseGet(() -> {
                    Budget b = new Budget();
                    b.setUser(user);
                    b.setCategory(category);
                    b.setMonth(req.month());
                    return b;
                });
        budget.setLimitAmount(req.limitAmount());
        budget = budgets.save(budget);
        Map<Long, BigDecimal> spent = spentByCategory(user.getId(), YearMonth.parse(req.month()));
        return toResponse(budget, spent.getOrDefault(category.getId(), BigDecimal.ZERO));
    }

    @Transactional
    public void delete(String email, Long id) {
        User user = users.require(email);
        Budget budget = budgets.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Budget not found"));
        budgets.delete(budget);
    }

    /** The FR-7 alert for an expense in this category and month, or null when there is none to show. */
    @Transactional(readOnly = true)
    public String warningFor(Long userId, Category category, YearMonth month) {
        return budgets.findByUserIdAndCategoryIdAndMonth(userId, category.getId(), month.toString())
                .map(b -> {
                    BigDecimal spent = spentByCategory(userId, month).getOrDefault(category.getId(), BigDecimal.ZERO);
                    return BudgetPolicy.warning(category.getName(), BudgetPolicy.percentUsed(spent, b.getLimitAmount()));
                })
                .orElse(null);
    }

    /** Amounts are encrypted in the database, so spending is totalled here rather than in SQL. */
    private Map<Long, BigDecimal> spentByCategory(Long userId, YearMonth ym) {
        Map<Long, BigDecimal> totals = new HashMap<>();
        for (Transaction t : transactions.findByUserIdAndTxnDateBetween(userId, ym.atDay(1), ym.atEndOfMonth())) {
            if (t.getType() == TxnType.EXPENSE) {
                totals.merge(t.getCategory().getId(), t.getAmount(), BigDecimal::add);
            }
        }
        return totals;
    }

    private BudgetResponse toResponse(Budget b, BigDecimal spent) {
        int percent = BudgetPolicy.percentUsed(spent, b.getLimitAmount());
        return new BudgetResponse(b.getId(), b.getCategory().getId(), b.getCategory().getName(), b.getMonth(),
                b.getLimitAmount(), spent, percent, BudgetPolicy.status(percent));
    }
}
