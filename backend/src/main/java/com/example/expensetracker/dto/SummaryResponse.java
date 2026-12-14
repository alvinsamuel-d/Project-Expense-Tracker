package com.example.expensetracker.dto;

import java.math.BigDecimal;

public record SummaryResponse(String month, BigDecimal totalIncome, BigDecimal totalExpense, BigDecimal balance) { }
