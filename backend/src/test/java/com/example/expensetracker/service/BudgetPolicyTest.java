package com.example.expensetracker.service;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

class BudgetPolicyTest {

    @Test
    void percentIsRoundedDown() {
        assertEquals(85, BudgetPolicy.percentUsed(new BigDecimal("850"), new BigDecimal("1000")));
        assertEquals(99, BudgetPolicy.percentUsed(new BigDecimal("999.99"), new BigDecimal("1000")));
        assertEquals(0, BudgetPolicy.percentUsed(new BigDecimal("10"), BigDecimal.ZERO));
    }

    @Test
    void warnsAt80AndAt100() {
        assertNull(BudgetPolicy.warning("Food", 79));
        assertEquals("You have used 80% of your Food budget", BudgetPolicy.warning("Food", 80));
        assertEquals("You have used 85% of your Food budget", BudgetPolicy.warning("Food", 85));
        assertTrue(BudgetPolicy.warning("Food", 100).contains("reached or exceeded"));
        assertTrue(BudgetPolicy.warning("Food", 140).contains("140%"));
    }

    @Test
    void statusMatchesThresholds() {
        assertEquals("OK", BudgetPolicy.status(79));
        assertEquals("WARNING", BudgetPolicy.status(80));
        assertEquals("WARNING", BudgetPolicy.status(99));
        assertEquals("EXCEEDED", BudgetPolicy.status(100));
    }
}
