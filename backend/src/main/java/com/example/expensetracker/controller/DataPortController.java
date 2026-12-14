package com.example.expensetracker.controller;

import com.example.expensetracker.dto.DataBundle;
import com.example.expensetracker.service.DataPortService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;

/** Used by "move my data" between local and cloud storage. */
@RestController
@RequestMapping("/api/v1/data")
public class DataPortController {

    private final DataPortService service;

    public DataPortController(DataPortService service) {
        this.service = service;
    }

    @GetMapping("/export")
    public DataBundle export(Principal p) { return service.export(p.getName()); }

    @PostMapping("/import")
    public DataBundle.ImportResult importBundle(@Valid @RequestBody DataBundle bundle, Principal p) {
        return service.importBundle(p.getName(), bundle);
    }
}
