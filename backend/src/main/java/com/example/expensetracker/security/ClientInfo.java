package com.example.expensetracker.security;

import jakarta.servlet.http.HttpServletRequest;

/** Where a request came from. The address is the direct connection address (proxy headers are not trusted). */
public record ClientInfo(String ip, String userAgent) {

    public static ClientInfo from(HttpServletRequest request) {
        return new ClientInfo(cut(request.getRemoteAddr(), 64), cut(request.getHeader("User-Agent"), 255));
    }

    public static ClientInfo system() {
        return new ClientInfo("system", "system");
    }

    private static String cut(String s, int max) {
        return s == null ? null : (s.length() > max ? s.substring(0, max) : s);
    }
}
