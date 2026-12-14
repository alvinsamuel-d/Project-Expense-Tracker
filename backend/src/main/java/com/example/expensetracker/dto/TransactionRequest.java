package com.example.expensetracker.dto;

import com.example.expensetracker.model.PaymentMode;
import com.example.expensetracker.model.TxnSource;
import com.example.expensetracker.model.TxnType;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;

public record TransactionRequest(
        @NotNull(message = "Amount is required")
        @DecimalMin(value = "0.01", message = "Amount must be greater than 0")
        @DecimalMax(value = "9999999999.99", message = "Amount is too large")
        @Digits(integer = 10, fraction = 2, message = "Amount can have at most 2 decimal places") BigDecimal amount,
        @NotNull(message = "Type is required") TxnType type,
        @NotNull(message = "Category is required") Long categoryId,
        @NotNull(message = "Date is required") LocalDate txnDate,
        @Size(max = 255, message = "Note can be at most 255 characters") String note,
        PaymentMode paymentMode,
        TxnSource source,
        @Size(max = 64) String sourceRef,
        Long accountId,
        @Size(min = 3, max = 3, message = "Currency must be a 3-letter code") String currency,
        @DecimalMin(value = "0.000001", message = "Exchange rate must be greater than 0")
        @Digits(integer = 8, fraction = 6, message = "Exchange rate has too many digits") BigDecimal fxRate) {

    /** Plain rupee transaction without account or currency. */
    public TransactionRequest(BigDecimal amount, TxnType type, Long categoryId, LocalDate txnDate, String note,
                              PaymentMode paymentMode, TxnSource source, String sourceRef) {
        this(amount, type, categoryId, txnDate, note, paymentMode, source, sourceRef, null, null, null);
    }
}
