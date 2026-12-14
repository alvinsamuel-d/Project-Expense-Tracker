package com.example.expensetracker.service;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** Pure budget maths shared by the budget list and the warning shown when an expense is saved. */
public final class BudgetPolicy {

    public static final int WARN_AT = 80;
    public static final int EXCEEDED_AT = 100;

    private BudgetPolicy() { }

    /** Whole percent of the limit already used (rounded down). */
    public static int percentUsed(BigDecimal spent, BigDecimal limit) {
        if (limit == null || limit.signum() <= 0) {
            return 0;
        }
        return spent.multiply(BigDecimal.valueOf(100)).divide(limit, 0, RoundingMode.DOWN).intValue();
    }

    public static String status(int percent) {
        if (percent >= EXCEEDED_AT) {
            return "EXCEEDED";
        }
        return percent >= WARN_AT ? "WARNING" : "OK";
    }

    /** The alert text for FR-7, or null when spending is below 80% of the budget. */
    public static String warning(String categoryName, int percent) {
        if (percent >= EXCEEDED_AT) {
            return "You have reached or exceeded your " + categoryName + " budget (" + percent + "% used)";
        }
        if (percent >= WARN_AT) {
            return "You have used " + percent + "% of your " + categoryName + " budget";
        }
        return null;
    }
}
