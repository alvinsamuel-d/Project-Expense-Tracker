package com.example.expensetracker.dto;

import com.example.expensetracker.model.Category;
import com.example.expensetracker.model.TxnType;

public record CategoryResponse(Long id, String name, TxnType type, Long parentId) {
    public static CategoryResponse from(Category c) {
        return new CategoryResponse(c.getId(), c.getName(), c.getType(), c.getParent() != null ? c.getParent().getId() : null);
    }
}
