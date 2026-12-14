package com.example.expensetracker.security;

import com.example.expensetracker.model.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.Optional;

@Component
public class JwtUtil {

    public static final String PURPOSE_2FA = "2fa";
    private static final long CHALLENGE_MS = 5 * 60 * 1000L;

    /** The useful parts of a verified token. purpose is null for normal session tokens. */
    public record TokenInfo(String email, String sessionId, String purpose) { }

    private final SecretKey key;
    private final long expirationMs;

    public JwtUtil(@Value("${app.jwt.secret}") String secret,
                   @Value("${app.jwt.expiration-ms}") long expirationMs) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) {
            throw new IllegalStateException("app.jwt.secret (JWT_SECRET) must be at least 32 characters");
        }
        this.key = Keys.hmacShaKeyFor(bytes);
        this.expirationMs = expirationMs;
    }

    /** A normal session token. sessionId is stored as the JWT id so the server can revoke it. */
    public String generate(User user, String sessionId) {
        Date now = new Date();
        return Jwts.builder()
                .subject(user.getEmail())
                .id(sessionId)
                .claim("role", user.getRole().name())
                .issuedAt(now)
                .expiration(new Date(now.getTime() + expirationMs))
                .signWith(key)
                .compact();
    }

    /** A 5-minute token that only proves the PIN was right; the authenticator code is still needed. */
    public String generateChallenge(User user) {
        Date now = new Date();
        return Jwts.builder()
                .subject(user.getEmail())
                .claim("purpose", PURPOSE_2FA)
                .issuedAt(now)
                .expiration(new Date(now.getTime() + CHALLENGE_MS))
                .signWith(key)
                .compact();
    }

    public Optional<TokenInfo> parse(String token) {
        try {
            Claims claims = Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
            return Optional.of(new TokenInfo(claims.getSubject(), claims.getId(), claims.get("purpose", String.class)));
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
