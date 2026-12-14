package com.example.expensetracker.model;

import com.example.expensetracker.crypto.EncryptedBigDecimalConverter;
import jakarta.persistence.*;

import java.math.BigDecimal;

/** Cash, a bank account, a card or a wallet. A credit card normally runs negative: the negative part is what is due. */
@Entity
@Table(name = "accounts",
        uniqueConstraints = @UniqueConstraint(name = "uk_account_user_name", columnNames = {"user_id", "name"}))
public class Account {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, length = 80)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 15)
    private AccountType type;

    @Convert(converter = EncryptedBigDecimalConverter.class)
    @Column(name = "opening_balance_enc", nullable = false, length = 120)
    private BigDecimal openingBalance = BigDecimal.ZERO;

    @Convert(converter = EncryptedBigDecimalConverter.class)
    @Column(name = "credit_limit_enc", length = 120)
    private BigDecimal creditLimit;

    /** Day of the month the card bill is due (1-28), for credit cards. */
    @Column(name = "due_day")
    private Integer dueDay;

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public AccountType getType() { return type; }
    public void setType(AccountType type) { this.type = type; }
    public BigDecimal getOpeningBalance() { return openingBalance; }
    public void setOpeningBalance(BigDecimal openingBalance) { this.openingBalance = openingBalance; }
    public BigDecimal getCreditLimit() { return creditLimit; }
    public void setCreditLimit(BigDecimal creditLimit) { this.creditLimit = creditLimit; }
    public Integer getDueDay() { return dueDay; }
    public void setDueDay(Integer dueDay) { this.dueDay = dueDay; }
}
