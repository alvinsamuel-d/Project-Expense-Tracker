package com.example.expensetracker.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;

/** Small request/response records for the security endpoints. */
public final class SecurityDtos {

    private SecurityDtos() { }

    public record ChangePinRequest(
            @NotBlank(message = "Current PIN is required") String currentPin,
            @NotBlank(message = "New PIN is required")
            @Pattern(regexp = "\\d{4,8}", message = "PIN must be 4 to 8 digits") String newPin) { }

    public record ForgotPinRequest(
            @NotBlank(message = "Email is required") @Email(message = "Email is not valid") @Size(max = 150) String email) { }

    public record ResetPinRequest(
            @NotBlank(message = "Reset token is required") @Size(max = 200) String token,
            @NotBlank(message = "New PIN is required")
            @Pattern(regexp = "\\d{4,8}", message = "PIN must be 4 to 8 digits") String newPin) { }

    public record TwoFactorLoginRequest(
            @NotBlank(message = "Challenge is required") @Size(max = 2000) String challengeToken,
            @NotBlank(message = "Code is required") @Pattern(regexp = "\\d{6}", message = "Code must be 6 digits") String code) { }

    public record CodeRequest(
            @NotBlank(message = "Code is required") @Pattern(regexp = "\\d{6}", message = "Code must be 6 digits") String code) { }

    public record DisableTwoFactorRequest(
            @NotBlank(message = "PIN is required") String pin,
            @NotBlank(message = "Code is required") @Pattern(regexp = "\\d{6}", message = "Code must be 6 digits") String code) { }

    public record MessageResponse(String message) { }

    public record ResetPinResponse(String temporaryPin) { }

    public record SessionResponse(String id, Instant createdAt, Instant lastSeenAt, String ip, String userAgent, boolean current) { }

    public record LoginEventResponse(Instant time, boolean success, String ip, String userAgent, String reason) { }
}
