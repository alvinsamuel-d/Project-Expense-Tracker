package com.example.expensetracker.config;

import com.example.expensetracker.dto.ErrorResponse;
import com.example.expensetracker.repository.UserRepository;
import com.example.expensetracker.security.JwtAuthFilter;
import com.example.expensetracker.security.JwtUtil;
import com.example.expensetracker.service.SessionService;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

import java.io.IOException;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http, JwtUtil jwtUtil, UserRepository users,
                                           SessionService sessions, ObjectMapper mapper) throws Exception {
        http
                .csrf(csrf -> csrf.disable())            // stateless API with bearer tokens, no cookies
                .cors(Customizer.withDefaults())          // uses the CorsConfigurationSource bean
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(a -> a
                        .requestMatchers("/api/v1/auth/register", "/api/v1/auth/login", "/api/v1/auth/2fa/verify",
                                "/api/v1/auth/forgot-pin", "/api/v1/auth/reset-pin").permitAll()
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                        .anyRequest().authenticated())
                .exceptionHandling(e -> e
                        .authenticationEntryPoint((req, res, ex) ->
                                writeError(res, mapper, HttpStatus.UNAUTHORIZED, "Missing or expired token"))
                        .accessDeniedHandler((req, res, ex) ->
                                writeError(res, mapper, HttpStatus.FORBIDDEN, "Not allowed for this role")))
                // Created here (not as a bean) so Spring Boot does not also register it as a servlet filter.
                .addFilterBefore(new JwtAuthFilter(jwtUtil, users, sessions), UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    private static void writeError(HttpServletResponse res, ObjectMapper mapper, HttpStatus status, String message)
            throws IOException {
        res.setStatus(status.value());
        res.setContentType(MediaType.APPLICATION_JSON_VALUE);
        mapper.writeValue(res.getOutputStream(), new ErrorResponse(status.value(), status.getReasonPhrase(), message));
    }
}
