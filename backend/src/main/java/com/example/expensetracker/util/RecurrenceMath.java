package com.example.expensetracker.util;

import com.example.expensetracker.model.Frequency;

import java.time.LocalDate;
import java.time.YearMonth;

public final class RecurrenceMath {

    private RecurrenceMath() { }

    /**
     * The occurrence after {@code current}. Monthly and yearly rules keep their anchor day, clamped to the length
     * of the month (anchor 31: 31 Jan, 28 Feb, 31 Mar).
     */
    public static LocalDate next(LocalDate current, Frequency frequency, int anchorDay) {
        switch (frequency) {
            case WEEKLY:
                return current.plusWeeks(1);
            case MONTHLY: {
                YearMonth ym = YearMonth.from(current).plusMonths(1);
                return ym.atDay(Math.min(anchorDay, ym.lengthOfMonth()));
            }
            case YEARLY: {
                YearMonth ym = YearMonth.from(current).plusYears(1);
                return ym.atDay(Math.min(anchorDay, ym.lengthOfMonth()));
            }
            default:
                throw new IllegalArgumentException("Unknown frequency " + frequency);
        }
    }
}
