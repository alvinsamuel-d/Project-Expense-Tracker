package com.example.expensetracker.dto;

import java.math.BigDecimal;

/** status is OK (under 80%), WARNING (80% to 99%) or EXCEEDED (100% or more). */
public record BudgetResponse(Long id, Long categoryId, String category, String month,
                             BigDecimal limitAmount, BigDecimal spent, int percentUsed, String status) { }
