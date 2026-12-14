package com.example.expensetracker.model;

import com.example.expensetracker.crypto.EncryptedBigDecimalConverter;
import com.example.expensetracker.crypto.EncryptedStringConverter;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/**
 * One income or expense entry. The amount and the note are stored encrypted (AES-256-GCM);
 * the date, type, category and payment mode stay readable so the database can filter by them.
 */
@Entity
@Table(name = "transactions",
        indexes = @Index(name = "idx_txn_user_date", columnList = "user_id, txn_date"),
        uniqueConstraints = @UniqueConstraint(name = "uk_txn_user_ref", columnNames = {"user_id", "source_ref"}))
public class Transaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @Convert(converter = EncryptedBigDecimalConverter.class)
    @Column(name = "amount_enc", nullable = false, length = 120)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private TxnType type;

    @Column(name = "txn_date", nullable = false)
    private LocalDate txnDate;

    @Convert(converter = EncryptedStringConverter.class)
    @Column(name = "note_enc", length = 1600)
    private String note;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_mode", nullable = false, length = 10)
    private PaymentMode paymentMode = PaymentMode.OTHER;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private TxnSource source = TxnSource.MANUAL;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "account_id")
    private Account account;

    /** True when a receipt photo is attached (kept here so lists do not need an extra query). */
    @Column(name = "has_receipt", nullable = false)
    private boolean hasReceipt = false;

    /** Foreign-currency entry: 3-letter code, or null for the base currency (INR). amount is always in the base currency. */
    @Column(length = 3)
    private String currency;

    @Convert(converter = EncryptedBigDecimalConverter.class)
    @Column(name = "original_amount_enc", length = 120)
    private BigDecimal originalAmount;

    @Column(name = "fx_rate", precision = 18, scale = 6)
    private BigDecimal fxRate;

    /** SHA-256 based fingerprint of the SMS this entry came from; prevents importing the same SMS twice. */
    @Column(name = "source_ref", length = 64)
    private String sourceRef;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public Category getCategory() { return category; }
    public void setCategory(Category category) { this.category = category; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public TxnType getType() { return type; }
    public void setType(TxnType type) { this.type = type; }
    public LocalDate getTxnDate() { return txnDate; }
    public void setTxnDate(LocalDate txnDate) { this.txnDate = txnDate; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public PaymentMode getPaymentMode() { return paymentMode; }
    public void setPaymentMode(PaymentMode paymentMode) { this.paymentMode = paymentMode; }
    public TxnSource getSource() { return source; }
    public void setSource(TxnSource source) { this.source = source; }
    public String getSourceRef() { return sourceRef; }
    public void setSourceRef(String sourceRef) { this.sourceRef = sourceRef; }
    public Account getAccount() { return account; }
    public void setAccount(Account account) { this.account = account; }
    public boolean isHasReceipt() { return hasReceipt; }
    public void setHasReceipt(boolean hasReceipt) { this.hasReceipt = hasReceipt; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public BigDecimal getOriginalAmount() { return originalAmount; }
    public void setOriginalAmount(BigDecimal originalAmount) { this.originalAmount = originalAmount; }
    public BigDecimal getFxRate() { return fxRate; }
    public void setFxRate(BigDecimal fxRate) { this.fxRate = fxRate; }
    public Instant getCreatedAt() { return createdAt; }
}
