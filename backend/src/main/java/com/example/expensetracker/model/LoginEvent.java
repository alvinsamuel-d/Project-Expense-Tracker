package com.example.expensetracker.model;

import jakarta.persistence.*;

import java.time.Instant;

/** One sign-in attempt, successful or not. */
@Entity
@Table(name = "login_events", indexes = @Index(name = "idx_login_user_time", columnList = "user_id, created_at"))
public class LoginEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;            // null when the email does not exist

    @Column(length = 150)
    private String email;

    @Column(nullable = false)
    private boolean success;

    @Column(length = 64)
    private String ip;

    @Column(name = "user_agent", length = 255)
    private String userAgent;

    @Column(length = 60)
    private String reason;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    protected LoginEvent() { }

    public LoginEvent(User user, String email, boolean success, String ip, String userAgent, String reason) {
        this.user = user;
        this.email = email == null ? null : (email.length() > 150 ? email.substring(0, 150) : email);
        this.success = success;
        this.ip = ip;
        this.userAgent = userAgent;
        this.reason = reason;
    }

    public Long getId() { return id; }
    public User getUser() { return user; }
    public String getEmail() { return email; }
    public boolean isSuccess() { return success; }
    public String getIp() { return ip; }
    public String getUserAgent() { return userAgent; }
    public String getReason() { return reason; }
    public Instant getCreatedAt() { return createdAt; }
}
