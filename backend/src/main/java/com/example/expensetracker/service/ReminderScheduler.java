package com.example.expensetracker.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Runs the reminder check every morning at 09:00 (time zone: app.reminders.zone, default Asia/Kolkata). */
@Component
public class ReminderScheduler {

    private final ReminderService service;
    private final boolean enabled;

    public ReminderScheduler(ReminderService service, @Value("${app.reminders.enabled:true}") boolean enabled) {
        this.service = service;
        this.enabled = enabled;
    }

    @Scheduled(cron = "0 0 9 * * *", zone = "${app.reminders.zone:Asia/Kolkata}")
    public void daily() {
        if (enabled) {
            service.runDaily();
        }
    }
}
