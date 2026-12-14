package com.example.expensetracker.crypto;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Base64;

import static org.junit.jupiter.api.Assertions.*;

class CryptoServiceTest {

    private static final String KEY = Base64.getEncoder().encodeToString("0123456789abcdef0123456789abcdef".getBytes());
    private final CryptoService crypto = new CryptoService(KEY);

    @Test
    void roundTripAndRandomIv() {
        String a = crypto.encrypt("450.50");
        String b = crypto.encrypt("450.50");
        assertNotEquals(a, b, "same value must not encrypt to the same text");
        assertFalse(a.contains("450"));
        assertEquals("450.50", crypto.decrypt(a));
    }

    @Test
    void handlesUnicodeAndNull() {
        assertEquals("Chai ₹ காபி", crypto.decrypt(crypto.encrypt("Chai ₹ காபி")));
        assertNull(crypto.encrypt(null));
        assertNull(crypto.decrypt(null));
    }

    @Test
    void tamperedDataIsRejected() {
        String enc = crypto.encrypt("secret");
        byte[] raw = Base64.getDecoder().decode(enc.substring(3));
        raw[raw.length - 1] ^= 0x01;
        String tampered = "v1:" + Base64.getEncoder().encodeToString(raw);
        assertThrows(IllegalStateException.class, () -> crypto.decrypt(tampered));
    }

    @Test
    void anotherKeyCannotDecrypt() {
        String other = Base64.getEncoder().encodeToString("ffffffffffffffffffffffffffffffff".getBytes());
        assertThrows(IllegalStateException.class, () -> new CryptoService(other).decrypt(crypto.encrypt("x")));
    }

    @Test
    void keyMustBe32Bytes() {
        assertThrows(IllegalStateException.class, () -> new CryptoService(Base64.getEncoder().encodeToString(new byte[16])));
    }

    @Test
    void bigDecimalConverterRoundTrips() {
        EncryptedBigDecimalConverter c = new EncryptedBigDecimalConverter(crypto);
        String db = c.convertToDatabaseColumn(new BigDecimal("12345.60"));
        assertFalse(db.contains("12345"));
        assertEquals(0, new BigDecimal("12345.60").compareTo(c.convertToEntityAttribute(db)));
    }
}
