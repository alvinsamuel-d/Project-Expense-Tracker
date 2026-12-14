package com.example.expensetracker.controller;

import com.example.expensetracker.dto.UserResponse;
import com.example.expensetracker.service.UserLookup;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

@RestController
@RequestMapping("/api/v1/users")
public class UserController {

    private final UserLookup users;

    public UserController(UserLookup users) {
        this.users = users;
    }

    @GetMapping("/me")
    public UserResponse me(Principal principal) {
        return UserResponse.from(users.require(principal.getName()));
    }
}
