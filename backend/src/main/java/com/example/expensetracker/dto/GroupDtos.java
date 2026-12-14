package com.example.expensetracker.dto;

import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public final class GroupDtos {

    private GroupDtos() { }

    public record CreateGroupRequest(@NotBlank @Size(max = 100) String name) { }

    public record AddMemberRequest(@NotBlank @Email @Size(max = 150) String email) { }

    public record GroupExpenseRequest(
            @NotNull @DecimalMin("0.01") @DecimalMax("9999999999.99") @Digits(integer = 10, fraction = 2) BigDecimal amount,
            @NotBlank @Size(max = 255) String description,
            @NotNull LocalDate expenseDate,
            Long paidById,
            List<Long> splitAmong) { }

    public record SettleRequest(
            @NotNull Long toUserId,
            @NotNull @DecimalMin("0.01") @DecimalMax("9999999999.99") @Digits(integer = 10, fraction = 2) BigDecimal amount,
            LocalDate settledOn) { }

    public record GroupSummary(Long id, String name, int members, BigDecimal myBalance) { }

    public record MemberView(Long userId, String name, String email, BigDecimal balance) { }

    public record ShareView(Long userId, String name, BigDecimal amount) { }

    public record ExpenseView(Long id, BigDecimal amount, String description, LocalDate expenseDate,
                              Long paidById, String paidBy, List<ShareView> shares) { }

    public record SettlementView(Long id, Long fromUserId, String from, Long toUserId, String to,
                                 BigDecimal amount, LocalDate settledOn) { }

    public record Payment(Long fromUserId, String from, Long toUserId, String to, BigDecimal amount) { }

    public record GroupDetail(Long id, String name, Long ownerId, Long myUserId, List<MemberView> members,
                              List<ExpenseView> expenses, List<SettlementView> settlements, List<Payment> settleUp) { }
}
