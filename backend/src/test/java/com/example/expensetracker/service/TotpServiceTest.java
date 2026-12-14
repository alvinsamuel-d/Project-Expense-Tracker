package com.example.expensetracker.service;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;

class TotpServiceTest {

    /** RFC 6238 test vector for SHA-1: secret "12345678901234567890", T=59 s gives 94287082 (8 digits). */
    @Test
    void matchesRfc6238Vector() {
        byte[] key = "12345678901234567890".getBytes(StandardCharsets.US_ASCII);
        assertEquals("94287082", TotpService.code(key, 59 / 30, 8));
        assertEquals("287082", TotpService.code(key, 59 / 30, 6));
    }

    @Test
    void base32RoundTripAndVerifyWindow() {
        TotpService svc = new TotpService();
        String secret = svc.generateSecret();
        assertArrayEquals(TotpService.base32Decode(secret), TotpService.base32Decode(TotpService.base32Encode(TotpService.base32Decode(secret))));
        Instant now = Instant.parse("2026-11-24T10:00:00Z");
        String code = TotpService.code(TotpService.base32Decode(secret), now.getEpochSecond() / 30, 6);
        assertTrue(svc.verify(secret, code, now));
        assertTrue(svc.verify(secret, code, now.plusSeconds(30)));
        assertFalse(svc.verify(secret, code, now.plusSeconds(300)));
        assertFalse(svc.verify(secret, "000000x", now));
    }
}
