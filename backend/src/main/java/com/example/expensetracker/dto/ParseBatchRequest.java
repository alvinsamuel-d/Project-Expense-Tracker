package com.example.expensetracker.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

public record ParseBatchRequest(
        @NotEmpty(message = "No messages given")
        @Size(max = 500, message = "At most 500 messages per request") List<@Valid SmsMessage> messages) { }
