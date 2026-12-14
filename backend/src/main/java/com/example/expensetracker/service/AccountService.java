package com.example.expensetracker.service;

import com.example.expensetracker.dto.FeatureDtos.*;
import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.exception.ConflictException;
import com.example.expensetracker.exception.ResourceNotFoundException;
import com.example.expensetracker.model.*;
import com.example.expensetracker.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;

@Service
public class AccountService {

    private final AccountRepository accounts;
    private final TransferRepository transfers;
    private final TransactionRepository transactions;
    private final RecurringRuleRepository recurring;
    private final UserLookup users;

    public AccountService(AccountRepository accounts, TransferRepository transfers, TransactionRepository transactions,
                          RecurringRuleRepository recurring, UserLookup users) {
        this.accounts = accounts;
        this.transfers = transfers;
        this.transactions = transactions;
        this.recurring = recurring;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public List<AccountResponse> list(String email) {
        User u = users.require(email);
        Map<Long, BigDecimal> movement = new HashMap<>();
        for (Transaction t : transactions.findByUserIdAndAccountIdIsNotNull(u.getId())) {
            BigDecimal signed = t.getType() == TxnType.INCOME ? t.getAmount() : t.getAmount().negate();
            movement.merge(t.getAccount().getId(), signed, BigDecimal::add);
        }
        for (Transfer t : transfers.findByUserIdOrderByTxnDateDescIdDesc(u.getId())) {
            movement.merge(t.getFromAccount().getId(), t.getAmount().negate(), BigDecimal::add);
            movement.merge(t.getToAccount().getId(), t.getAmount(), BigDecimal::add);
        }
        List<AccountResponse> out = new ArrayList<>();
        for (Account a : accounts.findByUserIdOrderByNameAsc(u.getId())) {
            out.add(toResponse(a, a.getOpeningBalance().add(movement.getOrDefault(a.getId(), BigDecimal.ZERO))));
        }
        return out;
    }

    @Transactional
    public AccountResponse create(String email, AccountRequest req) {
        User u = users.require(email);
        String name = req.name().trim();
        if (accounts.existsByUserIdAndNameIgnoreCase(u.getId(), name)) {
            throw new ConflictException("You already have an account called '" + name + "'");
        }
        Account a = new Account();
        a.setUser(u);
        fill(a, req, name);
        accounts.save(a);
        return find(email, a.getId());
    }

    @Transactional
    public AccountResponse update(String email, Long id, AccountRequest req) {
        User u = users.require(email);
        Account a = accounts.findByIdAndUserId(id, u.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Account not found"));
        String name = req.name().trim();
        if (!a.getName().equalsIgnoreCase(name) && accounts.existsByUserIdAndNameIgnoreCase(u.getId(), name)) {
            throw new ConflictException("You already have an account called '" + name + "'");
        }
        fill(a, req, name);
        accounts.save(a);
        return find(email, id);
    }

    @Transactional
    public void delete(String email, Long id) {
        User u = users.require(email);
        Account a = accounts.findByIdAndUserId(id, u.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Account not found"));
        if (transactions.existsByAccountId(id) || transfers.existsByFromAccountIdOrToAccountId(id, id)
                || recurring.existsByAccountId(id)) {
            throw new ConflictException("This account has transactions, transfers or recurring items. Remove or move them first");
        }
        accounts.delete(a);
    }

    @Transactional(readOnly = true)
    public List<TransferResponse> listTransfers(String email) {
        User u = users.require(email);
        return transfers.findByUserIdOrderByTxnDateDescIdDesc(u.getId()).stream().map(TransferResponse::from).toList();
    }

    @Transactional
    public TransferResponse transfer(String email, TransferRequest req) {
        User u = users.require(email);
        if (req.fromAccountId().equals(req.toAccountId())) {
            throw ApiException.badRequest("Choose two different accounts");
        }
        Transfer t = new Transfer();
        t.setUser(u);
        t.setFromAccount(accounts.findByIdAndUserId(req.fromAccountId(), u.getId())
                .orElseThrow(() -> new ResourceNotFoundException("From account not found")));
        t.setToAccount(accounts.findByIdAndUserId(req.toAccountId(), u.getId())
                .orElseThrow(() -> new ResourceNotFoundException("To account not found")));
        t.setAmount(req.amount());
        t.setTxnDate(req.txnDate());
        t.setNote(req.note() == null || req.note().isBlank() ? null : req.note().trim());
        return TransferResponse.from(transfers.save(t));
    }

    @Transactional
    public void deleteTransfer(String email, Long id) {
        User u = users.require(email);
        Transfer t = transfers.findByIdAndUserId(id, u.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Transfer not found"));
        transfers.delete(t);
    }

    /**
     * Assets, liabilities and net worth at the end of each of the last {@code months} months (the current month ends today).
     * Opening balances are treated as present from the start, since the app does not record when an account was opened.
     */
    @Transactional(readOnly = true)
    public List<AssetPoint> history(String email, int months) {
        User u = users.require(email);
        int n = Math.min(Math.max(months, 1), 36);
        List<Account> accs = accounts.findByUserIdOrderByNameAsc(u.getId());
        List<Transaction> txns = transactions.findByUserIdAndAccountIdIsNotNull(u.getId());
        List<Transfer> xfers = transfers.findByUserIdOrderByTxnDateDescIdDesc(u.getId());
        LocalDate today = LocalDate.now();
        List<AssetPoint> out = new ArrayList<>();
        for (int i = n - 1; i >= 0; i--) {
            YearMonth ym = YearMonth.from(today).minusMonths(i);
            LocalDate end = i == 0 ? today : ym.atEndOfMonth();
            Map<Long, BigDecimal> bal = new HashMap<>();
            for (Account a : accs) {
                bal.put(a.getId(), a.getOpeningBalance());
            }
            for (Transaction t : txns) {
                if (!t.getTxnDate().isAfter(end)) {
                    BigDecimal signed = t.getType() == TxnType.INCOME ? t.getAmount() : t.getAmount().negate();
                    bal.merge(t.getAccount().getId(), signed, BigDecimal::add);
                }
            }
            for (Transfer t : xfers) {
                if (!t.getTxnDate().isAfter(end)) {
                    bal.merge(t.getFromAccount().getId(), t.getAmount().negate(), BigDecimal::add);
                    bal.merge(t.getToAccount().getId(), t.getAmount(), BigDecimal::add);
                }
            }
            BigDecimal assets = BigDecimal.ZERO;
            BigDecimal liabilities = BigDecimal.ZERO;
            for (BigDecimal b : bal.values()) {
                if (b.signum() >= 0) {
                    assets = assets.add(b);
                } else {
                    liabilities = liabilities.add(b.negate());
                }
            }
            out.add(new AssetPoint(ym.toString(), assets, liabilities, assets.subtract(liabilities)));
        }
        return out;
    }

    private AccountResponse find(String email, Long id) {
        return list(email).stream().filter(a -> a.id().equals(id)).findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Account not found"));
    }

    private void fill(Account a, AccountRequest req, String name) {
        a.setName(name);
        a.setType(req.type());
        a.setOpeningBalance(req.openingBalance());
        boolean card = req.type() == AccountType.CREDIT_CARD;
        a.setCreditLimit(card ? req.creditLimit() : null);
        a.setDueDay(card ? req.dueDay() : null);
    }

    static AccountResponse toResponse(Account a, BigDecimal balance) {
        BigDecimal due = null;
        LocalDate nextDue = null;
        BigDecimal available = null;
        if (a.getType() == AccountType.CREDIT_CARD) {
            due = balance.signum() < 0 ? balance.negate() : BigDecimal.ZERO;
            if (a.getDueDay() != null) {
                LocalDate today = LocalDate.now();
                YearMonth ym = YearMonth.from(today);
                LocalDate candidate = ym.atDay(Math.min(a.getDueDay(), ym.lengthOfMonth()));
                if (candidate.isBefore(today)) {
                    YearMonth nm = ym.plusMonths(1);
                    candidate = nm.atDay(Math.min(a.getDueDay(), nm.lengthOfMonth()));
                }
                nextDue = candidate;
            }
            if (a.getCreditLimit() != null) {
                available = a.getCreditLimit().subtract(due);
            }
        }
        return new AccountResponse(a.getId(), a.getName(), a.getType(), a.getOpeningBalance(), a.getCreditLimit(),
                a.getDueDay(), balance, due, nextDue, available);
    }
}
