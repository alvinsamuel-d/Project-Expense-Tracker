package com.example.expensetracker.model;

import com.example.expensetracker.crypto.EncryptedStringConverter;
import jakarta.persistence.*;

import java.time.Instant;

/** A receipt photo. The image bytes (base64) are encrypted with AES-256-GCM before they reach the database. */
@Entity
@Table(name = "receipts",
        uniqueConstraints = @UniqueConstraint(name = "uk_receipt_txn", columnNames = "transaction_id"))
public class Receipt {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "transaction_id", nullable = false)
    private Transaction transaction;

    @Column(name = "content_type", nullable = false, length = 20)
    private String contentType;

    @Column(name = "size_bytes", nullable = false)
    private int sizeBytes;

    @Convert(converter = EncryptedStringConverter.class)
    @Column(name = "data_enc", nullable = false, columnDefinition = "LONGTEXT")
    private String data;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public Transaction getTransaction() { return transaction; }
    public void setTransaction(Transaction transaction) { this.transaction = transaction; }
    public String getContentType() { return contentType; }
    public void setContentType(String contentType) { this.contentType = contentType; }
    public int getSizeBytes() { return sizeBytes; }
    public void setSizeBytes(int sizeBytes) { this.sizeBytes = sizeBytes; }
    public String getData() { return data; }
    public void setData(String data) { this.data = data; }
    public Instant getCreatedAt() { return createdAt; }
}
