package com.example.expensetracker.service;

import com.example.expensetracker.model.Role;
import com.example.expensetracker.model.User;
import com.example.expensetracker.repository.AccountRepository;
import com.example.expensetracker.repository.BudgetRepository;
import com.example.expensetracker.repository.TransactionRepository;
import com.example.expensetracker.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ReminderServiceTest {

    @Mock UserRepository users;
    @Mock BudgetRepository budgets;
    @Mock TransactionRepository transactions;
    @Mock AccountRepository accounts;
    @Mock MailService mail;
    @Mock UserLookup lookup;

    private ReminderService service;
    private User user;

    @BeforeEach
    void setUp() {
        service = new ReminderService(users, budgets, transactions, accounts, mail, lookup, "http://localhost:5173", "UTC");
        user = new User();
        user.setName("Asha");
        user.setEmail("asha@example.com");
        user.setRole(Role.USER);
        when(users.findAll()).thenReturn(List.of(user));
    }

    @Test
    void statusListsWhatIsMissing() {
        when(lookup.require("asha@example.com")).thenReturn(user);
        when(budgets.existsByUserIdAndMonth(any(), anyString())).thenReturn(false);
        when(transactions.existsByUserIdAndTxnDateGreaterThanEqual(any(), any(LocalDate.class))).thenReturn(false);
        var s = service.status("asha@example.com");
        assertFalse(s.budgetSet());
        assertFalse(s.recentActivity());
        assertEquals(2, s.todo().size());
    }

    @Test
    void nothingToSayWhenEverythingIsFilledMidMonth() {
        when(lookup.require("asha@example.com")).thenReturn(user);
        when(budgets.existsByUserIdAndMonth(any(), anyString())).thenReturn(true);
        when(transactions.existsByUserIdAndTxnDateGreaterThanEqual(any(), any(LocalDate.class))).thenReturn(true);
        var s = service.status("asha@example.com");
        if (LocalDate.now(ZoneId.of("UTC")).getDayOfMonth() != 1) {
            assertTrue(s.todo().isEmpty());
        }
    }

    @Test
    void disabledOrAdminUsersAreSkipped() {
        user.setReminderEnabled(false);
        assertEquals(0, service.runDaily());
        user.setReminderEnabled(true);
        user.setRole(Role.ADMIN);
        assertEquals(0, service.runDaily());
        verifyNoInteractions(mail);
    }

    @Test
    void neverSendsTwiceInOneDay() {
        user.setLastReminderAt(Instant.now());
        assertEquals(0, service.runDaily());
        verify(mail, never()).sendReminder(any(), any(), any(), any(), any());
    }
}
