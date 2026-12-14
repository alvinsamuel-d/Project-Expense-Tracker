package com.example.expensetracker.service;

import com.example.expensetracker.exception.ResourceNotFoundException;
import com.example.expensetracker.model.User;
import com.example.expensetracker.model.UserSession;
import com.example.expensetracker.repository.UserSessionRepository;
import com.example.expensetracker.security.ClientInfo;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Service
public class SessionService {

    private static final Duration TOUCH_EVERY = Duration.ofMinutes(1);

    private final UserSessionRepository sessions;

    public SessionService(UserSessionRepository sessions) {
        this.sessions = sessions;
    }

    @Transactional
    public UserSession create(User user, ClientInfo info) {
        return sessions.save(new UserSession(user, info.ip(), info.userAgent()));
    }

    /** True when the session exists, belongs to the user and has not been revoked. Updates "last seen" at most once a minute. */
    @Transactional
    public boolean validateAndTouch(String sessionId, Long userId) {
        Optional<UserSession> found = sessions.findById(sessionId);
        if (found.isEmpty()) {
            return false;
        }
        UserSession s = found.get();
        if (s.isRevoked() || !s.getUser().getId().equals(userId)) {
            return false;
        }
        Instant now = Instant.now();
        if (s.getLastSeenAt().isBefore(now.minus(TOUCH_EVERY))) {
            s.setLastSeenAt(now);
            sessions.save(s);
        }
        return true;
    }

    @Transactional(readOnly = true)
    public List<UserSession> list(Long userId) {
        return sessions.findByUserIdAndRevokedFalseOrderByLastSeenAtDesc(userId);
    }

    @Transactional
    public void revoke(Long userId, String sessionId) {
        UserSession s = sessions.findByIdAndUserId(sessionId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Session not found"));
        s.setRevoked(true);
        sessions.save(s);
    }

    @Transactional
    public void revokeOthers(Long userId, String keepSessionId) {
        if (keepSessionId == null) {
            sessions.revokeAll(userId);
        } else {
            sessions.revokeOthers(userId, keepSessionId);
        }
    }

    @Transactional
    public void revokeAll(Long userId) {
        sessions.revokeAll(userId);
    }
}
