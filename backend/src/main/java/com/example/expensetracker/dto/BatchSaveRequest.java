package com.example.expensetracker.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

public record BatchSaveRequest(
        @NotEmpty(message = "Nothing to save")
        @Size(max = 500, message = "At most 500 transactions per request") List<@Valid TransactionRequest> transactions) { }
