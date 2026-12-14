package com.example.expensetracker.config;

import com.example.expensetracker.dto.*;
import com.example.expensetracker.model.*;
import com.example.expensetracker.repository.CategoryRepository;
import com.example.expensetracker.repository.UserRepository;
import com.example.expensetracker.service.BudgetService;
import com.example.expensetracker.service.CategoryService;
import com.example.expensetracker.service.TransactionService;
import com.example.expensetracker.service.AuthService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Start-up data:
 *  - the first admin, when ADMIN_EMAIL and ADMIN_PIN are set (works in production too);
 *  - the demo user with sample data, only when app.seed.demo-enabled=true (dev profile).
 */
@Component
public class DataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);
    public static final String DEMO_EMAIL = "demo@expense.app";
    public static final String DEMO_PIN = "1234";

    private final UserRepository users;
    private final CategoryRepository categoryRepo;
    private final PasswordEncoder encoder;
    private final AuthService auth;
    private final CategoryService categories;
    private final TransactionService transactions;
    private final BudgetService budgets;
    private final String adminEmail;
    private final String adminPin;
    private final boolean demoEnabled;

    public DataSeeder(UserRepository users, PasswordEncoder encoder, AuthService auth, CategoryService categories,
                      TransactionService transactions, BudgetService budgets, CategoryRepository categoryRepo,
                      @Value("${app.bootstrap.admin-email:}") String adminEmail,
                      @Value("${app.bootstrap.admin-pin:}") String adminPin,
                      @Value("${app.seed.demo-enabled:false}") boolean demoEnabled) {
        this.users = users;
        this.categoryRepo = categoryRepo;
        this.encoder = encoder;
        this.auth = auth;
        this.categories = categories;
        this.transactions = transactions;
        this.budgets = budgets;
        this.adminEmail = adminEmail.trim().toLowerCase();
        this.adminPin = adminPin.trim();
        this.demoEnabled = demoEnabled;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!adminEmail.isEmpty() && !adminPin.isEmpty() && !users.existsByEmail(adminEmail)) {
            if (!adminPin.matches("\\d{4,8}")) {
                throw new IllegalStateException("ADMIN_PIN must be 4 to 8 digits");
            }
            User admin = new User();
            admin.setName("Administrator");
            admin.setEmail(adminEmail);
            admin.setPasswordHash(encoder.encode(adminPin));
            admin.setRole(Role.ADMIN);
            admin = users.save(admin);
            categories.createDefaults(admin);
            log.info("Created admin account {}", adminEmail);
        }
        // Repair: any account without categories (for example an admin created by an older version) gets the defaults.
        for (User u : users.findAll()) {
            if (categoryRepo.findByUserIdOrderByNameAsc(u.getId()).isEmpty()) {
                categories.createDefaults(u);
                log.info("Added default categories for {}", u.getEmail());
            }
        }
        if (demoEnabled && !users.existsByEmail(DEMO_EMAIL)) {
            seedDemo();
            log.info("Created demo user {} (PIN {}) with sample data", DEMO_EMAIL, DEMO_PIN);
        }
    }

    private record Sample(String category, String amount, int day, PaymentMode mode, String note) { }

    private static final Sample[] EXPENSES = {
            new Sample("Rent", "12000.00", 5, PaymentMode.BANK, "House rent"),
            new Sample("Food", "450.50", 3, PaymentMode.UPI, "Groceries"),
            new Sample("Food", "320.00", 8, PaymentMode.CARD, "Dinner out"),
            new Sample("Food", "180.00", 11, PaymentMode.CASH, "Tea and snacks"),
            new Sample("Travel", "250.00", 6, PaymentMode.UPI, "Cab to office"),
            new Sample("Travel", "1800.00", 12, PaymentMode.CARD, "Fuel"),
            new Sample("Shopping", "2499.00", 10, PaymentMode.CARD, "Shoes"),
            new Sample("Bills", "899.00", 7, PaymentMode.UPI, "Mobile recharge"),
            new Sample("Bills", "1450.00", 9, PaymentMode.BANK, "Electricity bill"),
            new Sample("Entertainment", "649.00", 13, PaymentMode.CARD, "Streaming and a movie"),
            new Sample("Health", "540.00", 4, PaymentMode.CASH, "Pharmacy"),
    };

    private void seedDemo() {
        auth.register(new RegisterRequest("Demo User", DEMO_EMAIL, DEMO_PIN));
        Map<String, Long> cat = categories.list(DEMO_EMAIL).stream()
                .collect(Collectors.toMap(CategoryResponse::name, CategoryResponse::id));
        LocalDate today = LocalDate.now();
        for (int back = 2; back >= 0; back--) {
            YearMonth ym = YearMonth.from(today).minusMonths(back);
            addTxn(cat.get("Salary"), "40000.00", TxnType.INCOME, ym.atDay(1), PaymentMode.BANK, "Monthly salary", today);
            for (Sample s : EXPENSES) {
                addTxn(cat.get(s.category()), s.amount(), TxnType.EXPENSE,
                        ym.atDay(Math.min(s.day(), ym.lengthOfMonth())), s.mode(), s.note(), today);
            }
        }
        String month = YearMonth.from(today).toString();
        budgets.upsert(DEMO_EMAIL, new BudgetRequest(cat.get("Food"), month, new BigDecimal("1100")));
        budgets.upsert(DEMO_EMAIL, new BudgetRequest(cat.get("Travel"), month, new BigDecimal("5000")));
        budgets.upsert(DEMO_EMAIL, new BudgetRequest(cat.get("Shopping"), month, new BigDecimal("2500")));
    }

    private void addTxn(Long categoryId, String amount, TxnType type, LocalDate date, PaymentMode mode,
                        String note, LocalDate today) {
        if (date.isAfter(today)) {
            return; // no sample entries in the future
        }
        transactions.create(DEMO_EMAIL, new TransactionRequest(new BigDecimal(amount), type, categoryId, date,
                note, mode, TxnSource.MANUAL, null));
    }
}
