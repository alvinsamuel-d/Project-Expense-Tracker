package com.example.expensetracker.service;

import com.example.expensetracker.dto.AuditLogResponse;
import com.example.expensetracker.dto.PageResponse;
import com.example.expensetracker.model.AuditLog;
import com.example.expensetracker.repository.AuditLogRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuditService {

    private final AuditLogRepository logs;

    public AuditService(AuditLogRepository logs) {
        this.logs = logs;
    }

    @Transactional
    public void log(String actorEmail, String action, String targetEmail, String detail) {
        logs.save(new AuditLog(actorEmail, action, targetEmail, detail));
    }

    @Transactional(readOnly = true)
    public PageResponse<AuditLogResponse> page(int page, int size) {
        Page<AuditLog> result = logs.findAllByOrderByCreatedAtDesc(
                PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100)));
        return new PageResponse<>(result.map(AuditLogResponse::from).getContent(),
                result.getNumber(), result.getSize(), result.getTotalElements(), result.getTotalPages());
    }
}
