package com.example.expensetracker.dto;

import com.example.expensetracker.model.AuditLog;

import java.time.Instant;

public record AuditLogResponse(Long id, String actorEmail, String action, String targetEmail, String detail, Instant createdAt) {
    public static AuditLogResponse from(AuditLog a) {
        return new AuditLogResponse(a.getId(), a.getActorEmail(), a.getAction(), a.getTargetEmail(), a.getDetail(), a.getCreatedAt());
    }
}
