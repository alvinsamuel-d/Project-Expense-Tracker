package com.example.expensetracker.util;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

public final class SplitMath {

    private SplitMath() { }

    /** Splits an amount equally; leftover paise go one by one to the first people so the shares add up exactly. */
    public static List<BigDecimal> equalSplit(BigDecimal total, int people) {
        if (people <= 0) {
            throw new IllegalArgumentException("people must be positive");
        }
        long cents = total.movePointRight(2).setScale(0, RoundingMode.HALF_UP).longValueExact();
        long base = cents / people;
        long extra = cents % people;
        List<BigDecimal> out = new ArrayList<>();
        for (int i = 0; i < people; i++) {
            out.add(BigDecimal.valueOf(base + (i < extra ? 1 : 0), 2));
        }
        return out;
    }

    public record Transfer(Long from, Long to, BigDecimal amount) { }

    /**
     * Turns net balances (positive = is owed money, negative = owes money) into the fewest simple payments.
     * Balances should add up to zero.
     */
    public static List<Transfer> settleUp(Map<Long, BigDecimal> net) {
        List<Map.Entry<Long, BigDecimal>> creditors = new ArrayList<>();
        List<Map.Entry<Long, BigDecimal>> debtors = new ArrayList<>();
        for (Map.Entry<Long, BigDecimal> e : new TreeMap<>(net).entrySet()) {
            int s = e.getValue().signum();
            if (s > 0) {
                creditors.add(new AbstractMap.SimpleEntry<>(e.getKey(), e.getValue()));
            } else if (s < 0) {
                debtors.add(new AbstractMap.SimpleEntry<>(e.getKey(), e.getValue().negate()));
            }
        }
        creditors.sort((a, b) -> b.getValue().compareTo(a.getValue()));
        debtors.sort((a, b) -> b.getValue().compareTo(a.getValue()));
        List<Transfer> out = new ArrayList<>();
        int i = 0;
        int j = 0;
        while (i < debtors.size() && j < creditors.size()) {
            Map.Entry<Long, BigDecimal> d = debtors.get(i);
            Map.Entry<Long, BigDecimal> c = creditors.get(j);
            BigDecimal pay = d.getValue().min(c.getValue());
            out.add(new Transfer(d.getKey(), c.getKey(), pay));
            d.setValue(d.getValue().subtract(pay));
            c.setValue(c.getValue().subtract(pay));
            if (d.getValue().signum() == 0) {
                i++;
            }
            if (c.getValue().signum() == 0) {
                j++;
            }
        }
        return out;
    }
}
