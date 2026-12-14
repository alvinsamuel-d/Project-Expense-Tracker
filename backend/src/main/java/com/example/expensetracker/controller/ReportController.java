package com.example.expensetracker.controller;

import com.example.expensetracker.dto.CategoryTotal;
import com.example.expensetracker.dto.SummaryResponse;
import com.example.expensetracker.dto.TrendPoint;
import com.example.expensetracker.model.TxnType;
import com.example.expensetracker.dto.FeatureDtos.RangeReport;
import com.example.expensetracker.dto.FeatureDtos.TagTotal;
import com.example.expensetracker.service.ReportExtras;
import com.example.expensetracker.service.ReportService;
import org.springframework.format.annotation.DateTimeFormat;
import java.time.LocalDate;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.List;

@RestController
@RequestMapping("/api/v1/reports")
public class ReportController {

    private final ReportService service;
    private final ReportExtras extras;

    public ReportController(ReportService service, ReportExtras extras) {
        this.service = service;
        this.extras = extras;
    }

    @GetMapping("/by-tag")
    public List<TagTotal> byTag(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to, Principal principal) {
        return extras.byTag(principal.getName(), from, to);
    }

    @GetMapping("/range")
    public RangeReport range(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                             @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to, Principal principal) {
        return extras.range(principal.getName(), from, to);
    }

    @GetMapping("/summary")
    public SummaryResponse summary(@RequestParam(required = false) String month, Principal principal) {
        return service.summary(principal.getName(), month);
    }

    @GetMapping("/by-category")
    public List<CategoryTotal> byCategory(@RequestParam(required = false) String month,
                                          @RequestParam(required = false) TxnType type, Principal principal) {
        return service.byCategory(principal.getName(), month, type);
    }

    @GetMapping("/trend")
    public List<TrendPoint> trend(@RequestParam(defaultValue = "6") int months, Principal principal) {
        return service.trend(principal.getName(), months);
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> export(@RequestParam(required = false) String month, Principal principal) {
        byte[] csv = service.exportCsv(principal.getName(), month);
        String name = "transactions-" + (month == null || month.isBlank() ? "current" : month.replaceAll("[^0-9-]", "")) + ".csv";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name).build().toString())
                .contentType(new MediaType("text", "csv"))
                .body(csv);
    }
}
