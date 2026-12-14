package com.example.expensetracker.dto;

import java.util.List;

public record ParseBatchResponse(List<ParsedTransaction> items, int unparseable) { }
