package com.example.expensetracker.controller;

import com.example.expensetracker.dto.FeatureDtos.ReminderStatus;
import com.example.expensetracker.service.ReminderService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;

@RestController
@RequestMapping("/api/v1/reminders")
public class ReminderController {

    private final ReminderService service;

    public ReminderController(ReminderService service) {
        this.service = service;
    }

    @GetMapping("/status")
    public ReminderStatus status(Principal p) { return service.status(p.getName()); }

    @PatchMapping("/enabled")
    public ReminderStatus setEnabled(@RequestParam boolean value, Principal p) { return service.setEnabled(p.getName(), value); }

    /** Sends a reminder email to yourself right now, to check that email delivery works. */
    @PostMapping("/test")
    public ResponseEntity<Void> test(Principal p) {
        service.sendTest(p.getName());
        return ResponseEntity.noContent().build();
    }
}
