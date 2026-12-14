package com.example.expensetracker.service;

import com.example.expensetracker.model.RecurringRule;
import com.example.expensetracker.repository.RecurringRuleRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.List;

/** Adds due recurring transactions every night at 01:00, and once at start-up to catch up after downtime. */
@Component
public class RecurringScheduler {

    private static final Logger log = LoggerFactory.getLogger(RecurringScheduler.class);

    private final RecurringRuleRepository rules;
    private final RecurringService service;

    public RecurringScheduler(RecurringRuleRepository rules, RecurringService service) {
        this.rules = rules;
        this.service = service;
    }

    @Scheduled(cron = "0 0 1 * * *")
    public void nightly() {
        runAll();
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onStart() {
        runAll();
    }

    void runAll() {
        List<Long> ids = rules.findByActiveTrueAndNextDateLessThanEqual(LocalDate.now())
                .stream().map(RecurringRule::getId).toList();
        int total = 0;
        for (Long id : ids) {
            try {
                total += service.runRule(id);
            } catch (RuntimeException e) {
                log.warn("Recurring rule {} failed: {}", id, e.toString());
            }
        }
        if (total > 0) {
            log.info("Recurring transactions created: {}", total);
        }
    }
}
