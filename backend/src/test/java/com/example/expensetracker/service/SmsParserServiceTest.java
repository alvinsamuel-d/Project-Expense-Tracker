package com.example.expensetracker.service;

import com.example.expensetracker.dto.ParsedTransaction;
import com.example.expensetracker.model.PaymentMode;
import com.example.expensetracker.model.TxnType;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class SmsParserServiceTest {

    private final SmsParserService parser = new SmsParserService();
    private final LocalDate fallback = LocalDate.of(2026, 11, 13);

    private ParsedTransaction ok(String sms) {
        Optional<ParsedTransaction> r = parser.parse(sms, fallback);
        assertTrue(r.isPresent(), "expected a transaction for: " + sms);
        return r.get();
    }

    @Test
    void upiDebitWithVpa() {
        ParsedTransaction t = ok("Rs.450.50 debited from A/c XX1234 on 05-11-26 to VPA swiggy@icici (UPI Ref 123456789012). -HDFC Bank");
        assertEquals(0, new BigDecimal("450.50").compareTo(t.amount()));
        assertEquals(TxnType.EXPENSE, t.type());
        assertEquals(LocalDate.of(2026, 11, 5), t.date());
        assertEquals("Swiggy", t.merchant());
        assertEquals(PaymentMode.UPI, t.paymentMode());
        assertEquals("1234", t.accountHint());
        assertEquals("Food", t.suggestedCategory());
    }

    @Test
    void creditCardSpendIsAnExpenseAndBalanceIsIgnored() {
        ParsedTransaction t = ok("INR 1,250.00 spent on HDFC Bank Credit Card XX4321 at AMAZON on 05-Nov-2026. Avl limit INR 45,000");
        assertEquals(TxnType.EXPENSE, t.type());
        assertEquals(0, new BigDecimal("1250.00").compareTo(t.amount()));
        assertEquals("Amazon", t.merchant());
        assertEquals(PaymentMode.CARD, t.paymentMode());
        assertEquals("Shopping", t.suggestedCategory());
    }

    @Test
    void salaryCreditIsIncome() {
        ParsedTransaction t = ok("Your a/c no. XXXXXX1234 is credited by Rs 40000.00 on 01-11-2026 by salary");
        assertEquals(TxnType.INCOME, t.type());
        assertEquals("Salary", t.suggestedCategory());
        assertEquals(LocalDate.of(2026, 11, 1), t.date());
    }

    @Test
    void atmWithdrawalIsCash() {
        ParsedTransaction t = ok("Rs 2000 withdrawn from ATM at T Nagar on 10-11-2026. Avl Bal Rs 15,000");
        assertEquals(0, new BigDecimal("2000").compareTo(t.amount()));
        assertEquals(PaymentMode.CASH, t.paymentMode());
    }

    @Test
    void missingDateFallsBackToTheGivenDay() {
        ParsedTransaction t = ok("Rs.99 debited from A/c XX1234 to VPA chai@okaxis");
        assertEquals(fallback, t.date());
    }

    @Test
    void notTransactionsAreRejected() {
        assertTrue(parser.parse("Your OTP is 123456 for txn of Rs 500 at Amazon", fallback).isEmpty());
        assertTrue(parser.parse("Get 20% off on Amazon! Offer ends 30-11-2026", fallback).isEmpty());
        assertTrue(parser.parse("Avl Bal Rs 10,000 as on 10-11-2026", fallback).isEmpty());
        assertTrue(parser.parse("   ", fallback).isEmpty());
        assertTrue(parser.parse(null, fallback).isEmpty());
    }

    @Test
    void sameMessageGivesSameFingerprint() {
        String a = "Rs.10 debited from A/c XX1 on 01-11-26 to VPA a@b";
        assertEquals(ok(a).sourceRef(), ok("  " + a + "  ").sourceRef());
    }
}
