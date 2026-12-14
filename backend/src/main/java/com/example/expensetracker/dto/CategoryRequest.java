package com.example.expensetracker.dto;

import com.example.expensetracker.model.TxnType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CategoryRequest(
        @NotBlank(message = "Category name is required") @Size(max = 80, message = "Category name is too long") String name,
        @NotNull(message = "Category type is required") TxnType type,
        Long parentId) {

    public CategoryRequest(String name, TxnType type) {
        this(name, type, null);
    }
}
