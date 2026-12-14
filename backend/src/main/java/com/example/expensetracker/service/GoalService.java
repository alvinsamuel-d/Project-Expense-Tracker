package com.example.expensetracker.service;

import com.example.expensetracker.dto.FeatureDtos.*;
import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.exception.ResourceNotFoundException;
import com.example.expensetracker.model.Goal;
import com.example.expensetracker.model.User;
import com.example.expensetracker.repository.GoalRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Service
public class GoalService {

    private final GoalRepository goals;
    private final UserLookup users;

    public GoalService(GoalRepository goals, UserLookup users) {
        this.goals = goals;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public List<GoalResponse> list(String email) {
        User u = users.require(email);
        return goals.findByUserIdOrderByCreatedAtAsc(u.getId()).stream().map(g -> toResponse(g, LocalDate.now())).toList();
    }

    @Transactional
    public GoalResponse create(String email, GoalRequest req) {
        User u = users.require(email);
        Goal g = new Goal();
        g.setUser(u);
        fill(g, req);
        return toResponse(goals.save(g), LocalDate.now());
    }

    @Transactional
    public GoalResponse update(String email, Long id, GoalRequest req) {
        Goal g = find(email, id);
        fill(g, req);
        return toResponse(goals.save(g), LocalDate.now());
    }

    /** Adds (or with a negative amount, takes back) money saved towards the goal. */
    @Transactional
    public GoalResponse contribute(String email, Long id, ContributeRequest req) {
        Goal g = find(email, id);
        BigDecimal next = g.getSavedAmount().add(req.amount());
        if (next.signum() < 0) {
            throw ApiException.badRequest("You cannot take back more than you have saved");
        }
        g.setSavedAmount(next);
        return toResponse(goals.save(g), LocalDate.now());
    }

    @Transactional
    public void delete(String email, Long id) {
        goals.delete(find(email, id));
    }

    private Goal find(String email, Long id) {
        User u = users.require(email);
        return goals.findByIdAndUserId(id, u.getId()).orElseThrow(() -> new ResourceNotFoundException("Goal not found"));
    }

    private void fill(Goal g, GoalRequest req) {
        g.setName(req.name().trim());
        g.setTargetAmount(req.targetAmount());
        g.setTargetDate(req.targetDate());
    }

    static GoalResponse toResponse(Goal g, LocalDate today) {
        BigDecimal target = g.getTargetAmount();
        BigDecimal saved = g.getSavedAmount();
        BigDecimal remaining = target.subtract(saved).max(BigDecimal.ZERO);
        int percent = target.signum() == 0 ? 0
                : Math.min(100, saved.multiply(BigDecimal.valueOf(100)).divide(target, 0, RoundingMode.DOWN).intValue());
        boolean done = remaining.signum() == 0;
        BigDecimal monthly = null;
        if (!done && g.getTargetDate() != null && g.getTargetDate().isAfter(today)) {
            long months = Math.max(1, ChronoUnit.MONTHS.between(today.withDayOfMonth(1), g.getTargetDate().withDayOfMonth(1)));
            monthly = remaining.divide(BigDecimal.valueOf(months), 0, RoundingMode.CEILING);
        }
        return new GoalResponse(g.getId(), g.getName(), target, saved, g.getTargetDate(), percent, remaining, monthly, done);
    }
}
