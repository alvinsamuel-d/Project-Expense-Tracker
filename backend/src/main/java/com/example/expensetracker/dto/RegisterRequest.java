package com.example.expensetracker.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RegisterRequest(
        @NotBlank(message = "Name is required") @Size(max = 100, message = "Name is too long") String name,
        @NotBlank(message = "Email is required") @Email(message = "Email is not valid") @Size(max = 150) String email,
        @NotBlank(message = "PIN is required")
        @Pattern(regexp = "\\d{4,8}", message = "PIN must be 4 to 8 digits") String pin) { }
