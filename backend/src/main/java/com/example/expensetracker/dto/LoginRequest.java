package com.example.expensetracker.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.NotBlank;

public record LoginRequest(
        @NotBlank(message = "Email is required") String email,
        @JsonAlias("password") @NotBlank(message = "PIN is required") String pin) { }
