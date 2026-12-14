package com.example.expensetracker.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/** One text message; date is the day it was received (used when the text itself has no date). */
public record SmsMessage(
        @NotBlank(message = "Message is empty") @Size(max = 1000, message = "Message is too long") String body,
        LocalDate date) { }
