package com.example.expensetracker.dto;

import java.math.BigDecimal;

public record TrendPoint(String month, BigDecimal income, BigDecimal expense) { }
