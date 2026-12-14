package com.example.expensetracker.controller;

import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.service.ReceiptService;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.security.Principal;

@RestController
@RequestMapping("/api/v1/transactions/{id}/receipt")
public class ReceiptController {

    private final ReceiptService service;

    public ReceiptController(ReceiptService service) {
        this.service = service;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Void> upload(@PathVariable Long id, @RequestParam("file") MultipartFile file, Principal p)
            throws IOException {
        if (file.isEmpty()) {
            throw ApiException.badRequest("Choose an image first");
        }
        service.save(p.getName(), id, file.getBytes());
        return ResponseEntity.noContent().build();
    }

    @GetMapping
    public ResponseEntity<byte[]> get(@PathVariable Long id, Principal p) {
        ReceiptService.Image img = service.get(p.getName(), id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(img.contentType()))
                .header(HttpHeaders.CACHE_CONTROL, CacheControl.noStore().getHeaderValue())
                .header("X-Content-Type-Options", "nosniff")
                .body(img.bytes());
    }

    @DeleteMapping
    public ResponseEntity<Void> delete(@PathVariable Long id, Principal p) {
        service.delete(p.getName(), id);
        return ResponseEntity.noContent().build();
    }
}
