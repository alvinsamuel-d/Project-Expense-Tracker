package com.example.expensetracker.dto;

import java.math.BigDecimal;

public record CategoryTotal(Long categoryId, String category, BigDecimal total, int percent) { }
