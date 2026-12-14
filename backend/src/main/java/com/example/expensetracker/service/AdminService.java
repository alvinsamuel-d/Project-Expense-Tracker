package com.example.expensetracker.service;

import com.example.expensetracker.dto.AdminDtos.AdminStats;
import com.example.expensetracker.dto.AdminDtos.AdminUserRow;
import com.example.expensetracker.dto.AdminDtos.CreatedUser;
import com.example.expensetracker.dto.AdminDtos.CreateUserRequest;
import com.example.expensetracker.dto.AuditLogResponse;
import com.example.expensetracker.dto.PageResponse;
import com.example.expensetracker.dto.UserResponse;
import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.exception.ResourceNotFoundException;
import com.example.expensetracker.model.Role;
import com.example.expensetracker.model.User;
import com.example.expensetracker.repository.TransactionRepository;
import com.example.expensetracker.repository.UserRepository;
import com.example.expensetracker.repository.UserSessionRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;

@Service
public class AdminService {

    private final UserRepository users;
    private final UserDataCleaner cleaner;
    private final PinResetService pinReset;
    private final SessionService sessions;
    private final AuditService audit;
    private final TransactionRepository transactions;
    private final UserSessionRepository sessionRepo;
    private final CategoryService categories;
    private final PasswordEncoder encoder;
    private final ReminderService reminders;
    private final SecureRandom random = new SecureRandom();

    public AdminService(UserRepository users, UserDataCleaner cleaner, PinResetService pinReset,
                        SessionService sessions, AuditService audit, TransactionRepository transactions,
                        UserSessionRepository sessionRepo, CategoryService categories, PasswordEncoder encoder,
                        ReminderService reminders) {
        this.transactions = transactions;
        this.sessionRepo = sessionRepo;
        this.categories = categories;
        this.encoder = encoder;
        this.reminders = reminders;
        this.users = users;
        this.cleaner = cleaner;
        this.pinReset = pinReset;
        this.sessions = sessions;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<UserResponse> listUsers() {
        return users.findAll().stream().map(UserResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public AdminStats stats() {
        List<User> all = users.findAll();
        Instant monthAgo = Instant.now().minus(30, ChronoUnit.DAYS);
        long active = all.stream().filter(User::isActive).count();
        long open = all.stream().mapToLong(u -> sessionRepo.countByUserIdAndRevokedFalse(u.getId())).sum();
        return new AdminStats(all.size(), active, all.size() - active,
                all.stream().filter(u -> u.getRole() == Role.ADMIN).count(),
                all.stream().filter(u -> u.getCreatedAt() != null && u.getCreatedAt().isAfter(monthAgo)).count(),
                all.stream().filter(User::isTotpEnabled).count(),
                transactions.count(), open);
    }

    @Transactional(readOnly = true)
    public List<AdminUserRow> userRows() {
        Instant now = Instant.now();
        return users.findAll().stream().map(u -> new AdminUserRow(u.getId(), u.getName(), u.getEmail(), u.getRole().name(),
                u.isActive(), u.getCreatedAt(), u.isTotpEnabled(), u.isMustChangePin(),
                u.getLockedUntil() != null && u.getLockedUntil().isAfter(now), u.getFailedAttempts(),
                transactions.countByUserId(u.getId()), sessionRepo.countByUserIdAndRevokedFalse(u.getId()))).toList();
    }

    /** Creates an account with a random temporary PIN that must be changed at the first sign-in. */
    @Transactional
    public CreatedUser createUser(String adminEmail, CreateUserRequest req) {
        String email = req.email().trim().toLowerCase(Locale.ROOT);
        if (users.existsByEmail(email)) {
            throw ApiException.badRequest("An account with this email already exists");
        }
        String temp = String.format("%06d", random.nextInt(1_000_000));
        User user = new User();
        user.setName(req.name().trim());
        user.setEmail(email);
        user.setPasswordHash(encoder.encode(temp));
        user.setRole("ADMIN".equalsIgnoreCase(req.role()) ? Role.ADMIN : Role.USER);
        user.setMustChangePin(true);
        user = users.save(user);
        categories.createDefaults(user);
        audit.log(adminEmail, "USER_CREATED", email, "Role " + user.getRole() + ", temporary PIN issued");
        return new CreatedUser(UserResponse.from(user), temp);
    }

    /** Promotes a user to admin or turns an admin back into a normal user. Not allowed on yourself. */
    @Transactional
    public UserResponse setRole(String adminEmail, Long id, boolean admin) {
        User target = users.findById(id).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        if (target.getEmail().equals(adminEmail)) {
            throw ApiException.badRequest("You cannot change your own role");
        }
        target.setRole(admin ? Role.ADMIN : Role.USER);
        UserResponse saved = UserResponse.from(users.save(target));
        sessions.revokeAll(target.getId());
        audit.log(adminEmail, admin ? "USER_PROMOTED" : "USER_DEMOTED", target.getEmail(), null);
        return saved;
    }

    @Transactional
    public UserResponse unlock(String adminEmail, Long id) {
        User target = requireTarget(adminEmail, id);
        target.setFailedAttempts(0);
        target.setLockedUntil(null);
        UserResponse saved = UserResponse.from(users.save(target));
        audit.log(adminEmail, "USER_UNLOCKED", target.getEmail(), null);
        return saved;
    }

    @Transactional
    public void signOutEverywhere(String adminEmail, Long id) {
        User target = requireTarget(adminEmail, id);
        sessions.revokeAll(target.getId());
        audit.log(adminEmail, "USER_SIGNED_OUT", target.getEmail(), "All sessions ended");
    }

    /** Runs the reminder job now instead of waiting for 09:00. Returns how many emails were sent. */
    public int sendRemindersNow(String adminEmail) {
        int sent = reminders.runDaily();
        audit.log(adminEmail, "REMINDERS_RUN", null, sent + " reminder emails");
        return sent;
    }

    @Transactional
    public UserResponse setActive(String adminEmail, Long id, boolean active) {
        User target = requireTarget(adminEmail, id);
        target.setActive(active);
        if (active) {
            target.setFailedAttempts(0);
            target.setLockedUntil(null);
        } else {
            sessions.revokeAll(target.getId());
        }
        UserResponse saved = UserResponse.from(users.save(target));
        audit.log(adminEmail, active ? "USER_UNBLOCKED" : "USER_BLOCKED", target.getEmail(), null);
        return saved;
    }

    /** Deletes the account and everything it owns. */
    @Transactional
    public void delete(String adminEmail, Long id) {
        User target = requireTarget(adminEmail, id);
        String email = target.getEmail();
        cleaner.deleteAllFor(id);
        users.delete(target);
        audit.log(adminEmail, "USER_DELETED", email, "Account and all data deleted");
    }

    /** Sets a temporary PIN and returns it once, so the admin can pass it on. */
    @Transactional
    public String resetPin(String adminEmail, Long id) {
        User target = requireTarget(adminEmail, id);
        return pinReset.adminReset(target, adminEmail);
    }

    @Transactional(readOnly = true)
    public PageResponse<AuditLogResponse> auditLog(int page, int size) {
        return audit.page(page, size);
    }

    private User requireTarget(String adminEmail, Long id) {
        User target = users.findById(id).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        if (target.getEmail().equals(adminEmail)) {
            throw ApiException.badRequest("You cannot block, reset or delete your own account here");
        }
        if (target.getRole() == Role.ADMIN) {
            throw ApiException.badRequest("Admin accounts cannot be blocked, reset or deleted here");
        }
        return target;
    }
}
