package com.example.expensetracker.service;

import com.example.expensetracker.dto.AuthResponse;
import com.example.expensetracker.dto.LoginRequest;
import com.example.expensetracker.dto.RegisterRequest;
import com.example.expensetracker.dto.SecurityDtos.LoginEventResponse;
import com.example.expensetracker.dto.SecurityDtos.SessionResponse;
import com.example.expensetracker.dto.SecurityDtos.TwoFactorLoginRequest;
import com.example.expensetracker.dto.UserResponse;
import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.exception.ConflictException;
import com.example.expensetracker.model.LoginEvent;
import com.example.expensetracker.model.Role;
import com.example.expensetracker.model.User;
import com.example.expensetracker.model.UserSession;
import com.example.expensetracker.repository.LoginEventRepository;
import com.example.expensetracker.repository.UserRepository;
import com.example.expensetracker.security.ClientInfo;
import com.example.expensetracker.security.JwtUtil;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;

@Service
public class AuthService {

    private static final String BAD_CREDENTIALS = "Invalid email or PIN";
    private static final String EXPIRED_CHALLENGE = "Sign-in expired. Please start again.";

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final JwtUtil jwt;
    private final CategoryService categories;
    private final SessionService sessions;
    private final LoginEventRepository events;
    private final TotpService totp;
    private final AuditService audit;
    private final int maxFailedAttempts;
    private final int lockMinutes;
    /** Used to spend the same time hashing when the email does not exist, so login timing does not reveal accounts. */
    private final String dummyHash;

    public AuthService(UserRepository users, PasswordEncoder encoder, JwtUtil jwt, CategoryService categories,
                       SessionService sessions, LoginEventRepository events, TotpService totp, AuditService audit,
                       @Value("${app.security.max-failed-attempts}") int maxFailedAttempts,
                       @Value("${app.security.lock-minutes}") int lockMinutes) {
        this.users = users;
        this.encoder = encoder;
        this.jwt = jwt;
        this.categories = categories;
        this.sessions = sessions;
        this.events = events;
        this.totp = totp;
        this.audit = audit;
        this.maxFailedAttempts = maxFailedAttempts;
        this.lockMinutes = lockMinutes;
        this.dummyHash = encoder.encode("00000000");
    }

    // ---------- register / login ----------

    @Transactional
    public AuthResponse register(RegisterRequest req) {
        return register(req, ClientInfo.system());
    }

    @Transactional
    public AuthResponse register(RegisterRequest req, ClientInfo info) {
        String email = normalize(req.email());
        if (users.existsByEmail(email)) {
            throw new ConflictException("An account with this email already exists");
        }
        User user = new User();
        user.setName(req.name().trim());
        user.setEmail(email);
        user.setPasswordHash(encoder.encode(req.pin()));
        user.setRole(Role.USER);
        user = users.save(user);
        categories.createDefaults(user);
        return startSession(user, info);
    }

    /** Not @Transactional on purpose: failed-attempt counters must be saved even though we then throw. */
    public AuthResponse login(LoginRequest req, ClientInfo info) {
        String email = normalize(req.email());
        User user = users.findByEmail(email).orElse(null);
        if (user == null) {
            encoder.matches(req.pin(), dummyHash);
            recordEvent(null, email, false, info, "unknown account");
            throw ApiException.unauthorized(BAD_CREDENTIALS);
        }
        checkNotLocked(user);
        if (!encoder.matches(req.pin(), user.getPasswordHash())) {
            registerFailure(user);
            recordEvent(user, email, false, info, "wrong PIN");
            throw ApiException.unauthorized(BAD_CREDENTIALS);
        }
        if (!user.isActive()) {
            recordEvent(user, email, false, info, "blocked account");
            throw ApiException.forbidden("This account has been blocked");
        }
        if (user.isTotpEnabled()) {
            return AuthResponse.challenge(jwt.generateChallenge(user));
        }
        clearFailures(user);
        return startSession(user, info);
    }

    /** Second step of sign-in when the authenticator app is on. Wrong codes count towards the same lock-out. */
    public AuthResponse verifyTwoFactor(TwoFactorLoginRequest req, ClientInfo info) {
        JwtUtil.TokenInfo token = jwt.parse(req.challengeToken())
                .filter(t -> JwtUtil.PURPOSE_2FA.equals(t.purpose()))
                .orElseThrow(() -> ApiException.unauthorized(EXPIRED_CHALLENGE));
        User user = users.findByEmail(token.email()).filter(User::isActive)
                .orElseThrow(() -> ApiException.unauthorized(EXPIRED_CHALLENGE));
        checkNotLocked(user);
        if (!user.isTotpEnabled() || !totp.verify(user.getTotpSecret(), req.code())) {
            registerFailure(user);
            recordEvent(user, user.getEmail(), false, info, "wrong authenticator code");
            throw ApiException.unauthorized("That code is not correct");
        }
        clearFailures(user);
        return startSession(user, info);
    }

    // ---------- PIN and sessions ----------

    @Transactional
    public void changePin(String email, String currentPin, String newPin, String currentSessionId) {
        User user = users.findByEmail(email).filter(User::isActive)
                .orElseThrow(() -> ApiException.unauthorized("Account not found or blocked"));
        if (!encoder.matches(currentPin, user.getPasswordHash())) {
            throw ApiException.badRequest("Your current PIN is not correct");
        }
        if (currentPin.equals(newPin)) {
            throw ApiException.badRequest("Choose a PIN that is different from the current one");
        }
        user.setPasswordHash(encoder.encode(newPin));
        user.setMustChangePin(false);
        users.save(user);
        sessions.revokeOthers(user.getId(), currentSessionId);
        audit.log(user.getEmail(), "PIN_CHANGED", user.getEmail(), "Other devices were signed out");
    }

    @Transactional
    public void logout(String email, String sessionId) {
        if (sessionId == null) {
            return;
        }
        users.findByEmail(email).ifPresent(u -> sessions.revoke(u.getId(), sessionId));
    }

    @Transactional(readOnly = true)
    public List<SessionResponse> listSessions(String email, String currentSessionId) {
        User user = users.findByEmail(email).orElseThrow(() -> ApiException.unauthorized("Account not found"));
        return sessions.list(user.getId()).stream()
                .map(s -> new SessionResponse(s.getId(), s.getCreatedAt(), s.getLastSeenAt(), s.getIp(), s.getUserAgent(),
                        s.getId().equals(currentSessionId)))
                .toList();
    }

    @Transactional
    public void revokeSession(String email, String sessionId) {
        User user = users.findByEmail(email).orElseThrow(() -> ApiException.unauthorized("Account not found"));
        sessions.revoke(user.getId(), sessionId);
    }

    @Transactional
    public void revokeOtherSessions(String email, String currentSessionId) {
        User user = users.findByEmail(email).orElseThrow(() -> ApiException.unauthorized("Account not found"));
        sessions.revokeOthers(user.getId(), currentSessionId);
    }

    @Transactional(readOnly = true)
    public List<LoginEventResponse> loginHistory(String email) {
        User user = users.findByEmail(email).orElseThrow(() -> ApiException.unauthorized("Account not found"));
        return events.findTop20ByUserIdOrderByCreatedAtDesc(user.getId()).stream()
                .map(e -> new LoginEventResponse(e.getCreatedAt(), e.isSuccess(), e.getIp(), e.getUserAgent(), e.getReason()))
                .toList();
    }

    // ---------- helpers ----------

    private AuthResponse startSession(User user, ClientInfo info) {
        UserSession session = sessions.create(user, info);
        recordEvent(user, user.getEmail(), true, info, null);
        return AuthResponse.ok(jwt.generate(user, session.getId()), UserResponse.from(user), user.isMustChangePin());
    }

    private void recordEvent(User user, String email, boolean success, ClientInfo info, String reason) {
        events.save(new LoginEvent(user, email, success, info.ip(), info.userAgent(), reason));
    }

    private void checkNotLocked(User user) {
        Instant now = Instant.now();
        if (user.getLockedUntil() != null && user.getLockedUntil().isAfter(now)) {
            long minutes = Math.max(1, (Duration.between(now, user.getLockedUntil()).getSeconds() + 59) / 60);
            throw ApiException.tooManyRequests("Too many failed attempts. Try again in " + minutes + " minute(s).");
        }
    }

    private void registerFailure(User user) {
        int failed = user.getFailedAttempts() + 1;
        if (failed >= maxFailedAttempts) {
            user.setLockedUntil(Instant.now().plus(Duration.ofMinutes(lockMinutes)));
            failed = 0;
        }
        user.setFailedAttempts(failed);
        users.save(user);
    }

    private void clearFailures(User user) {
        if (user.getFailedAttempts() != 0 || user.getLockedUntil() != null) {
            user.setFailedAttempts(0);
            user.setLockedUntil(null);
            users.save(user);
        }
    }

    static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
