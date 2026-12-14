package com.example.expensetracker.dto;

public record TotpSetupResponse(String secret, String otpauthUri) { }
