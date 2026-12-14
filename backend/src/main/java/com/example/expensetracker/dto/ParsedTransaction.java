package com.example.expensetracker.dto;

import com.example.expensetracker.model.PaymentMode;
import com.example.expensetracker.model.TxnType;

import java.math.BigDecimal;
import java.time.LocalDate;

/** The result of reading one SMS. Nothing is saved until the user confirms it. */
public record ParsedTransaction(
        BigDecimal amount, TxnType type, LocalDate date, String merchant, PaymentMode paymentMode,
        String accountHint, String suggestedCategory, String note, String sourceRef, boolean duplicate) {

    public ParsedTransaction withDuplicate(boolean value) {
        return new ParsedTransaction(amount, type, date, merchant, paymentMode, accountHint,
                suggestedCategory, note, sourceRef, value);
    }

    public ParsedTransaction withSuggestedCategory(String category) {
        return new ParsedTransaction(amount, type, date, merchant, paymentMode, accountHint,
                category, note, sourceRef, duplicate);
    }
}
