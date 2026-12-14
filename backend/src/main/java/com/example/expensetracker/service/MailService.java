package com.example.expensetracker.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class MailService {

    private static final Logger log = LoggerFactory.getLogger(MailService.class);

    private final ObjectProvider<JavaMailSender> sender;
    private final boolean enabled;
    private final String from;
    private final boolean logLinks;

    public MailService(ObjectProvider<JavaMailSender> sender,
                       @Value("${app.mail.enabled:false}") boolean enabled,
                       @Value("${app.mail.from:no-reply@expense.app}") String from,
                       @Value("${app.mail.log-links:false}") boolean logLinks) {
        this.sender = sender;
        this.enabled = enabled;
        this.from = from;
        this.logLinks = logLinks;
    }

    /** Monthly "update your budget and balances" nudge. */
    public void sendReminder(String to, String name, String subject, java.util.List<String> todo, String link) {
        StringBuilder body = new StringBuilder("Hi ").append(name == null || name.isBlank() ? "there" : name).append(",\n\n")
                .append("A quick check-in from Expense Tracker:\n\n");
        for (String t : todo) {
            body.append(" - ").append(t).append('\n');
        }
        body.append("\nOpen the app: ").append(link)
                .append("\n\nYou can turn these emails off in the app under Settings.");
        if (logLinks) {
            log.info("DEV ONLY - reminder email to {}: {}", to, body.toString().replace('\n', ' '));
        }
        if (!enabled) {
            return;
        }
        JavaMailSender mailSender = sender.getIfAvailable();
        if (mailSender == null) {
            log.warn("MAIL_ENABLED is true but no mail server is configured (set MAIL_HOST, MAIL_USER, MAIL_PASSWORD)");
            return;
        }
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(from);
            message.setTo(to);
            message.setSubject(subject);
            message.setText(body.toString());
            mailSender.send(message);
        } catch (MailException e) {
            log.error("Could not send the reminder email: {}", e.getClass().getSimpleName());
        }
    }

    public void sendPinReset(String to, String link) {
        if (logLinks) {
            // Development only (app.mail.log-links). Never enable in production: anyone reading the log could reset a PIN.
            log.info("DEV ONLY - PIN reset link for {}: {}", to, link);
        }
        if (!enabled) {
            return;
        }
        JavaMailSender mailSender = sender.getIfAvailable();
        if (mailSender == null) {
            log.warn("MAIL_ENABLED is true but no mail server is configured (set MAIL_HOST, MAIL_USER, MAIL_PASSWORD)");
            return;
        }
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(from);
            message.setTo(to);
            message.setSubject("Reset your Expense Tracker PIN");
            message.setText("Someone asked to reset the PIN for your Expense Tracker account.\n\n"
                    + "Open this link within 30 minutes to choose a new PIN:\n" + link + "\n\n"
                    + "If you did not ask for this, ignore this email. Your PIN stays the same.");
            mailSender.send(message);
        } catch (MailException e) {
            log.error("Could not send the PIN reset email: {}", e.getClass().getSimpleName());
        }
    }
}
