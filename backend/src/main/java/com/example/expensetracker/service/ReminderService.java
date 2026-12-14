package com.example.expensetracker.service;

import com.example.expensetracker.dto.FeatureDtos.ReminderStatus;
import com.example.expensetracker.model.Role;
import com.example.expensetracker.model.User;
import com.example.expensetracker.repository.AccountRepository;
import com.example.expensetracker.repository.BudgetRepository;
import com.example.expensetracker.repository.TransactionRepository;
import com.example.expensetracker.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.Month;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Monthly reminders to update the budget and account balances.
 * On the 1st of every month each user gets a check-in. From the 4th, anyone who still has no budget for the month, or
 * has recorded nothing for a week, gets a nudge (at most one email every 7 days).
 */
@Service
public class ReminderService {

    private static final Logger log = LoggerFactory.getLogger(ReminderService.class);

    private final UserRepository users;
    private final BudgetRepository budgets;
    private final TransactionRepository transactions;
    private final AccountRepository accounts;
    private final MailService mail;
    private final UserLookup lookup;
    private final String frontendUrl;
    private final ZoneId zone;

    public ReminderService(UserRepository users, BudgetRepository budgets, TransactionRepository transactions,
                           AccountRepository accounts, MailService mail, UserLookup lookup,
                           @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl,
                           @Value("${app.reminders.zone:Asia/Kolkata}") String zone) {
        this.users = users;
        this.budgets = budgets;
        this.transactions = transactions;
        this.accounts = accounts;
        this.mail = mail;
        this.lookup = lookup;
        this.frontendUrl = frontendUrl;
        this.zone = ZoneId.of(zone);
    }

    @Transactional(readOnly = true)
    public ReminderStatus status(String email) {
        User u = lookup.require(email);
        return evaluate(u, LocalDate.now(zone));
    }

    @Transactional
    public ReminderStatus setEnabled(String email, boolean enabled) {
        User u = lookup.require(email);
        u.setReminderEnabled(enabled);
        users.save(u);
        return evaluate(u, LocalDate.now(zone));
    }

    /** Sends a reminder to the signed-in user now, whatever the schedule says (to check that email works). */
    @Transactional
    public void sendTest(String email) {
        User u = lookup.require(email);
        ReminderStatus s = evaluate(u, LocalDate.now(zone));
        List<String> items = new ArrayList<>(s.todo());
        if (items.isEmpty()) {
            items.add("Everything looks up to date. This is a test reminder.");
        }
        mail.sendReminder(u.getEmail(), u.getName(), "Test: Expense Tracker reminder", items, frontendUrl);
    }

    /** Called once a day. Returns how many emails were sent. */
    @Transactional
    public int runDaily() {
        LocalDate today = LocalDate.now(zone);
        Instant now = Instant.now();
        int sent = 0;
        for (User u : users.findAll()) {
            if (!u.isActive() || !u.isReminderEnabled() || u.getRole() == Role.ADMIN || isDemo(u)) {
                continue;
            }
            try {
                if (!due(u, today, now)) {
                    continue;
                }
                ReminderStatus s = evaluate(u, today);
                String monthName = Month.of(today.getMonthValue()).getDisplayName(TextStyle.FULL, Locale.ENGLISH);
                String subject = today.getDayOfMonth() == 1
                        ? "New month: update your budget and balances"
                        : "Reminder: your " + monthName + " details are not filled in yet";
                mail.sendReminder(u.getEmail(), u.getName(), subject, s.todo(), frontendUrl);
                u.setLastReminderAt(now);
                users.save(u);
                sent++;
            } catch (RuntimeException e) {
                log.warn("Reminder for user {} failed: {}", u.getId(), e.toString());
            }
        }
        if (sent > 0) {
            log.info("Reminder emails sent: {}", sent);
        }
        return sent;
    }

    private boolean due(User u, LocalDate today, Instant now) {
        Instant last = u.getLastReminderAt();
        boolean sentToday = last != null && last.atZone(zone).toLocalDate().equals(today);
        if (sentToday) {
            return false;
        }
        if (today.getDayOfMonth() == 1) {
            return true;
        }
        if (today.getDayOfMonth() < 4) {
            return false;
        }
        boolean weekPassed = last == null || ChronoUnit.DAYS.between(last, now) >= 7;
        if (!weekPassed) {
            return false;
        }
        ReminderStatus s = evaluate(u, today);
        return !s.budgetSet() || !s.recentActivity();
    }

    private ReminderStatus evaluate(User u, LocalDate today) {
        String month = YearMonth.from(today).toString();
        boolean budgetSet = budgets.existsByUserIdAndMonth(u.getId(), month);
        boolean recent = transactions.existsByUserIdAndTxnDateGreaterThanEqual(u.getId(), today.minusDays(7));
        String monthName = Month.of(today.getMonthValue()).getDisplayName(TextStyle.FULL, Locale.ENGLISH);
        List<String> todo = new ArrayList<>();
        if (!budgetSet) {
            todo.add("Set your budget for " + monthName + " (Budgets page).");
        } else if (today.getDayOfMonth() == 1) {
            todo.add("Review your " + monthName + " budget (Budgets page).");
        }
        if (!recent) {
            todo.add("Add your recent income and expenses. Nothing was recorded in the last 7 days.");
        }
        if (accounts.existsByUserId(u.getId()) && (today.getDayOfMonth() == 1 || !recent)) {
            todo.add("Update your account balances so your asset graph stays correct (Accounts page).");
        }
        return new ReminderStatus(month, budgetSet, recent, u.isReminderEnabled(), todo);
    }

    private static boolean isDemo(User u) {
        return "demo@expense.app".equalsIgnoreCase(u.getEmail());
    }
}
