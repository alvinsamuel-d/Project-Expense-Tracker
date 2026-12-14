package com.example.expensetracker.dto;

import com.example.expensetracker.model.PaymentMode;
import com.example.expensetracker.model.Transaction;
import com.example.expensetracker.model.TxnSource;
import com.example.expensetracker.model.TxnType;
import com.example.expensetracker.util.TagUtil;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record TransactionResponse(
        Long id, BigDecimal amount, TxnType type, Long categoryId, String category,
        LocalDate txnDate, String note, PaymentMode paymentMode, TxnSource source, String budgetWarning,
        Long accountId, String accountName, boolean hasReceipt, String currency, BigDecimal originalAmount,
        BigDecimal fxRate, List<String> tags) {

    public static TransactionResponse from(Transaction t, String budgetWarning) {
        return new TransactionResponse(t.getId(), t.getAmount(), t.getType(), t.getCategory().getId(),
                t.getCategory().getName(), t.getTxnDate(), t.getNote(), t.getPaymentMode(), t.getSource(), budgetWarning,
                t.getAccount() != null ? t.getAccount().getId() : null,
                t.getAccount() != null ? t.getAccount().getName() : null,
                t.isHasReceipt(), t.getCurrency(), t.getOriginalAmount(), t.getFxRate(), TagUtil.extract(t.getNote()));
    }
}
