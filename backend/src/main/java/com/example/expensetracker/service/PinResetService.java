package com.example.expensetracker.service;

import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.model.PasswordResetToken;
import com.example.expensetracker.model.User;
import com.example.expensetracker.repository.PasswordResetTokenRepository;
import com.example.expensetracker.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Locale;
import java.util.Optional;

/** Forgot-PIN by email link, plus the admin "temporary PIN" reset. */
@Service
public class PinResetService {

    private static final Duration LINK_LIFETIME = Duration.ofMinutes(30);
    private static final Duration MIN_GAP = Duration.ofMinutes(1);
    private static final String INVALID = "This reset link is invalid or has expired";

    private final UserRepository users;
    private final PasswordResetTokenRepository tokens;
    private final PasswordEncoder encoder;
    private final SessionService sessions;
    private final MailService mail;
    private final AuditService audit;
    private final String frontendUrl;
    private final SecureRandom random = new SecureRandom();

    public PinResetService(UserRepository users, PasswordResetTokenRepository tokens, PasswordEncoder encoder,
                           SessionService sessions, MailService mail, AuditService audit,
                           @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl) {
        this.users = users;
        this.tokens = tokens;
        this.encoder = encoder;
        this.sessions = sessions;
        this.mail = mail;
        this.audit = audit;
        this.frontendUrl = frontendUrl.endsWith("/") ? frontendUrl.substring(0, frontendUrl.length() - 1) : frontendUrl;
    }

    /** Always returns normally, so the response never shows whether an email has an account. */
    @Transactional
    public void requestReset(String email) {
        Optional<User> found = users.findByEmail(email.trim().toLowerCase(Locale.ROOT)).filter(User::isActive);
        if (found.isEmpty()) {
            return;
        }
        User user = found.get();
        if (tokens.existsByUserIdAndCreatedAtAfter(user.getId(), Instant.now().minus(MIN_GAP))) {
            return; // one link per minute is enough
        }
        byte[] raw = new byte[32];
        random.nextBytes(raw);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        tokens.save(new PasswordResetToken(user, sha256(token), Instant.now().plus(LINK_LIFETIME)));
        audit.log(user.getEmail(), "PIN_RESET_REQUESTED", user.getEmail(), "Reset link created");
        mail.sendPinReset(user.getEmail(), frontendUrl + "/?reset=" + token);
    }

    @Transactional
    public void resetWithToken(String token, String newPin) {
        PasswordResetToken t = tokens.findByTokenHash(sha256(token))
                .orElseThrow(() -> ApiException.badRequest(INVALID));
        if (t.isUsed() || t.getExpiresAt().isBefore(Instant.now()) || !t.getUser().isActive()) {
            throw ApiException.badRequest(INVALID);
        }
        User user = t.getUser();
        user.setPasswordHash(encoder.encode(newPin));
        user.setMustChangePin(false);
        user.setFailedAttempts(0);
        user.setLockedUntil(null);
        users.save(user);
        t.setUsed(true);
        tokens.save(t);
        sessions.revokeAll(user.getId());
        audit.log(user.getEmail(), "PIN_RESET_DONE", user.getEmail(), "PIN reset with an email link");
    }

    /** Admin reset: sets a random 6-digit temporary PIN that must be changed at the next sign-in. */
    @Transactional
    public String adminReset(User target, String adminEmail) {
        String temp = String.format("%06d", random.nextInt(1_000_000));
        target.setPasswordHash(encoder.encode(temp));
        target.setMustChangePin(true);
        target.setFailedAttempts(0);
        target.setLockedUntil(null);
        users.save(target);
        sessions.revokeAll(target.getId());
        audit.log(adminEmail, "ADMIN_PIN_RESET", target.getEmail(), "Temporary PIN issued");
        return temp;
    }

    static String sha256(String text) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : h) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
