package com.example.expensetracker.controller;

import com.example.expensetracker.dto.*;
import com.example.expensetracker.model.TxnType;
import com.example.expensetracker.service.TransactionService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1/transactions")
public class TransactionController {

    private final TransactionService service;

    public TransactionController(TransactionService service) {
        this.service = service;
    }

    @GetMapping
    public PageResponse<TransactionResponse> list(
            @RequestParam(required = false) TxnType type,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String tag,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            Principal principal) {
        return service.list(principal.getName(), type, categoryId, from, to, q, tag, page, size);
    }

    @PostMapping
    public ResponseEntity<TransactionResponse> create(@Valid @RequestBody TransactionRequest req, Principal principal) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(principal.getName(), req));
    }

    @PutMapping("/{id}")
    public TransactionResponse update(@PathVariable Long id, @Valid @RequestBody TransactionRequest req,
                                      Principal principal) {
        return service.update(principal.getName(), id, req);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, Principal principal) {
        service.delete(principal.getName(), id);
        return ResponseEntity.noContent().build();
    }

    /** Reads one pasted SMS and returns the detected fields. Nothing is saved. */
    @PostMapping("/parse")
    public ParsedTransaction parse(@Valid @RequestBody SmsMessage message, Principal principal) {
        return service.parseOne(principal.getName(), message);
    }

    /** Reads many SMS (from an uploaded backup file) for a preview. Nothing is saved. */
    @PostMapping("/parse-batch")
    public ParseBatchResponse parseBatch(@Valid @RequestBody ParseBatchRequest req, Principal principal) {
        return service.parseBatch(principal.getName(), req);
    }

    /** Saves the transactions the user confirmed in the preview. */
    @PostMapping("/batch")
    public ResponseEntity<BatchSaveResponse> saveBatch(@Valid @RequestBody BatchSaveRequest req, Principal principal) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.saveBatch(principal.getName(), req));
    }
}
