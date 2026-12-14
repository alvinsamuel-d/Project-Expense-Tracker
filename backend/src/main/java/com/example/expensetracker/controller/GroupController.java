package com.example.expensetracker.controller;

import com.example.expensetracker.dto.GroupDtos.*;
import com.example.expensetracker.service.GroupService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

@RestController
@RequestMapping("/api/v1/groups")
public class GroupController {

    private final GroupService service;

    public GroupController(GroupService service) {
        this.service = service;
    }

    @GetMapping
    public List<GroupSummary> list(Principal p) { return service.list(p.getName()); }

    @PostMapping
    public ResponseEntity<GroupSummary> create(@Valid @RequestBody CreateGroupRequest req, Principal p) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(p.getName(), req));
    }

    @GetMapping("/{id}")
    public GroupDetail detail(@PathVariable Long id, Principal p) { return service.detail(p.getName(), id); }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, Principal p) {
        service.delete(p.getName(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/members")
    public GroupDetail addMember(@PathVariable Long id, @Valid @RequestBody AddMemberRequest req, Principal p) {
        return service.addMember(p.getName(), id, req);
    }

    @PostMapping("/{id}/expenses")
    public GroupDetail addExpense(@PathVariable Long id, @Valid @RequestBody GroupExpenseRequest req, Principal p) {
        return service.addExpense(p.getName(), id, req);
    }

    @DeleteMapping("/{id}/expenses/{expenseId}")
    public GroupDetail deleteExpense(@PathVariable Long id, @PathVariable Long expenseId, Principal p) {
        return service.deleteExpense(p.getName(), id, expenseId);
    }

    @PostMapping("/{id}/settlements")
    public GroupDetail settle(@PathVariable Long id, @Valid @RequestBody SettleRequest req, Principal p) {
        return service.settle(p.getName(), id, req);
    }
}
