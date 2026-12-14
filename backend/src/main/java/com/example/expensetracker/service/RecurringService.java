package com.example.expensetracker.service;

import com.example.expensetracker.dto.FeatureDtos.RecurringRequest;
import com.example.expensetracker.dto.FeatureDtos.RecurringResponse;
import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.exception.ResourceNotFoundException;
import com.example.expensetracker.model.*;
import com.example.expensetracker.repository.*;
import com.example.expensetracker.util.RecurrenceMath;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Locale;

@Service
public class RecurringService {

    private static final int MAX_CATCH_UP = 400;

    private final RecurringRuleRepository rules;
    private final CategoryRepository categories;
    private final AccountRepository accounts;
    private final TransactionRepository transactions;
    private final UserLookup users;

    public RecurringService(RecurringRuleRepository rules, CategoryRepository categories, AccountRepository accounts,
                            TransactionRepository transactions, UserLookup users) {
        this.rules = rules;
        this.categories = categories;
        this.accounts = accounts;
        this.transactions = transactions;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public List<RecurringResponse> list(String email) {
        User u = users.require(email);
        return rules.findByUserIdOrderByNextDateAsc(u.getId()).stream().map(RecurringResponse::from).toList();
    }

    /** Active rules whose next date falls within the next {@code days} days (or is already overdue). */
    @Transactional(readOnly = true)
    public List<RecurringResponse> upcoming(String email, int days) {
        User u = users.require(email);
        LocalDate limit = LocalDate.now().plusDays(Math.min(Math.max(days, 1), 60));
        return rules.findByUserIdOrderByNextDateAsc(u.getId()).stream()
                .filter(r -> r.isActive() && !r.getNextDate().isAfter(limit))
                .map(RecurringResponse::from).toList();
    }

    @Transactional
    public RecurringResponse create(String email, RecurringRequest req) {
        User u = users.require(email);
        RecurringRule r = new RecurringRule();
        r.setUser(u);
        fill(r, u, req);
        r.setNextDate(req.startDate());
        r.setAnchorDay(req.startDate().getDayOfMonth());
        return RecurringResponse.from(rules.save(r));
    }

    @Transactional
    public RecurringResponse update(String email, Long id, RecurringRequest req) {
        User u = users.require(email);
        RecurringRule r = rules.findByIdAndUserId(id, u.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Recurring item not found"));
        fill(r, u, req);
        if (!req.startDate().equals(r.getNextDate())) {
            r.setNextDate(req.startDate());
            r.setAnchorDay(req.startDate().getDayOfMonth());
        }
        return RecurringResponse.from(rules.save(r));
    }

    @Transactional
    public RecurringResponse setActive(String email, Long id, boolean active) {
        User u = users.require(email);
        RecurringRule r = rules.findByIdAndUserId(id, u.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Recurring item not found"));
        r.setActive(active);
        return RecurringResponse.from(rules.save(r));
    }

    @Transactional
    public void delete(String email, Long id) {
        User u = users.require(email);
        RecurringRule r = rules.findByIdAndUserId(id, u.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Recurring item not found"));
        rules.delete(r);
    }

    /** Creates every transaction that is due for this user. Returns how many were created. */
    @Transactional
    public int runForUser(String email) {
        User u = users.require(email);
        int created = 0;
        for (RecurringRule r : rules.findByUserIdAndActiveTrueAndNextDateLessThanEqual(u.getId(), LocalDate.now())) {
            created += catchUp(r);
        }
        return created;
    }

    /** Used by the scheduler: one rule per transaction so one bad rule cannot block the others. */
    @Transactional
    public int runRule(Long ruleId) {
        return rules.findById(ruleId).filter(RecurringRule::isActive).map(this::catchUp).orElse(0);
    }

    private int catchUp(RecurringRule r) {
        LocalDate today = LocalDate.now();
        int created = 0;
        int guard = 0;
        while (r.isActive() && !r.getNextDate().isAfter(today) && guard++ < MAX_CATCH_UP) {
            if (r.getEndDate() != null && r.getNextDate().isAfter(r.getEndDate())) {
                r.setActive(false);
                break;
            }
            String ref = "rec:" + r.getId() + ":" + r.getNextDate();
            if (!transactions.existsByUserIdAndSourceRef(r.getUser().getId(), ref)) {
                Transaction t = new Transaction();
                t.setUser(r.getUser());
                t.setCategory(r.getCategory());
                t.setAccount(r.getAccount());
                t.setAmount(r.getAmount());
                t.setType(r.getType());
                t.setTxnDate(r.getNextDate());
                t.setNote(r.getNote());
                t.setPaymentMode(r.getPaymentMode());
                t.setSource(TxnSource.RECURRING);
                t.setSourceRef(ref);
                transactions.save(t);
                created++;
            }
            r.setNextDate(RecurrenceMath.next(r.getNextDate(), r.getFrequency(), r.getAnchorDay()));
        }
        if (r.getEndDate() != null && r.getNextDate().isAfter(r.getEndDate())) {
            r.setActive(false);
        }
        rules.save(r);
        return created;
    }

    private void fill(RecurringRule r, User u, RecurringRequest req) {
        Category c = categories.findByIdAndUserId(req.categoryId(), u.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
        if (c.getType() != req.type()) {
            throw ApiException.badRequest("Category '" + c.getName() + "' is for "
                    + c.getType().name().toLowerCase(Locale.ROOT) + " transactions");
        }
        if (req.endDate() != null && req.endDate().isBefore(req.startDate())) {
            throw ApiException.badRequest("End date must not be before the start date");
        }
        r.setCategory(c);
        r.setAccount(req.accountId() == null ? null : accounts.findByIdAndUserId(req.accountId(), u.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Account not found")));
        r.setAmount(req.amount());
        r.setType(req.type());
        r.setFrequency(req.frequency());
        r.setEndDate(req.endDate());
        String note = req.note();
        r.setNote(note == null || note.isBlank() ? null : note.trim());
        r.setPaymentMode(req.paymentMode() != null ? req.paymentMode() : PaymentMode.OTHER);
        r.setActive(true);
    }
}
