package com.example.expensetracker.service;

import com.example.expensetracker.dto.LoginRequest;
import com.example.expensetracker.dto.RegisterRequest;
import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.exception.ConflictException;
import com.example.expensetracker.model.Role;
import com.example.expensetracker.model.User;
import com.example.expensetracker.model.UserSession;
import com.example.expensetracker.repository.LoginEventRepository;
import com.example.expensetracker.repository.UserRepository;
import com.example.expensetracker.security.ClientInfo;
import com.example.expensetracker.security.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AuthServiceTest {

    @Mock UserRepository users;
    @Mock CategoryService categories;
    @Mock SessionService sessions;
    @Mock LoginEventRepository events;
    @Mock AuditService audit;

    private final ClientInfo client = ClientInfo.system();

    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(4); // low cost: fast tests
    private AuthService service;
    private User user;

    @BeforeEach
    void setUp() {
        JwtUtil jwt = new JwtUtil("test-secret-test-secret-test-secret-123", 60_000);
        service = new AuthService(users, encoder, jwt, categories, sessions, events, new TotpService(), audit, 3, 15);
        user = new User();
        user.setName("Asha");
        user.setEmail("asha@example.com");
        user.setPasswordHash(encoder.encode("1234"));
        user.setRole(Role.USER);
        when(users.findByEmail("asha@example.com")).thenReturn(Optional.of(user));
        when(users.save(any(User.class))).thenAnswer(i -> i.getArgument(0));
        when(sessions.create(any(User.class), any(ClientInfo.class))).thenAnswer(i -> new UserSession(i.getArgument(0), null, null));
    }

    @Test
    void correctPinReturnsToken() {
        var res = service.login(new LoginRequest("  ASHA@example.com ", "1234"), client);
        assertNotNull(res.token());
        assertEquals("Asha", res.user().name());
    }

    @Test
    void wrongPinIsUnauthorizedAndUnknownEmailLooksTheSame() {
        ApiException wrong = assertThrows(ApiException.class, () -> service.login(new LoginRequest("asha@example.com", "9999"), client));
        assertEquals(HttpStatus.UNAUTHORIZED, wrong.getStatus());
        when(users.findByEmail("nobody@example.com")).thenReturn(Optional.empty());
        ApiException unknown = assertThrows(ApiException.class, () -> service.login(new LoginRequest("nobody@example.com", "1234"), client));
        assertEquals(wrong.getMessage(), unknown.getMessage());
    }

    @Test
    void accountLocksAfterTooManyFailures() {
        for (int i = 0; i < 3; i++) {
            assertThrows(ApiException.class, () -> service.login(new LoginRequest("asha@example.com", "0000"), client));
        }
        ApiException locked = assertThrows(ApiException.class, () -> service.login(new LoginRequest("asha@example.com", "1234"), client));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, locked.getStatus());
    }

    @Test
    void blockedUserCannotLogIn() {
        user.setActive(false);
        ApiException ex = assertThrows(ApiException.class, () -> service.login(new LoginRequest("asha@example.com", "1234"), client));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    @Test
    void registerRejectsDuplicateEmailAndCreatesDefaultCategories() {
        when(users.existsByEmail("asha@example.com")).thenReturn(true);
        assertThrows(ConflictException.class, () -> service.register(new RegisterRequest("Asha", "asha@example.com", "1234")));

        when(users.existsByEmail("new@example.com")).thenReturn(false);
        var res = service.register(new RegisterRequest(" New ", "NEW@example.com", "4321"));
        assertEquals("new@example.com", res.user().email());
        verify(categories).createDefaults(any(User.class));
    }
}
