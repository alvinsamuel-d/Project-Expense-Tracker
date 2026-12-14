package com.example.expensetracker.service;

import com.example.expensetracker.dto.ParsedTransaction;
import com.example.expensetracker.model.PaymentMode;
import com.example.expensetracker.model.TxnType;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Reads bank / card / UPI text messages (Indian formats such as "Rs.450.50 debited from A/c XX1234 ...")
 * and extracts the amount, direction, date, merchant and payment mode.
 * Rule-based and deterministic: no message text ever leaves the server, and messages that do not
 * describe a completed money movement (OTPs, offers, balance alerts) are rejected.
 * The same rules are implemented in the frontend (src/lib/smsParser.js) for "local" mode.
 */
@Service
public class SmsParserService {

    private static final Pattern AMOUNT =
            Pattern.compile("(?i)(?:rs\\.?|inr|₹)\\s*([0-9][0-9,]*(?:\\.[0-9]{1,2})?)");
    private static final Pattern BALANCE_WORDS =
            Pattern.compile("(?i)\\b(avl|avail\\w*|bal\\w*|limit|outstanding|due)\\b");
    private static final Pattern OTP = Pattern.compile("(?i)\\b(otp|one[- ]time password)\\b");
    private static final Pattern DEBIT = Pattern.compile(
            "(?i)\\b(debited|debit|spent|paid|purchase|purchased|withdrawn|withdrawal|sent|deducted)\\b");
    private static final Pattern CREDIT = Pattern.compile(
            "(?i)\\b(credited|credit|received|deposited|refund|refunded|added)\\b");

    private static final Pattern DATE_ISO = Pattern.compile("\\b(\\d{4})-(\\d{1,2})-(\\d{1,2})\\b");
    private static final Pattern DATE_NUM = Pattern.compile("\\b(\\d{1,2})[-/.](\\d{1,2})[-/.](\\d{4}|\\d{2})\\b");
    private static final Pattern DATE_MON =
            Pattern.compile("(?i)\\b(\\d{1,2})[- ]([a-z]{3})[a-z]*[- ,]*(\\d{4}|\\d{2})\\b");
    private static final String[] MONTHS =
            {"jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"};

    private static final Pattern VPA = Pattern.compile("(?i)\\bVPA\\s+([\\w.\\-]+)@\\w+");
    private static final String MERCHANT_BODY =
            "([A-Za-z0-9][A-Za-z0-9 &'._*\\-]{1,40}?)(?=\\s+(?i:on|via|using|ref|upi|avl|avail|bal|from|dated|for|txn|if|at)\\b|\\s*\\(|[.,;]\\s|[.,;]$|$)";
    private static final Pattern MERCHANT_DEBIT = Pattern.compile("(?i)\\b(?:at|to|towards)\\s+" + MERCHANT_BODY);
    private static final Pattern MERCHANT_CREDIT = Pattern.compile("(?i)\\b(?:by|from)\\s+" + MERCHANT_BODY);
    private static final Pattern BAD_MERCHANT =
            Pattern.compile("(?i)^(a/c|acct|account|your|the|bank|a|an|you|xx|x+\\d*|rs|inr)\\b.*|^\u20B9.*");

    private static final Pattern ACCOUNT = Pattern.compile(
            "(?i)(?:a/c|acct|account|card)(?:\\s*no\\.?)?\\s*(?:ending\\s*)?[:\\-]?\\s*(?:x+|\\*+)?\\s*(\\d{3,4})\\b");

    /** Keyword to category. Names match the default categories created for every new user. */
    private static final Map<String, Pattern> DEBIT_CATEGORIES = new LinkedHashMap<>();
    static {
        DEBIT_CATEGORIES.put("Rent", kw("rent"));
        DEBIT_CATEGORIES.put("Food", kw("swiggy|zomato|restaurant|cafe|coffee|dominos|pizza|kfc|mcdonalds?|blinkit|zepto|bigbasket|grocery|groceries|food|bakery|hotel"));
        DEBIT_CATEGORIES.put("Travel", kw("uber|ola|rapido|irctc|redbus|makemytrip|flight|airlines?|indigo|metro|fuel|petrol|diesel|fastag|toll|bpcl|hpcl|iocl|cab|train"));
        DEBIT_CATEGORIES.put("Entertainment", kw("netflix|spotify|hotstar|prime video|bookmyshow|youtube|movie|pvr|inox"));
        DEBIT_CATEGORIES.put("Health", kw("pharmacy|apollo|medplus|hospital|clinic|medical|1mg|pharmeasy|doctor"));
        DEBIT_CATEGORIES.put("Bills", kw("electricity|tneb|tangedco|bescom|water|gas|recharge|jio|airtel|vodafone|broadband|bsnl|insurance|emi|dth|tata play|postpaid|bills?"));
        DEBIT_CATEGORIES.put("Shopping", kw("amazon|flipkart|myntra|ajio|meesho|nykaa|mall|store|mart"));
    }

    private static Pattern kw(String alternatives) {
        return Pattern.compile("(?i)\\b(" + alternatives + ")\\b");
    }

    /** Parses one message. Returns empty when it is not a completed credit or debit with an amount. */
    public Optional<ParsedTransaction> parse(String message, LocalDate fallbackDate) {
        if (message == null || message.isBlank() || message.length() > 2000) {
            return Optional.empty();
        }
        String text = message.replaceAll("\\s+", " ").trim();
        if (OTP.matcher(text).find()) {
            return Optional.empty();
        }

        BigDecimal amount = findAmount(text);
        if (amount == null || amount.signum() <= 0) {
            return Optional.empty();
        }
        TxnType type = findDirection(text);
        if (type == null) {
            return Optional.empty();
        }

        LocalDate date = findDate(text);
        if (date == null) {
            date = fallbackDate != null ? fallbackDate : LocalDate.now();
        }
        String merchant = findMerchant(text, type);
        PaymentMode mode = findMode(text);
        String account = findAccount(text);
        String category = suggestCategory(text, type);
        String note = merchant != null ? merchant : "SMS transaction";
        return Optional.of(new ParsedTransaction(amount, type, date, merchant, mode, account,
                category, note, fingerprint(text), false));
    }

    /** SHA-256 fingerprint (first 40 hex chars) of the normalised text, used to detect repeated imports. */
    public static String fingerprint(String normalizedText) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(normalizedText.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : hash) {
                sb.append(String.format("%02x", b));
            }
            return sb.substring(0, 40);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private BigDecimal findAmount(String text) {
        Matcher m = AMOUNT.matcher(text);
        while (m.find()) {
            String before = text.substring(Math.max(0, m.start() - 20), m.start());
            if (BALANCE_WORDS.matcher(before).find()) {
                continue; // "Avl Bal Rs 10,000" is the balance, not the transaction
            }
            try {
                return new BigDecimal(m.group(1).replace(",", ""));
            } catch (NumberFormatException e) {
                return null;
            }
        }
        return null;
    }

    private TxnType findDirection(String text) {
        // "credit card" / "debit card" name the instrument, not the direction
        String t = text.replaceAll("(?i)\\b(credit|debit)\\s*cards?\\b", "card");
        Matcher d = DEBIT.matcher(t);
        Matcher c = CREDIT.matcher(t);
        int di = d.find() ? d.start() : -1;
        int ci = c.find() ? c.start() : -1;
        if (di < 0 && ci < 0) {
            return null;
        }
        if (di < 0) {
            return TxnType.INCOME;
        }
        if (ci < 0) {
            return TxnType.EXPENSE;
        }
        return di < ci ? TxnType.EXPENSE : TxnType.INCOME;
    }

    private LocalDate findDate(String text) {
        Matcher m = DATE_ISO.matcher(text);
        if (m.find()) {
            LocalDate d = safeDate(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)), Integer.parseInt(m.group(3)));
            if (d != null) {
                return d;
            }
        }
        m = DATE_NUM.matcher(text);
        if (m.find()) {
            LocalDate d = safeDate(year(m.group(3)), Integer.parseInt(m.group(2)), Integer.parseInt(m.group(1)));
            if (d != null) {
                return d;
            }
        }
        m = DATE_MON.matcher(text);
        while (m.find()) {
            String mon = m.group(2).toLowerCase(Locale.ROOT);
            for (int i = 0; i < MONTHS.length; i++) {
                if (MONTHS[i].equals(mon)) {
                    LocalDate d = safeDate(year(m.group(3)), i + 1, Integer.parseInt(m.group(1)));
                    if (d != null) {
                        return d;
                    }
                }
            }
        }
        return null;
    }

    private static int year(String y) {
        int v = Integer.parseInt(y);
        return y.length() == 2 ? 2000 + v : v;
    }

    private static LocalDate safeDate(int y, int m, int d) {
        try {
            return LocalDate.of(y, m, d);
        } catch (RuntimeException e) {
            return null;
        }
    }

    private String findMerchant(String text, TxnType type) {
        Matcher vpa = VPA.matcher(text);
        if (vpa.find()) {
            return tidy(vpa.group(1));
        }
        Pattern primary = type == TxnType.EXPENSE ? MERCHANT_DEBIT : MERCHANT_CREDIT;
        Pattern secondary = type == TxnType.EXPENSE ? MERCHANT_CREDIT : MERCHANT_DEBIT;
        String m = firstGood(primary, text);
        if (m == null && type == TxnType.EXPENSE) {
            m = null; // for debits "from A/c ..." is our own account, so do not fall back to it
        } else if (m == null) {
            m = firstGood(secondary, text);
        }
        return m == null ? null : tidy(m);
    }

    private String firstGood(Pattern p, String text) {
        Matcher m = p.matcher(text);
        while (m.find()) {
            String candidate = m.group(1).trim();
            if (!BAD_MERCHANT.matcher(candidate).matches() && candidate.length() >= 2) {
                return candidate;
            }
        }
        return null;
    }

    private String tidy(String raw) {
        String s = raw.replaceAll("[.\\-_*\\s]+$", "").trim();
        if (s.isEmpty()) {
            return null;
        }
        if (s.equals(s.toUpperCase(Locale.ROOT)) || s.equals(s.toLowerCase(Locale.ROOT))) {
            StringBuilder sb = new StringBuilder();
            for (String word : s.toLowerCase(Locale.ROOT).split(" ")) {
                if (word.isEmpty()) {
                    continue;
                }
                if (sb.length() > 0) {
                    sb.append(' ');
                }
                sb.append(Character.toUpperCase(word.charAt(0))).append(word.substring(1));
            }
            s = sb.toString();
        }
        return s.length() > 80 ? s.substring(0, 80) : s;
    }

    private PaymentMode findMode(String text) {
        String t = text.toLowerCase(Locale.ROOT);
        if (t.contains("atm") || t.contains("cash withdraw")) {
            return PaymentMode.CASH;
        }
        if (t.contains("upi") || t.contains("vpa")) {
            return PaymentMode.UPI;
        }
        if (t.contains("card")) {
            return PaymentMode.CARD;
        }
        if (t.contains("neft") || t.contains("imps") || t.contains("rtgs") || t.contains("a/c") || t.contains("account")) {
            return PaymentMode.BANK;
        }
        return PaymentMode.OTHER;
    }

    private String findAccount(String text) {
        Matcher m = ACCOUNT.matcher(text);
        return m.find() ? m.group(1) : null;
    }

    private String suggestCategory(String text, TxnType type) {
        String t = text.toLowerCase(Locale.ROOT);
        if (type == TxnType.INCOME) {
            if (t.contains("salary") || t.contains("payroll")) {
                return "Salary";
            }
            if (t.contains("interest")) {
                return "Interest";
            }
            return "Other Income";
        }
        if (t.contains("atm")) {
            return "Other";
        }
        for (Map.Entry<String, Pattern> e : DEBIT_CATEGORIES.entrySet()) {
            if (e.getValue().matcher(t).find()) {
                return e.getKey();
            }
        }
        return "Other";
    }
}
