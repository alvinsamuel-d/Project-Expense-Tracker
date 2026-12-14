package com.example.expensetracker.dto;

import com.example.expensetracker.model.User;

import java.time.Instant;

public record UserResponse(Long id, String name, String email, String role, boolean active, Instant createdAt,
                           boolean totpEnabled, boolean mustChangePin, boolean reminderEnabled) {
    public static UserResponse from(User u) {
        return new UserResponse(u.getId(), u.getName(), u.getEmail(), u.getRole().name(), u.isActive(),
                u.getCreatedAt(), u.isTotpEnabled(), u.isMustChangePin(), u.isReminderEnabled());
    }
}
