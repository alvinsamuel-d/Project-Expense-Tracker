package com.example.expensetracker.model;

import com.example.expensetracker.crypto.EncryptedStringConverter;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false, unique = true, length = 150)
    private String email;

    /** BCrypt hash of the user's PIN. */
    @Column(name = "password_hash", nullable = false, length = 255)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Role role = Role.USER;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "failed_attempts", nullable = false)
    private int failedAttempts = 0;

    @Column(name = "locked_until")
    private Instant lockedUntil;

    /** True after an admin reset: the user must choose a new PIN before using the app. */
    @Column(name = "must_change_pin", nullable = false)
    private boolean mustChangePin = false;

    @Column(name = "totp_enabled", nullable = false)
    private boolean totpEnabled = false;

    /** Base32 secret of the authenticator app, stored encrypted. */
    @Convert(converter = EncryptedStringConverter.class)
    @Column(name = "totp_secret_enc", length = 300)
    private String totpSecret;

    /** Monthly "update your budget and balances" emails (cloud accounts). */
    @Column(name = "reminder_enabled", nullable = false, columnDefinition = "boolean not null default true")
    private boolean reminderEnabled = true;

    @Column(name = "last_reminder_at")
    private Instant lastReminderAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPasswordHash() { return passwordHash; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }
    public Role getRole() { return role; }
    public void setRole(Role role) { this.role = role; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public int getFailedAttempts() { return failedAttempts; }
    public void setFailedAttempts(int failedAttempts) { this.failedAttempts = failedAttempts; }
    public Instant getLockedUntil() { return lockedUntil; }
    public void setLockedUntil(Instant lockedUntil) { this.lockedUntil = lockedUntil; }
    public boolean isReminderEnabled() { return reminderEnabled; }
    public void setReminderEnabled(boolean reminderEnabled) { this.reminderEnabled = reminderEnabled; }
    public Instant getLastReminderAt() { return lastReminderAt; }
    public void setLastReminderAt(Instant lastReminderAt) { this.lastReminderAt = lastReminderAt; }
    public boolean isMustChangePin() { return mustChangePin; }
    public void setMustChangePin(boolean mustChangePin) { this.mustChangePin = mustChangePin; }
    public boolean isTotpEnabled() { return totpEnabled; }
    public void setTotpEnabled(boolean totpEnabled) { this.totpEnabled = totpEnabled; }
    public String getTotpSecret() { return totpSecret; }
    public void setTotpSecret(String totpSecret) { this.totpSecret = totpSecret; }
    public Instant getCreatedAt() { return createdAt; }
}
