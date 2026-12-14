package com.example.expensetracker.controller;

import com.example.expensetracker.dto.AuthResponse;
import com.example.expensetracker.dto.LoginRequest;
import com.example.expensetracker.dto.RegisterRequest;
import com.example.expensetracker.dto.SecurityDtos.*;
import com.example.expensetracker.dto.TotpSetupResponse;
import com.example.expensetracker.security.ClientInfo;
import com.example.expensetracker.security.JwtAuthFilter;
import com.example.expensetracker.service.AuthService;
import com.example.expensetracker.service.PinResetService;
import com.example.expensetracker.service.TwoFactorService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService service;
    private final PinResetService pinReset;
    private final TwoFactorService twoFactor;

    public AuthController(AuthService service, PinResetService pinReset, TwoFactorService twoFactor) {
        this.service = service;
        this.pinReset = pinReset;
        this.twoFactor = twoFactor;
    }

    // ----- public -----

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest req, HttpServletRequest http) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.register(req, ClientInfo.from(http)));
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest req, HttpServletRequest http) {
        return service.login(req, ClientInfo.from(http));
    }

    @PostMapping("/2fa/verify")
    public AuthResponse verifyTwoFactor(@Valid @RequestBody TwoFactorLoginRequest req, HttpServletRequest http) {
        return service.verifyTwoFactor(req, ClientInfo.from(http));
    }

    /** Always answers the same way, whether or not the email has an account. */
    @PostMapping("/forgot-pin")
    public ResponseEntity<MessageResponse> forgotPin(@Valid @RequestBody ForgotPinRequest req) {
        pinReset.requestReset(req.email());
        return ResponseEntity.accepted()
                .body(new MessageResponse("If that email has an account, a reset link has been sent."));
    }

    @PostMapping("/reset-pin")
    public ResponseEntity<Void> resetPin(@Valid @RequestBody ResetPinRequest req) {
        pinReset.resetWithToken(req.token(), req.newPin());
        return ResponseEntity.noContent().build();
    }

    // ----- signed in -----

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(Principal principal, HttpServletRequest http) {
        service.logout(principal.getName(), sessionId(http));
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/change-pin")
    public ResponseEntity<Void> changePin(@Valid @RequestBody ChangePinRequest req, Principal principal, HttpServletRequest http) {
        service.changePin(principal.getName(), req.currentPin(), req.newPin(), sessionId(http));
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/sessions")
    public List<SessionResponse> sessions(Principal principal, HttpServletRequest http) {
        return service.listSessions(principal.getName(), sessionId(http));
    }

    @DeleteMapping("/sessions/{id}")
    public ResponseEntity<Void> revokeSession(@PathVariable String id, Principal principal) {
        service.revokeSession(principal.getName(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/sessions/revoke-others")
    public ResponseEntity<Void> revokeOthers(Principal principal, HttpServletRequest http) {
        service.revokeOtherSessions(principal.getName(), sessionId(http));
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/login-history")
    public List<LoginEventResponse> loginHistory(Principal principal) {
        return service.loginHistory(principal.getName());
    }

    @PostMapping("/2fa/setup")
    public TotpSetupResponse setupTwoFactor(Principal principal) {
        return twoFactor.setup(principal.getName());
    }

    @PostMapping("/2fa/enable")
    public ResponseEntity<Void> enableTwoFactor(@Valid @RequestBody CodeRequest req, Principal principal) {
        twoFactor.enable(principal.getName(), req.code());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/2fa/disable")
    public ResponseEntity<Void> disableTwoFactor(@Valid @RequestBody DisableTwoFactorRequest req, Principal principal) {
        twoFactor.disable(principal.getName(), req.pin(), req.code());
        return ResponseEntity.noContent().build();
    }

    private static String sessionId(HttpServletRequest http) {
        Object value = http.getAttribute(JwtAuthFilter.SESSION_ATTR);
        return value == null ? null : value.toString();
    }
}
