package com.example.expensetracker.service;

import com.example.expensetracker.dto.DataBundle;
import com.example.expensetracker.dto.DataBundle.*;
import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.model.*;
import com.example.expensetracker.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.*;

/** Export everything a user owns as one portable bundle, and import such a bundle (merging, never overwriting). */
@Service
public class DataPortService {

    static final int MAX_ITEMS = 50_000;

    private final CategoryRepository categories;
    private final AccountRepository accounts;
    private final BudgetRepository budgets;
    private final TransactionRepository transactions;
    private final TransferRepository transfers;
    private final RecurringRuleRepository recurring;
    private final GoalRepository goals;
    private final CategoryRuleRepository rules;
    private final UserLookup users;

    public DataPortService(CategoryRepository categories, AccountRepository accounts, BudgetRepository budgets,
                           TransactionRepository transactions, TransferRepository transfers,
                           RecurringRuleRepository recurring, GoalRepository goals, CategoryRuleRepository rules,
                           UserLookup users) {
        this.categories = categories;
        this.accounts = accounts;
        this.budgets = budgets;
        this.transactions = transactions;
        this.transfers = transfers;
        this.recurring = recurring;
        this.goals = goals;
        this.rules = rules;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public DataBundle export(String email) {
        User u = users.require(email);
        Long id = u.getId();
        return new DataBundle(DataBundle.CURRENT_VERSION,
                categories.findByUserIdOrderByNameAsc(id).stream().map(c -> new Cat(c.getName(), c.getType(), c.getParent() != null ? c.getParent().getName() : null)).toList(),
                accounts.findByUserIdOrderByNameAsc(id).stream()
                        .map(a -> new Acc(a.getName(), a.getType(), a.getOpeningBalance(), a.getCreditLimit(), a.getDueDay())).toList(),
                budgets.findByUserId(id).stream()
                        .map(b -> new Bud(b.getCategory().getName(), b.getMonth(), b.getLimitAmount())).toList(),
                transactions.findByUserIdOrderByTxnDateAscIdAsc(id).stream()
                        .map(t -> new Txn(t.getCurrency() != null ? t.getOriginalAmount() : t.getAmount(), t.getType(),
                                t.getCategory().getName(), t.getTxnDate(), t.getNote(), t.getPaymentMode(), t.getSource(),
                                t.getSourceRef(), t.getAccount() != null ? t.getAccount().getName() : null,
                                t.getCurrency(), t.getOriginalAmount(), t.getFxRate())).toList(),
                transfers.findByUserIdOrderByTxnDateDescIdDesc(id).stream()
                        .map(t -> new Xfer(t.getFromAccount().getName(), t.getToAccount().getName(), t.getAmount(),
                                t.getTxnDate(), t.getNote())).toList(),
                recurring.findByUserIdOrderByNextDateAsc(id).stream()
                        .map(r -> new Rec(r.getAmount(), r.getType(), r.getCategory().getName(),
                                r.getAccount() != null ? r.getAccount().getName() : null, r.getFrequency(),
                                r.getNextDate(), r.getAnchorDay(), r.getEndDate(), r.getNote(), r.getPaymentMode(),
                                r.isActive())).toList(),
                goals.findByUserIdOrderByCreatedAtAsc(id).stream()
                        .map(g -> new GoalItem(g.getName(), g.getTargetAmount(), g.getSavedAmount(), g.getTargetDate())).toList(),
                rules.findByUserId(id).stream()
                        .map(r -> new RuleItem(r.getKeyword(), r.getCategory().getName())).toList());
    }

    @Transactional
    public ImportResult importBundle(String email, DataBundle b) {
        User u = users.require(email);
        if (b == null || b.version() != DataBundle.CURRENT_VERSION) {
            throw ApiException.badRequest("This file is not a backup made by this app (or it is from a newer version)");
        }
        int total = size(b.categories()) + size(b.accounts()) + size(b.budgets()) + size(b.transactions())
                + size(b.transfers()) + size(b.recurring()) + size(b.goals()) + size(b.rules());
        if (total > MAX_ITEMS) {
            throw ApiException.badRequest("The file has too many items (limit " + MAX_ITEMS + ")");
        }
        int newCats = 0;
        int newAccs = 0;
        int newBudgets = 0;
        int newTxns = 0;
        int skipped = 0;
        int newTransfers = 0;
        int newRecurring = 0;
        int newGoals = 0;
        int newRules = 0;

        List<Cat> newChildren = new ArrayList<>();
        Map<String, Category> catByKey = new HashMap<>();
        for (Category c : categories.findByUserIdOrderByNameAsc(u.getId())) {
            catByKey.put(catKey(c.getName(), c.getType()), c);
        }
        for (Cat c : nn(b.categories())) {
            if (c.name() == null || c.name().isBlank() || c.type() == null) {
                continue;
            }
            if (resolveCategory(u, catByKey, c.name(), c.type(), false) == null) {
                resolveCategory(u, catByKey, c.name(), c.type(), true);
                newCats++;
                if (c.parent() != null && !c.parent().isBlank()) {
                    newChildren.add(c);
                }
            }
        }
        // second pass, so a parent listed after its child is still found
        for (Cat c : newChildren) {
            Category child = catByKey.get(catKey(c.name(), c.type()));
            Category parent = catByKey.get(catKey(c.parent(), c.type()));
            if (child != null && parent != null && parent.getParent() == null && !parent.getId().equals(child.getId())
                    && child.getParent() == null) {
                child.setParent(parent);
                categories.save(child);
            }
        }

        Map<String, Account> accByName = new HashMap<>();
        for (Account a : accounts.findByUserIdOrderByNameAsc(u.getId())) {
            accByName.put(a.getName().toLowerCase(Locale.ROOT), a);
        }
        for (Acc a : nn(b.accounts())) {
            if (a.name() == null || a.name().isBlank() || a.type() == null || accByName.containsKey(a.name().trim().toLowerCase(Locale.ROOT))) {
                continue;
            }
            Account n = new Account();
            n.setUser(u);
            n.setName(cut(a.name().trim(), 80));
            n.setType(a.type());
            n.setOpeningBalance(a.openingBalance() != null ? a.openingBalance().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO);
            n.setCreditLimit(a.type() == AccountType.CREDIT_CARD ? a.creditLimit() : null);
            n.setDueDay(a.type() == AccountType.CREDIT_CARD && a.dueDay() != null && a.dueDay() >= 1 && a.dueDay() <= 28 ? a.dueDay() : null);
            accByName.put(n.getName().toLowerCase(Locale.ROOT), accounts.save(n));
            newAccs++;
        }

        for (Bud x : nn(b.budgets())) {
            Category c = findCategoryByName(catByKey, x.category(), TxnType.EXPENSE);
            if (c == null || x.limitAmount() == null || x.limitAmount().signum() <= 0 || !validMonth(x.month())) {
                continue;
            }
            if (budgets.findByUserIdAndCategoryIdAndMonth(u.getId(), c.getId(), x.month()).isEmpty()) {
                Budget n = new Budget();
                n.setUser(u);
                n.setCategory(c);
                n.setMonth(x.month());
                n.setLimitAmount(x.limitAmount().setScale(2, RoundingMode.HALF_UP));
                budgets.save(n);
                newBudgets++;
            }
        }

        Set<String> seenRefs = new HashSet<>();
        for (Txn x : nn(b.transactions())) {
            if (x.amount() == null || x.amount().signum() <= 0 || x.type() == null || x.date() == null
                    || x.category() == null || x.category().isBlank()) {
                skipped++;
                continue;
            }
            String ref = x.sourceRef() == null || x.sourceRef().isBlank() ? null : cut(x.sourceRef().trim(), 64);
            if (ref != null && (!seenRefs.add(ref) || transactions.existsByUserIdAndSourceRef(u.getId(), ref))) {
                skipped++;
                continue;
            }
            Category c = resolveCategory(u, catByKey, x.category(), x.type(), true);
            Transaction t = new Transaction();
            t.setUser(u);
            t.setCategory(c);
            t.setType(x.type());
            t.setTxnDate(x.date());
            t.setNote(x.note() == null || x.note().isBlank() ? null : cut(x.note().trim(), 255));
            t.setPaymentMode(x.paymentMode() != null ? x.paymentMode() : PaymentMode.OTHER);
            t.setSource(x.source() != null ? x.source() : TxnSource.MANUAL);
            t.setSourceRef(ref);
            t.setAccount(x.account() == null ? null : accByName.get(x.account().trim().toLowerCase(Locale.ROOT)));
            BigDecimal amount = x.amount().setScale(2, RoundingMode.HALF_UP);
            if (x.currency() != null && !x.currency().isBlank() && !x.currency().equalsIgnoreCase(TransactionService.BASE_CURRENCY)
                    && x.fxRate() != null && x.fxRate().signum() > 0) {
                t.setCurrency(x.currency().trim().toUpperCase(Locale.ROOT));
                t.setOriginalAmount(amount);
                t.setFxRate(x.fxRate());
                amount = amount.multiply(x.fxRate()).setScale(2, RoundingMode.HALF_UP);
            }
            t.setAmount(amount);
            transactions.save(t);
            newTxns++;
        }

        for (Xfer x : nn(b.transfers())) {
            Account from = x.from() == null ? null : accByName.get(x.from().trim().toLowerCase(Locale.ROOT));
            Account to = x.to() == null ? null : accByName.get(x.to().trim().toLowerCase(Locale.ROOT));
            if (from == null || to == null || from == to || x.amount() == null || x.amount().signum() <= 0 || x.date() == null) {
                continue;
            }
            Transfer t = new Transfer();
            t.setUser(u);
            t.setFromAccount(from);
            t.setToAccount(to);
            t.setAmount(x.amount().setScale(2, RoundingMode.HALF_UP));
            t.setTxnDate(x.date());
            t.setNote(x.note() == null || x.note().isBlank() ? null : cut(x.note().trim(), 255));
            transfers.save(t);
            newTransfers++;
        }

        for (Rec x : nn(b.recurring())) {
            if (x.amount() == null || x.amount().signum() <= 0 || x.type() == null || x.frequency() == null
                    || x.nextDate() == null || x.category() == null) {
                continue;
            }
            RecurringRule r = new RecurringRule();
            r.setUser(u);
            r.setCategory(resolveCategory(u, catByKey, x.category(), x.type(), true));
            r.setAccount(x.account() == null ? null : accByName.get(x.account().trim().toLowerCase(Locale.ROOT)));
            r.setAmount(x.amount().setScale(2, RoundingMode.HALF_UP));
            r.setType(x.type());
            r.setFrequency(x.frequency());
            r.setNextDate(x.nextDate());
            r.setAnchorDay(x.anchorDay() >= 1 && x.anchorDay() <= 31 ? x.anchorDay() : x.nextDate().getDayOfMonth());
            r.setEndDate(x.endDate());
            r.setNote(x.note() == null || x.note().isBlank() ? null : cut(x.note().trim(), 255));
            r.setPaymentMode(x.paymentMode() != null ? x.paymentMode() : PaymentMode.OTHER);
            r.setActive(x.active());
            recurring.save(r);
            newRecurring++;
        }

        for (GoalItem x : nn(b.goals())) {
            if (x.name() == null || x.name().isBlank() || x.targetAmount() == null || x.targetAmount().signum() <= 0) {
                continue;
            }
            Goal g = new Goal();
            g.setUser(u);
            g.setName(cut(x.name().trim(), 100));
            g.setTargetAmount(x.targetAmount().setScale(2, RoundingMode.HALF_UP));
            g.setSavedAmount(x.savedAmount() != null && x.savedAmount().signum() >= 0
                    ? x.savedAmount().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO);
            g.setTargetDate(x.targetDate());
            goals.save(g);
            newGoals++;
        }

        for (RuleItem x : nn(b.rules())) {
            if (x.keyword() == null || x.keyword().trim().length() < 2 || x.category() == null) {
                continue;
            }
            String kw = cut(x.keyword().trim().toLowerCase(Locale.ROOT), 80);
            Category c = findCategoryByName(catByKey, x.category(), null);
            if (c == null || rules.findByUserIdAndKeyword(u.getId(), kw).isPresent()) {
                continue;
            }
            CategoryRule r = new CategoryRule();
            r.setUser(u);
            r.setKeyword(kw);
            r.setCategory(c);
            rules.save(r);
            newRules++;
        }
        return new ImportResult(newCats, newAccs, newBudgets, newTxns, skipped, newTransfers, newRecurring, newGoals, newRules);
    }

    private Category resolveCategory(User u, Map<String, Category> map, String name, TxnType type, boolean create) {
        String key = catKey(name, type);
        Category c = map.get(key);
        if (c == null && create) {
            c = categories.save(new Category(u, cut(name.trim(), 80), type));
            map.put(key, c);
        }
        return c;
    }

    private static Category findCategoryByName(Map<String, Category> map, String name, TxnType preferred) {
        if (name == null) {
            return null;
        }
        if (preferred != null) {
            Category c = map.get(catKey(name, preferred));
            if (c != null) {
                return c;
            }
        }
        for (TxnType t : TxnType.values()) {
            Category c = map.get(catKey(name, t));
            if (c != null) {
                return c;
            }
        }
        return null;
    }

    private static String catKey(String name, TxnType type) {
        return type.name() + ":" + name.trim().toLowerCase(Locale.ROOT);
    }

    private static boolean validMonth(String m) {
        try {
            YearMonth.parse(m);
            return true;
        } catch (DateTimeParseException | NullPointerException e) {
            return false;
        }
    }

    private static <T> List<T> nn(List<T> l) { return l == null ? List.of() : l; }

    private static int size(List<?> l) { return l == null ? 0 : l.size(); }

    private static String cut(String s, int max) { return s.length() <= max ? s : s.substring(0, max); }
}
