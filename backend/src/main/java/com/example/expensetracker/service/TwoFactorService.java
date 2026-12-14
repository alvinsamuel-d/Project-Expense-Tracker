package com.example.expensetracker.service;

import com.example.expensetracker.dto.TotpSetupResponse;
import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.model.User;
import com.example.expensetracker.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Turning the authenticator-app step on and off. */
@Service
public class TwoFactorService {

    private final UserLookup lookup;
    private final UserRepository users;
    private final TotpService totp;
    private final PasswordEncoder encoder;
    private final AuditService audit;

    public TwoFactorService(UserLookup lookup, UserRepository users, TotpService totp,
                            PasswordEncoder encoder, AuditService audit) {
        this.lookup = lookup;
        this.users = users;
        this.totp = totp;
        this.encoder = encoder;
        this.audit = audit;
    }

    /** Creates a new secret (not active until a code is confirmed). */
    @Transactional
    public TotpSetupResponse setup(String email) {
        User user = lookup.require(email);
        if (user.isTotpEnabled()) {
            throw ApiException.badRequest("Two-step login is already on. Turn it off first to set it up again.");
        }
        String secret = totp.generateSecret();
        user.setTotpSecret(secret);
        users.save(user);
        return new TotpSetupResponse(secret, totp.otpauthUri(user.getEmail(), secret));
    }

    @Transactional
    public void enable(String email, String code) {
        User user = lookup.require(email);
        if (user.getTotpSecret() == null || user.isTotpEnabled()) {
            throw ApiException.badRequest("Start the setup first");
        }
        if (!totp.verify(user.getTotpSecret(), code)) {
            throw ApiException.badRequest("That code is not correct. Check the time on your phone and try again.");
        }
        user.setTotpEnabled(true);
        users.save(user);
        audit.log(user.getEmail(), "2FA_ENABLED", user.getEmail(), null);
    }

    @Transactional
    public void disable(String email, String pin, String code) {
        User user = lookup.require(email);
        if (!user.isTotpEnabled()) {
            throw ApiException.badRequest("Two-step login is not on");
        }
        if (!encoder.matches(pin, user.getPasswordHash()) || !totp.verify(user.getTotpSecret(), code)) {
            throw ApiException.badRequest("PIN or code is not correct");
        }
        user.setTotpEnabled(false);
        user.setTotpSecret(null);
        users.save(user);
        audit.log(user.getEmail(), "2FA_DISABLED", user.getEmail(), null);
    }
}
