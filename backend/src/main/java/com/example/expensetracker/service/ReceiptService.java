package com.example.expensetracker.service;

import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.exception.ResourceNotFoundException;
import com.example.expensetracker.model.Receipt;
import com.example.expensetracker.model.Transaction;
import com.example.expensetracker.model.User;
import com.example.expensetracker.repository.ReceiptRepository;
import com.example.expensetracker.repository.TransactionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Base64;

/** Receipt photos. The image is checked by its first bytes (not the file name) and stored encrypted. */
@Service
public class ReceiptService {

    public static final int MAX_BYTES = 3 * 1024 * 1024;

    public record Image(String contentType, byte[] bytes) { }

    private final ReceiptRepository receipts;
    private final TransactionRepository transactions;
    private final UserLookup users;

    public ReceiptService(ReceiptRepository receipts, TransactionRepository transactions, UserLookup users) {
        this.receipts = receipts;
        this.transactions = transactions;
        this.users = users;
    }

    @Transactional
    public void save(String email, Long transactionId, byte[] bytes) {
        User u = users.require(email);
        Transaction t = transactions.findByIdAndUserId(transactionId, u.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Transaction not found"));
        if (bytes == null || bytes.length == 0) {
            throw ApiException.badRequest("Choose an image file");
        }
        if (bytes.length > MAX_BYTES) {
            throw ApiException.badRequest("The image is larger than 3 MB");
        }
        String type = sniff(bytes);
        if (type == null) {
            throw ApiException.badRequest("Only JPEG, PNG or WebP images can be attached");
        }
        Receipt r = receipts.findByTransactionIdAndUserId(transactionId, u.getId()).orElseGet(Receipt::new);
        r.setUser(u);
        r.setTransaction(t);
        r.setContentType(type);
        r.setSizeBytes(bytes.length);
        r.setData(Base64.getEncoder().encodeToString(bytes));
        receipts.save(r);
        t.setHasReceipt(true);
        transactions.save(t);
    }

    @Transactional(readOnly = true)
    public Image get(String email, Long transactionId) {
        User u = users.require(email);
        Receipt r = receipts.findByTransactionIdAndUserId(transactionId, u.getId())
                .orElseThrow(() -> new ResourceNotFoundException("No receipt attached"));
        return new Image(r.getContentType(), Base64.getDecoder().decode(r.getData()));
    }

    @Transactional
    public void delete(String email, Long transactionId) {
        User u = users.require(email);
        Transaction t = transactions.findByIdAndUserId(transactionId, u.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Transaction not found"));
        receipts.deleteByTransactionId(transactionId);
        t.setHasReceipt(false);
        transactions.save(t);
    }

    /** Returns the real image type from the file's first bytes, or null when it is not a supported image. */
    static String sniff(byte[] b) {
        if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        if (b.length >= 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G'
                && b[4] == 0x0D && b[5] == 0x0A && b[6] == 0x1A && b[7] == 0x0A) {
            return "image/png";
        }
        if (b.length >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') {
            return "image/webp";
        }
        return null;
    }
}
