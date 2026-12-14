package com.example.expensetracker.service;

import com.example.expensetracker.dto.TransactionRequest;
import com.example.expensetracker.dto.TransactionResponse;
import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.exception.ConflictException;
import com.example.expensetracker.exception.ResourceNotFoundException;
import com.example.expensetracker.model.*;
import com.example.expensetracker.repository.AccountRepository;
import com.example.expensetracker.repository.CategoryRepository;
import com.example.expensetracker.repository.CategoryRuleRepository;
import com.example.expensetracker.repository.ReceiptRepository;
import com.example.expensetracker.repository.TransactionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class TransactionServiceTest {

    @Mock TransactionRepository transactions;
    @Mock CategoryRepository categories;
    @Mock BudgetService budgets;
    @Mock UserLookup users;
    @Mock AccountRepository accounts;
    @Mock CategoryRuleRepository rules;
    @Mock ReceiptRepository receipts;

    private TransactionService service;
    private User user;
    private Category food;
    private Category salary;

    @BeforeEach
    void setUp() {
        service = new TransactionService(transactions, categories, budgets, new SmsParserService(), users,
                accounts, rules, receipts);
        user = new User();
        user.setEmail("asha@example.com");
        food = new Category(user, "Food", TxnType.EXPENSE);
        salary = new Category(user, "Salary", TxnType.INCOME);
        when(users.require("asha@example.com")).thenReturn(user);
        when(categories.findByIdAndUserId(2L, null)).thenReturn(Optional.of(food));
        when(categories.findByIdAndUserId(3L, null)).thenReturn(Optional.of(salary));
        when(transactions.save(any(Transaction.class))).thenAnswer(i -> i.getArgument(0));
    }

    private TransactionRequest req(TxnType type, long categoryId, String amount, String ref) {
        return new TransactionRequest(new BigDecimal(amount), type, categoryId, LocalDate.of(2026, 11, 5),
                "Groceries", PaymentMode.UPI, null, ref);
    }

    @Test
    void createsAnExpenseAndReturnsTheBudgetWarning() {
        when(budgets.warningFor(eq(null), any(Category.class), eq(YearMonth.of(2026, 11))))
                .thenReturn("You have used 85% of your Food budget");
        TransactionResponse res = service.create("asha@example.com", req(TxnType.EXPENSE, 2, "450.5", null));
        assertEquals(new BigDecimal("450.50"), res.amount());
        assertEquals("Food", res.category());
        assertEquals("You have used 85% of your Food budget", res.budgetWarning());
    }

    @Test
    void incomeNeverTriggersABudgetWarning() {
        TransactionResponse res = service.create("asha@example.com", req(TxnType.INCOME, 3, "40000", null));
        assertNull(res.budgetWarning());
        verifyNoInteractions(budgets);
    }

    @Test
    void categoryTypeMustMatchTransactionType() {
        ApiException ex = assertThrows(ApiException.class,
                () -> service.create("asha@example.com", req(TxnType.INCOME, 2, "100", null)));
        assertTrue(ex.getMessage().contains("expense"));
        verify(transactions, never()).save(any());
    }

    @Test
    void unknownCategoryIsNotFound() {
        assertThrows(ResourceNotFoundException.class,
                () -> service.create("asha@example.com", req(TxnType.EXPENSE, 99, "100", null)));
    }

    @Test
    void importingTheSameSmsTwiceIsAConflict() {
        when(transactions.existsByUserIdAndSourceRef(null, "abc")).thenReturn(true);
        assertThrows(ConflictException.class,
                () -> service.create("asha@example.com", req(TxnType.EXPENSE, 2, "100", "abc")));
    }

    @Test
    void updateOfAnotherUsersTransactionIsNotFound() {
        when(transactions.findByIdAndUserId(7L, null)).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class,
                () -> service.update("asha@example.com", 7L, req(TxnType.EXPENSE, 2, "100", null)));
    }
}
