package com.example.expensetracker.service;

import com.example.expensetracker.dto.FeatureDtos.CategoryRuleRequest;
import com.example.expensetracker.dto.FeatureDtos.CategoryRuleResponse;
import com.example.expensetracker.exception.ResourceNotFoundException;
import com.example.expensetracker.model.CategoryRule;
import com.example.expensetracker.model.User;
import com.example.expensetracker.repository.CategoryRepository;
import com.example.expensetracker.repository.CategoryRuleRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;

@Service
public class CategoryRuleService {

    private final CategoryRuleRepository rules;
    private final CategoryRepository categories;
    private final UserLookup users;

    public CategoryRuleService(CategoryRuleRepository rules, CategoryRepository categories, UserLookup users) {
        this.rules = rules;
        this.categories = categories;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public List<CategoryRuleResponse> list(String email) {
        User u = users.require(email);
        return rules.findByUserId(u.getId()).stream().map(CategoryRuleResponse::from).toList();
    }

    /** Creates the rule, or points an existing rule for the same keyword at the new category. */
    @Transactional
    public CategoryRuleResponse save(String email, CategoryRuleRequest req) {
        User u = users.require(email);
        String keyword = req.keyword().trim().toLowerCase(Locale.ROOT);
        if (keyword.length() < 2) {
            throw com.example.expensetracker.exception.ApiException.badRequest("Keyword is too short");
        }
        var category = categories.findByIdAndUserId(req.categoryId(), u.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
        CategoryRule rule = rules.findByUserIdAndKeyword(u.getId(), keyword).orElseGet(CategoryRule::new);
        rule.setUser(u);
        rule.setKeyword(keyword);
        rule.setCategory(category);
        return CategoryRuleResponse.from(rules.save(rule));
    }

    @Transactional
    public void delete(String email, Long id) {
        User u = users.require(email);
        CategoryRule r = rules.findByIdAndUserId(id, u.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Rule not found"));
        rules.delete(r);
    }
}
