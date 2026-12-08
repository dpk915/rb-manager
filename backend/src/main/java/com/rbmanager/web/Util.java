package com.rbmanager.web;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.Objects;
import java.util.regex.Pattern;

public final class Util {
    private static final Pattern DATE = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");
    private static final Pattern TIME = Pattern.compile("\\d{2}:\\d{2}");

    private Util() { }

    public static String now() { return Instant.now().toString(); }

    public static BigDecimal nz(BigDecimal v) { return v == null ? BigDecimal.ZERO : v.setScale(2, RoundingMode.HALF_UP); }

    public static String trim(String s) { return s == null ? "" : s.trim(); }

    public static boolean blank(String s) { return s == null || s.isBlank(); }

    public static String money(BigDecimal v) {
        return "₹" + nz(v).stripTrailingZeros().toPlainString();
    }

    public static String date(String s, String label) {
        if (s == null || !DATE.matcher(s).matches()) throw ApiException.bad(label + " is missing or invalid.");
        return s;
    }

    public static String time(String s, String label) {
        if (s == null || !TIME.matcher(s).matches()) throw ApiException.bad(label + " is missing or invalid.");
        return s;
    }

    public static void nonNegative(BigDecimal v, String label) {
        if (v != null && v.signum() < 0) throw ApiException.bad(label + " cannot be negative.");
    }

    public static String cut(String s, int max) {
        if (s == null) return null;
        return s.length() <= max ? s : s.substring(0, max);
    }

    /** Builds "Label: old → new; ..." for audit history. */
    public static final class Diff {
        private final StringBuilder sb = new StringBuilder();

        public Diff add(String label, Object a, Object b) {
            String x = show(a), y = show(b);
            if (!Objects.equals(x, y)) {
                if (sb.length() > 0) sb.append("; ");
                sb.append(label).append(": ").append(x.isEmpty() ? "—" : x).append(" → ").append(y.isEmpty() ? "—" : y);
            }
            return this;
        }

        private static String show(Object o) {
            if (o == null) return "";
            if (o instanceof BigDecimal d) return money(d);
            return String.valueOf(o);
        }

        @Override
        public String toString() { return sb.toString(); }
    }
}
