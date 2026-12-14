package com.example.expensetracker.service;

import com.example.expensetracker.dto.*;
import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.exception.ConflictException;
import com.example.expensetracker.exception.ResourceNotFoundException;
import com.example.expensetracker.model.*;
import com.example.expensetracker.repository.AccountRepository;
import com.example.expensetracker.repository.CategoryRepository;
import com.example.expensetracker.repository.CategoryRuleRepository;
import com.example.expensetracker.repository.ReceiptRepository;
import com.example.expensetracker.util.TagUtil;
import com.example.expensetracker.repository.TransactionRepository;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;

@Service
public class TransactionService {

    private static final int MAX_PAGE_SIZE = 100;
    static final String BASE_CURRENCY = "INR";
    private static final Sort NEWEST_FIRST = Sort.by(Sort.Order.desc("txnDate"), Sort.Order.desc("id"));

    private final TransactionRepository transactions;
    private final CategoryRepository categories;
    private final BudgetService budgets;
    private final SmsParserService parser;
    private final UserLookup users;
    private final AccountRepository accounts;
    private final CategoryRuleRepository rules;
    private final ReceiptRepository receipts;

    public TransactionService(TransactionRepository transactions, CategoryRepository categories,
                              BudgetService budgets, SmsParserService parser, UserLookup users,
                              AccountRepository accounts, CategoryRuleRepository rules, ReceiptRepository receipts) {
        this.accounts = accounts;
        this.rules = rules;
        this.receipts = receipts;
        this.transactions = transactions;
        this.categories = categories;
        this.budgets = budgets;
        this.parser = parser;
        this.users = users;
    }

    @Transactional
    public TransactionResponse create(String email, TransactionRequest req) {
        User user = users.require(email);
        String ref = blankToNull(req.sourceRef());
        if (ref != null && transactions.existsByUserIdAndSourceRef(user.getId(), ref)) {
            throw new ConflictException("This message was already imported");
        }
        Transaction t = build(user, req, ref);
        t = transactions.save(t);
        return TransactionResponse.from(t, warningFor(user, t));
    }

    @Transactional
    public TransactionResponse update(String email, Long id, TransactionRequest req) {
        User user = users.require(email);
        Transaction t = transactions.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Transaction not found"));
        Category category = requireMatchingCategory(user, req);
        fill(t, category, req, user);
        t = transactions.save(t);
        return TransactionResponse.from(t, warningFor(user, t));
    }

    @Transactional
    public void delete(String email, Long id) {
        User user = users.require(email);
        Transaction t = transactions.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Transaction not found"));
        receipts.deleteByTransactionId(t.getId());
        transactions.delete(t);
    }

    @Transactional(readOnly = true)
    public PageResponse<TransactionResponse> list(String email, TxnType type, Long categoryId, LocalDate from,
                                                  LocalDate to, String q, String tag, int page, int size) {
        User user = users.require(email);
        if (from != null && to != null && from.isAfter(to)) {
            throw ApiException.badRequest("'from' date must not be after 'to' date");
        }
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        Specification<Transaction> spec = filter(user.getId(), type, categoryId, from, to);

        boolean hasTag = tag != null && !tag.isBlank();
        if ((q == null || q.isBlank()) && !hasTag) {
            Page<Transaction> result = transactions.findAll(spec, PageRequest.of(safePage, safeSize, NEWEST_FIRST));
            return new PageResponse<>(result.map(t -> TransactionResponse.from(t, null)).getContent(),
                    result.getNumber(), result.getSize(), result.getTotalElements(), result.getTotalPages());
        }
        // Notes are encrypted in the database, so text search runs on the decrypted rows in memory.
        String needle = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        List<TransactionResponse> matches = transactions.findAll(spec, NEWEST_FIRST).stream()
                .filter(t -> needle.isEmpty() || contains(t.getNote(), needle) || contains(t.getCategory().getName(), needle))
                .filter(t -> !hasTag || TagUtil.hasTag(t.getNote(), tag))
                .map(t -> TransactionResponse.from(t, null))
                .toList();
        int fromIdx = Math.min(safePage * safeSize, matches.size());
        int toIdx = Math.min(fromIdx + safeSize, matches.size());
        int totalPages = (int) Math.ceil(matches.size() / (double) safeSize);
        return new PageResponse<>(matches.subList(fromIdx, toIdx), safePage, safeSize, matches.size(), totalPages);
    }

    /** Reads one SMS and returns what was found, without saving anything. */
    @Transactional(readOnly = true)
    public ParsedTransaction parseOne(String email, SmsMessage msg) {
        User user = users.require(email);
        ParsedTransaction parsed = parser.parse(msg.body(), msg.date())
                .orElseThrow(() -> ApiException.badRequest(
                        "This message does not look like a completed bank, card or UPI transaction"));
        parsed = applyRules(user, parsed, msg.body());
        return parsed.withDuplicate(transactions.existsByUserIdAndSourceRef(user.getId(), parsed.sourceRef()));
    }

    @Transactional(readOnly = true)
    public ParseBatchResponse parseBatch(String email, ParseBatchRequest req) {
        User user = users.require(email);
        List<ParsedTransaction> parsed = new ArrayList<>();
        Map<String, String> bodies = new HashMap<>();
        int unparseable = 0;
        for (SmsMessage m : req.messages()) {
            Optional<ParsedTransaction> p = parser.parse(m.body(), m.date());
            if (p.isPresent()) {
                parsed.add(p.get());
                bodies.putIfAbsent(p.get().sourceRef(), m.body());
            } else {
                unparseable++;
            }
        }
        Set<String> known = new HashSet<>();
        if (!parsed.isEmpty()) {
            known.addAll(transactions.findExistingSourceRefs(user.getId(),
                    parsed.stream().map(ParsedTransaction::sourceRef).toList()));
        }
        List<ParsedTransaction> items = new ArrayList<>();
        Set<String> seenInBatch = new HashSet<>();
        for (ParsedTransaction p : parsed) {
            boolean dup = known.contains(p.sourceRef()) || !seenInBatch.add(p.sourceRef());
            items.add(applyRules(user, p, bodies.getOrDefault(p.sourceRef(), "")).withDuplicate(dup));
        }
        return new ParseBatchResponse(items, unparseable);
    }

    /** Saves the transactions the user confirmed after previewing a bulk SMS import. All or nothing. */
    @Transactional
    public BatchSaveResponse saveBatch(String email, BatchSaveRequest req) {
        User user = users.require(email);
        Set<String> seen = new HashSet<>();
        int saved = 0;
        int skipped = 0;
        for (TransactionRequest r : req.transactions()) {
            String ref = blankToNull(r.sourceRef());
            if (ref != null && (!seen.add(ref) || transactions.existsByUserIdAndSourceRef(user.getId(), ref))) {
                skipped++;
                continue;
            }
            transactions.save(build(user, r, ref));
            saved++;
        }
        return new BatchSaveResponse(saved, skipped);
    }

    // ---- helpers ----

    private Transaction build(User user, TransactionRequest req, String ref) {
        Category category = requireMatchingCategory(user, req);
        Transaction t = new Transaction();
        t.setUser(user);
        t.setSourceRef(ref);
        fill(t, category, req, user);
        if (ref != null && req.source() == null) {
            t.setSource(TxnSource.SMS);
        }
        return t;
    }

    /** A category rule the user taught the app beats the built-in guess. Longest matching keyword wins. */
    private ParsedTransaction applyRules(User user, ParsedTransaction p, String body) {
        String haystack = ((p.merchant() == null ? "" : p.merchant()) + " " + (body == null ? "" : body))
                .toLowerCase(Locale.ROOT);
        CategoryRule best = null;
        for (CategoryRule r : rules.findByUserId(user.getId())) {
            if (r.getCategory().getType() == p.type() && haystack.contains(r.getKeyword())
                    && (best == null || r.getKeyword().length() > best.getKeyword().length())) {
                best = r;
            }
        }
        return best == null ? p : p.withSuggestedCategory(best.getCategory().getName());
    }

    private void fill(Transaction t, Category category, TransactionRequest req, User user) {
        t.setCategory(category);
        String cur = req.currency() == null ? null : req.currency().trim().toUpperCase(Locale.ROOT);
        if (cur == null || cur.isEmpty() || cur.equals(BASE_CURRENCY)) {
            t.setCurrency(null);
            t.setOriginalAmount(null);
            t.setFxRate(null);
            t.setAmount(req.amount().setScale(2, RoundingMode.HALF_UP));
        } else {
            if (!cur.matches("[A-Z]{3}")) {
                throw ApiException.badRequest("Currency must be a 3-letter code such as USD");
            }
            if (req.fxRate() == null || req.fxRate().signum() <= 0) {
                throw ApiException.badRequest("Enter the exchange rate to " + BASE_CURRENCY + " for " + cur);
            }
            t.setCurrency(cur);
            t.setOriginalAmount(req.amount().setScale(2, RoundingMode.HALF_UP));
            t.setFxRate(req.fxRate());
            t.setAmount(req.amount().multiply(req.fxRate()).setScale(2, RoundingMode.HALF_UP));
            if (t.getAmount().signum() <= 0) {
                throw ApiException.badRequest("Converted amount is too small");
            }
        }
        if (req.accountId() != null) {
            t.setAccount(accounts.findByIdAndUserId(req.accountId(), user.getId())
                    .orElseThrow(() -> new ResourceNotFoundException("Account not found")));
        } else {
            t.setAccount(null);
        }
        t.setType(req.type());
        t.setTxnDate(req.txnDate());
        t.setNote(blankToNull(req.note()));
        t.setPaymentMode(req.paymentMode() != null ? req.paymentMode() : PaymentMode.OTHER);
        if (req.source() != null) {
            t.setSource(req.source());
        }
    }

    private Category requireMatchingCategory(User user, TransactionRequest req) {
        Category category = categories.findByIdAndUserId(req.categoryId(), user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
        if (category.getType() != req.type()) {
            throw ApiException.badRequest("Category '" + category.getName() + "' is for "
                    + category.getType().name().toLowerCase(Locale.ROOT) + " transactions");
        }
        return category;
    }

    private String warningFor(User user, Transaction t) {
        if (t.getType() != TxnType.EXPENSE) {
            return null;
        }
        return budgets.warningFor(user.getId(), t.getCategory(), YearMonth.from(t.getTxnDate()));
    }

    private static Specification<Transaction> filter(Long userId, TxnType type, Long categoryId,
                                                     LocalDate from, LocalDate to) {
        return (root, query, cb) -> {
            if (query != null && query.getResultType() != Long.class && query.getResultType() != long.class) {
                root.fetch("category", JoinType.LEFT); // avoids one extra query per row
            }
            List<Predicate> p = new ArrayList<>();
            p.add(cb.equal(root.get("user").get("id"), userId));
            if (type != null) {
                p.add(cb.equal(root.get("type"), type));
            }
            if (categoryId != null) {
                p.add(cb.equal(root.get("category").get("id"), categoryId));
            }
            if (from != null) {
                p.add(cb.greaterThanOrEqualTo(root.get("txnDate"), from));
            }
            if (to != null) {
                p.add(cb.lessThanOrEqualTo(root.get("txnDate"), to));
            }
            return cb.and(p.toArray(new Predicate[0]));
        };
    }

    private static boolean contains(String text, String needleLower) {
        return text != null && text.toLowerCase(Locale.ROOT).contains(needleLower);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
