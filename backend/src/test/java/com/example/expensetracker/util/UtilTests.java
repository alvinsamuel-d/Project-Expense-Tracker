package com.example.expensetracker.util;

import com.example.expensetracker.model.Frequency;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class UtilTests {

    @Test
    void monthlyRuleKeepsAnchorDayAcrossShortMonths() {
        LocalDate d = LocalDate.of(2026, 1, 31);
        d = RecurrenceMath.next(d, Frequency.MONTHLY, 31);
        assertEquals(LocalDate.of(2026, 2, 28), d);
        d = RecurrenceMath.next(d, Frequency.MONTHLY, 31);
        assertEquals(LocalDate.of(2026, 3, 31), d);
    }

    @Test
    void weeklyAndYearly() {
        assertEquals(LocalDate.of(2026, 11, 8), RecurrenceMath.next(LocalDate.of(2026, 11, 1), Frequency.WEEKLY, 1));
        assertEquals(LocalDate.of(2025, 2, 28), RecurrenceMath.next(LocalDate.of(2024, 2, 29), Frequency.YEARLY, 29));
    }

    @Test
    void tagsAreExtractedLowerCaseWithoutDuplicates() {
        assertEquals(List.of("trip", "office"), TagUtil.extract("Lunch #Trip with team #office #trip"));
        assertTrue(TagUtil.extract("no tags here, mail a#b").isEmpty());
        assertTrue(TagUtil.hasTag("cab #Trip", "#trip"));
        assertFalse(TagUtil.hasTag("cab #trips", "trip"));
    }

    @Test
    void equalSplitAddsUpExactly() {
        List<BigDecimal> shares = SplitMath.equalSplit(new BigDecimal("100.00"), 3);
        assertEquals(new BigDecimal("33.34"), shares.get(0));
        assertEquals(new BigDecimal("33.33"), shares.get(1));
        assertEquals(new BigDecimal("100.00"), shares.stream().reduce(BigDecimal.ZERO, BigDecimal::add));
    }

    @Test
    void settleUpProducesFewPayments() {
        List<SplitMath.Transfer> t = SplitMath.settleUp(Map.of(
                1L, new BigDecimal("60.00"), 2L, new BigDecimal("-40.00"), 3L, new BigDecimal("-20.00")));
        assertEquals(2, t.size());
        assertEquals(new BigDecimal("60.00"), t.stream().map(SplitMath.Transfer::amount).reduce(BigDecimal.ZERO, BigDecimal::add));
        assertTrue(t.stream().allMatch(x -> x.to().equals(1L)));
    }
}
