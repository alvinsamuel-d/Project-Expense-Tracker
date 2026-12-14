package com.example.expensetracker.model;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

/** One signed-in device. The JWT carries this id (jti); revoking the row signs that device out. */
@Entity
@Table(name = "user_sessions", indexes = @Index(name = "idx_session_user", columnList = "user_id"))
public class UserSession {

    @Id
    @Column(length = 36)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "last_seen_at", nullable = false)
    private Instant lastSeenAt = Instant.now();

    @Column(length = 64)
    private String ip;

    @Column(name = "user_agent", length = 255)
    private String userAgent;

    @Column(nullable = false)
    private boolean revoked = false;

    protected UserSession() { }

    public UserSession(User user, String ip, String userAgent) {
        this.id = UUID.randomUUID().toString();
        this.user = user;
        this.ip = ip;
        this.userAgent = userAgent;
    }

    public String getId() { return id; }
    public User getUser() { return user; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getLastSeenAt() { return lastSeenAt; }
    public void setLastSeenAt(Instant lastSeenAt) { this.lastSeenAt = lastSeenAt; }
    public String getIp() { return ip; }
    public String getUserAgent() { return userAgent; }
    public boolean isRevoked() { return revoked; }
    public void setRevoked(boolean revoked) { this.revoked = revoked; }
}
