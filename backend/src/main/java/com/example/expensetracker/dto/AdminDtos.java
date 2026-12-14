package com.example.expensetracker.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;

/** Request and response shapes for the admin portal. Admins see counts, never amounts or notes. */
public final class AdminDtos {

    private AdminDtos() { }

    public record AdminStats(long totalUsers, long activeUsers, long blockedUsers, long admins, long newLast30Days,
                             long twoStepUsers, long totalTransactions, long openSessions) { }

    public record AdminUserRow(Long id, String name, String email, String role, boolean active, Instant createdAt,
                               boolean totpEnabled, boolean mustChangePin, boolean locked, int failedAttempts,
                               long transactions, long openSessions) { }

    public record CreateUserRequest(
            @NotBlank(message = "Name is required") @Size(max = 100) String name,
            @NotBlank(message = "Email is required") @Email(message = "Email is not valid") @Size(max = 150) String email,
            String role) { }

    public record CreatedUser(UserResponse user, String temporaryPin) { }
}
