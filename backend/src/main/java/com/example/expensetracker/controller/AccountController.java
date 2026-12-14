package com.example.expensetracker.controller;

import com.example.expensetracker.dto.FeatureDtos.*;
import com.example.expensetracker.service.AccountService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class AccountController {

    private final AccountService service;

    public AccountController(AccountService service) {
        this.service = service;
    }

    @GetMapping("/accounts")
    public List<AccountResponse> list(Principal p) { return service.list(p.getName()); }

    @PostMapping("/accounts")
    public ResponseEntity<AccountResponse> create(@Valid @RequestBody AccountRequest req, Principal p) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(p.getName(), req));
    }

    @PutMapping("/accounts/{id}")
    public AccountResponse update(@PathVariable Long id, @Valid @RequestBody AccountRequest req, Principal p) {
        return service.update(p.getName(), id, req);
    }

    @DeleteMapping("/accounts/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, Principal p) {
        service.delete(p.getName(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/accounts/history")
    public List<AssetPoint> history(@RequestParam(defaultValue = "12") int months, Principal p) {
        return service.history(p.getName(), months);
    }

    @GetMapping("/transfers")
    public List<TransferResponse> transfers(Principal p) { return service.listTransfers(p.getName()); }

    @PostMapping("/transfers")
    public ResponseEntity<TransferResponse> transfer(@Valid @RequestBody TransferRequest req, Principal p) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.transfer(p.getName(), req));
    }

    @DeleteMapping("/transfers/{id}")
    public ResponseEntity<Void> deleteTransfer(@PathVariable Long id, Principal p) {
        service.deleteTransfer(p.getName(), id);
        return ResponseEntity.noContent().build();
    }
}
