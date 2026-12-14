package com.example.expensetracker.controller;

import com.example.expensetracker.dto.FeatureDtos.*;
import com.example.expensetracker.service.CategoryRuleService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

@RestController
@RequestMapping("/api/v1/category-rules")
public class CategoryRuleController {

    private final CategoryRuleService service;

    public CategoryRuleController(CategoryRuleService service) {
        this.service = service;
    }

    @GetMapping
    public List<CategoryRuleResponse> list(Principal p) { return service.list(p.getName()); }

    @PostMapping
    public CategoryRuleResponse save(@Valid @RequestBody CategoryRuleRequest req, Principal p) {
        return service.save(p.getName(), req);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, Principal p) {
        service.delete(p.getName(), id);
        return ResponseEntity.noContent().build();
    }
}
