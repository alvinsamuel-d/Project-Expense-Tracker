package com.example.expensetracker.model;

import com.example.expensetracker.crypto.EncryptedBigDecimalConverter;
import jakarta.persistence.*;

import java.math.BigDecimal;

/** What one member owes for one group expense. */
@Entity
@Table(name = "group_shares", indexes = @Index(name = "idx_gshare_expense", columnList = "expense_id"))
public class GroupShare {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "expense_id", nullable = false)
    private GroupExpense expense;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Convert(converter = EncryptedBigDecimalConverter.class)
    @Column(name = "amount_enc", nullable = false, length = 120)
    private BigDecimal amount;

    protected GroupShare() { }

    public GroupShare(GroupExpense expense, User user, BigDecimal amount) {
        this.expense = expense;
        this.user = user;
        this.amount = amount;
    }

    public Long getId() { return id; }
    public GroupExpense getExpense() { return expense; }
    public User getUser() { return user; }
    public BigDecimal getAmount() { return amount; }
}
