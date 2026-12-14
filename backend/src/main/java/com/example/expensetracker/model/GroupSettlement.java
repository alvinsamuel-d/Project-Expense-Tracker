package com.example.expensetracker.model;

import com.example.expensetracker.crypto.EncryptedBigDecimalConverter;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/** "from" paid "to" back some of what they owed. */
@Entity
@Table(name = "group_settlements", indexes = @Index(name = "idx_gsettle_group", columnList = "group_id"))
public class GroupSettlement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "group_id", nullable = false)
    private ExpenseGroup group;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "from_user_id", nullable = false)
    private User fromUser;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "to_user_id", nullable = false)
    private User toUser;

    @Convert(converter = EncryptedBigDecimalConverter.class)
    @Column(name = "amount_enc", nullable = false, length = 120)
    private BigDecimal amount;

    @Column(name = "settled_on", nullable = false)
    private LocalDate settledOn;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public ExpenseGroup getGroup() { return group; }
    public void setGroup(ExpenseGroup group) { this.group = group; }
    public User getFromUser() { return fromUser; }
    public void setFromUser(User fromUser) { this.fromUser = fromUser; }
    public User getToUser() { return toUser; }
    public void setToUser(User toUser) { this.toUser = toUser; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public LocalDate getSettledOn() { return settledOn; }
    public void setSettledOn(LocalDate settledOn) { this.settledOn = settledOn; }
    public Instant getCreatedAt() { return createdAt; }
}
