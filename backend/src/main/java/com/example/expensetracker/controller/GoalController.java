package com.example.expensetracker.controller;

import com.example.expensetracker.dto.FeatureDtos.*;
import com.example.expensetracker.service.GoalService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

@RestController
@RequestMapping("/api/v1/goals")
public class GoalController {

    private final GoalService service;

    public GoalController(GoalService service) {
        this.service = service;
    }

    @GetMapping
    public List<GoalResponse> list(Principal p) { return service.list(p.getName()); }

    @PostMapping
    public ResponseEntity<GoalResponse> create(@Valid @RequestBody GoalRequest req, Principal p) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(p.getName(), req));
    }

    @PutMapping("/{id}")
    public GoalResponse update(@PathVariable Long id, @Valid @RequestBody GoalRequest req, Principal p) {
        return service.update(p.getName(), id, req);
    }

    @PostMapping("/{id}/contribute")
    public GoalResponse contribute(@PathVariable Long id, @Valid @RequestBody ContributeRequest req, Principal p) {
        return service.contribute(p.getName(), id, req);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, Principal p) {
        service.delete(p.getName(), id);
        return ResponseEntity.noContent().build();
    }
}
