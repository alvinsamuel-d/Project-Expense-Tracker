package com.example.expensetracker.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Either a signed-in session (token + user), or - when two-step login is on - a challenge
 * (twoFactorRequired = true and a short-lived challengeToken to send together with the authenticator code).
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AuthResponse(String token, UserResponse user, boolean mustChangePin,
                           boolean twoFactorRequired, String challengeToken) {

    public static AuthResponse ok(String token, UserResponse user, boolean mustChangePin) {
        return new AuthResponse(token, user, mustChangePin, false, null);
    }

    public static AuthResponse challenge(String challengeToken) {
        return new AuthResponse(null, null, false, true, challengeToken);
    }
}
