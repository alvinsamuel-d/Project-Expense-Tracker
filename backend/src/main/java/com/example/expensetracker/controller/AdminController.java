package com.example.expensetracker.controller;

import com.example.expensetracker.dto.AdminDtos.AdminStats;
import com.example.expensetracker.dto.AdminDtos.AdminUserRow;
import com.example.expensetracker.dto.AdminDtos.CreatedUser;
import com.example.expensetracker.dto.AdminDtos.CreateUserRequest;
import com.example.expensetracker.dto.AuditLogResponse;
import com.example.expensetracker.dto.PageResponse;
import com.example.expensetracker.dto.SecurityDtos.ResetPinResponse;
import com.example.expensetracker.dto.UserResponse;
import com.example.expensetracker.service.AdminService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;

/** Only reachable with the ADMIN role (enforced in SecurityConfig). */
@RestController
@RequestMapping("/api/v1/admin")
public class AdminController {

    private final AdminService service;

    public AdminController(AdminService service) {
        this.service = service;
    }

    @GetMapping("/stats")
    public AdminStats stats() {
        return service.stats();
    }

    @GetMapping("/users")
    public List<AdminUserRow> users() {
        return service.userRows();
    }

    @PostMapping("/users")
    public CreatedUser create(@Valid @RequestBody CreateUserRequest req, Principal principal) {
        return service.createUser(principal.getName(), req);
    }

    @PatchMapping("/users/{id}/role")
    public UserResponse role(@PathVariable Long id, @RequestParam boolean admin, Principal principal) {
        return service.setRole(principal.getName(), id, admin);
    }

    @PatchMapping("/users/{id}/unlock")
    public UserResponse unlock(@PathVariable Long id, Principal principal) {
        return service.unlock(principal.getName(), id);
    }

    @PostMapping("/users/{id}/sign-out")
    public ResponseEntity<Void> signOut(@PathVariable Long id, Principal principal) {
        service.signOutEverywhere(principal.getName(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/reminders/run")
    public Map<String, Integer> runReminders(Principal principal) {
        return Map.of("sent", service.sendRemindersNow(principal.getName()));
    }

    @PatchMapping("/users/{id}/block")
    public UserResponse block(@PathVariable Long id, Principal principal) {
        return service.setActive(principal.getName(), id, false);
    }

    @PatchMapping("/users/{id}/unblock")
    public UserResponse unblock(@PathVariable Long id, Principal principal) {
        return service.setActive(principal.getName(), id, true);
    }

    /** Returns the temporary PIN once. The user must change it at the next sign-in. */
    @PatchMapping("/users/{id}/reset-pin")
    public ResetPinResponse resetPin(@PathVariable Long id, Principal principal) {
        return new ResetPinResponse(service.resetPin(principal.getName(), id));
    }

    @DeleteMapping("/users/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, Principal principal) {
        service.delete(principal.getName(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/audit-log")
    public PageResponse<AuditLogResponse> auditLog(@RequestParam(defaultValue = "0") int page,
                                                   @RequestParam(defaultValue = "25") int size) {
        return service.auditLog(page, size);
    }
}
