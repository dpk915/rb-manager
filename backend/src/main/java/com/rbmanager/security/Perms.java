package com.rbmanager.security;

import com.rbmanager.model.AppUser;
import com.rbmanager.web.ApiException;

import java.util.Map;
import java.util.Set;

/** Role permissions — kept identical to PERMS in static/app.js. */
public final class Perms {
    public static final Set<String> ROLES = Set.of("owner", "operator", "cashier");

    private static final Map<String, Set<String>> PERMS = Map.ofEntries(
            Map.entry("dashboard", Set.of("owner")),
            Map.entry("collections", Set.of("owner", "cashier")),
            Map.entry("sales", Set.of("owner", "cashier")),
            Map.entry("sales_delete", Set.of("owner")),
            Map.entry("bookings_view", Set.of("owner", "operator", "cashier")),
            Map.entry("bookings_edit", Set.of("owner", "operator")),
            Map.entry("bookings_delete", Set.of("owner")),
            Map.entry("services", Set.of("owner", "operator")),
            Map.entry("payments", Set.of("owner", "cashier")),
            Map.entry("payment_delete", Set.of("owner")),
            Map.entry("expenses", Set.of("owner", "cashier")),
            Map.entry("gst_report", Set.of("owner")),
            Map.entry("staff", Set.of("owner")),
            Map.entry("settings", Set.of("owner")),
            Map.entry("audit", Set.of("owner")),
            Map.entry("backup", Set.of("owner"))
    );

    private Perms() { }

    public static boolean can(AppUser me, String perm) {
        Set<String> roles = PERMS.get(perm);
        return me != null && roles != null && roles.contains(me.role);
    }

    public static void require(AppUser me, String perm) {
        if (!can(me, perm)) throw new ApiException(403, "Your role does not allow this action.");
    }
}
