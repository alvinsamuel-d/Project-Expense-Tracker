package com.example.expensetracker.model;

import jakarta.persistence.*;

import java.time.Instant;

/** Who did what, and when. Written for admin actions and security-relevant changes. */
@Entity
@Table(name = "audit_logs", indexes = @Index(name = "idx_audit_time", columnList = "created_at"))
public class AuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "actor_email", nullable = false, length = 150)
    private String actorEmail;

    @Column(nullable = false, length = 40)
    private String action;

    @Column(name = "target_email", length = 150)
    private String targetEmail;

    @Column(length = 255)
    private String detail;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    protected AuditLog() { }

    public AuditLog(String actorEmail, String action, String targetEmail, String detail) {
        this.actorEmail = cut(actorEmail, 150);
        this.action = cut(action, 40);
        this.targetEmail = cut(targetEmail, 150);
        this.detail = cut(detail, 255);
    }

    private static String cut(String s, int max) {
        return s == null ? null : (s.length() > max ? s.substring(0, max) : s);
    }

    public Long getId() { return id; }
    public String getActorEmail() { return actorEmail; }
    public String getAction() { return action; }
    public String getTargetEmail() { return targetEmail; }
    public String getDetail() { return detail; }
    public Instant getCreatedAt() { return createdAt; }
}
