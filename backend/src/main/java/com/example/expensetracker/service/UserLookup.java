package com.example.expensetracker.service;

import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.model.User;
import com.example.expensetracker.repository.UserRepository;
import org.springframework.stereotype.Component;

/** Resolves the logged-in user (the JWT subject) to a database row. */
@Component
public class UserLookup {

    private final UserRepository users;

    public UserLookup(UserRepository users) {
        this.users = users;
    }

    public User require(String email) {
        return users.findByEmail(email)
                .filter(User::isActive)
                .orElseThrow(() -> ApiException.unauthorized("Account not found or blocked"));
    }
}
