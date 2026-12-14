package com.example.expensetracker.controller;

import com.example.expensetracker.dto.FeatureDtos.*;
import com.example.expensetracker.service.RecurringService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

@RestController
@RequestMapping("/api/v1/recurring")
public class RecurringController {

    private final RecurringService service;

    public RecurringController(RecurringService service) {
        this.service = service;
    }

    @GetMapping
    public List<RecurringResponse> list(Principal p) { return service.list(p.getName()); }

    @GetMapping("/upcoming")
    public List<RecurringResponse> upcoming(@RequestParam(defaultValue = "7") int days, Principal p) {
        return service.upcoming(p.getName(), days);
    }

    @PostMapping
    public ResponseEntity<RecurringResponse> create(@Valid @RequestBody RecurringRequest req, Principal p) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(p.getName(), req));
    }

    @PutMapping("/{id}")
    public RecurringResponse update(@PathVariable Long id, @Valid @RequestBody RecurringRequest req, Principal p) {
        return service.update(p.getName(), id, req);
    }

    @PatchMapping("/{id}/active")
    public RecurringResponse setActive(@PathVariable Long id, @RequestParam boolean value, Principal p) {
        return service.setActive(p.getName(), id, value);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, Principal p) {
        service.delete(p.getName(), id);
        return ResponseEntity.noContent().build();
    }

    /** Creates any transactions that are due (also runs by itself every night). */
    @PostMapping("/run")
    public RunResult run(Principal p) { return new RunResult(service.runForUser(p.getName())); }
}
