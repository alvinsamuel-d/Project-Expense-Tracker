package com.example.expensetracker.dto;

import jakarta.validation.constraints.*;

import java.math.BigDecimal;

public record BudgetRequest(
        @NotNull(message = "Category is required") Long categoryId,
        @NotBlank(message = "Month is required")
        @Pattern(regexp = "\\d{4}-(0[1-9]|1[0-2])", message = "Month must look like 2026-11") String month,
        @NotNull(message = "Limit is required")
        @DecimalMin(value = "0.01", message = "Limit must be greater than 0")
        @Digits(integer = 10, fraction = 2, message = "Limit can have at most 2 decimal places") BigDecimal limitAmount) { }
