package com.example.expensetracker.security;

import com.example.expensetracker.model.User;
import com.example.expensetracker.repository.UserRepository;
import com.example.expensetracker.service.SessionService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Optional;

/**
 * Reads "Authorization: Bearer ...", checks the JWT, then checks the server-side session (so "sign out",
 * "sign out other devices" and PIN changes work at once) and that the user is still active.
 */
public class JwtAuthFilter extends OncePerRequestFilter {

    /** Request attribute holding the id of the current session. */
    public static final String SESSION_ATTR = "et.sessionId";

    private final JwtUtil jwtUtil;
    private final UserRepository users;
    private final SessionService sessions;

    public JwtAuthFilter(JwtUtil jwtUtil, UserRepository users, SessionService sessions) {
        this.jwtUtil = jwtUtil;
        this.users = users;
        this.sessions = sessions;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        User user = null;
        String sessionId = null;
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            Optional<JwtUtil.TokenInfo> info = jwtUtil.parse(header.substring(7).trim());
            if (info.isPresent() && info.get().purpose() == null && info.get().sessionId() != null) {
                User candidate = users.findByEmail(info.get().email()).filter(User::isActive).orElse(null);
                if (candidate != null && sessions.validateAndTouch(info.get().sessionId(), candidate.getId())) {
                    user = candidate;
                    sessionId = info.get().sessionId();
                }
            }
        }
        if (user != null) {
            if (user.isMustChangePin() && !allowedBeforePinChange(request.getRequestURI())) {
                response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                response.setContentType("application/json");
                response.setCharacterEncoding(StandardCharsets.UTF_8.name());
                response.getWriter().write("{\"status\":403,\"error\":\"Forbidden\",\"message\":\"You must change your PIN before continuing\"}");
                return;
            }
            var auth = new UsernamePasswordAuthenticationToken(
                    user.getEmail(), null, List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().name())));
            SecurityContextHolder.getContext().setAuthentication(auth);
            request.setAttribute(SESSION_ATTR, sessionId);
        }
        chain.doFilter(request, response);
    }

    private static boolean allowedBeforePinChange(String uri) {
        return uri.endsWith("/auth/change-pin") || uri.endsWith("/auth/logout") || uri.endsWith("/users/me");
    }
}
