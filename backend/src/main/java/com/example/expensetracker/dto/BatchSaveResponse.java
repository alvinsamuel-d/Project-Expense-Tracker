package com.example.expensetracker.dto;

public record BatchSaveResponse(int saved, int skippedDuplicates) { }
