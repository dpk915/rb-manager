package com.rbmanager.web;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rbmanager.model.*;
import com.rbmanager.repo.*;
import com.rbmanager.security.AuthInterceptor;
import com.rbmanager.security.Perms;
import com.rbmanager.security.PinHasher;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.*;

/** Everything the app loads at start, plus staff, settings, audit history and backup. */
@RestController
@RequestMapping("/api")
public class ApiController {
    private final AppUserRepo users;
    private final DailySaleRepo sales;
    private final BookingRepo bookings;
    private final ExpenseRepo expenses;
    private final AuditLogRepo auditRepo;
    private final SettingsService settings;
    private final AuditService audit;
    private final ObjectMapper mapper;

    public ApiController(AppUserRepo users, DailySaleRepo sales, BookingRepo bookings, ExpenseRepo expenses,
                         AuditLogRepo auditRepo, SettingsService settings, AuditService audit, ObjectMapper mapper) {
        this.users = users;
        this.sales = sales;
        this.bookings = bookings;
        this.expenses = expenses;
        this.auditRepo = auditRepo;
        this.settings = settings;
        this.audit = audit;
        this.mapper = mapper;
    }

    /** All data this user's role may see. The app re-loads this after every change. */
    @GetMapping("/bootstrap")
    @Transactional(readOnly = true)
    public Map<String, Object> bootstrap(@RequestAttribute(AuthInterceptor.ME) AppUser me) {
        Map<String, Object> out = new HashMap<>();
        out.put("me", userView(me));
        out.put("settings", settings.get());
        List<Map<String, Object>> staff = new ArrayList<>();
        if (Perms.can(me, "staff")) {
            for (AppUser u : users.findAll(Sort.by("id"))) staff.add(userView(u));
        } else {
            staff.add(userView(me));
        }
        out.put("users", staff);
        out.put("sales", Perms.can(me, "sales") ? sales.findAll(Sort.by("date")) : List.of());
        List<Booking> bks = bookings.findAll(Sort.by("date", "start"));
        bks.forEach(b -> { b.services.size(); b.payments.size(); }); // load collections inside the transaction
        out.put("bookings", bks);
        out.put("expenses", Perms.can(me, "expenses") ? expenses.findAll(Sort.by("date")) : List.of());
        return out;
    }

    private static Map<String, Object> userView(AppUser u) {
        Map<String, Object> m = new HashMap<>();
        m.put("id", u.id);
        m.put("name", u.name);
        m.put("role", u.role);
        m.put("active", u.active);
        return m;
    }

    /* ---------- staff ---------- */

    public record StaffRequest(String name, String role, String pin, Boolean active) { }

    @PostMapping("/users")
    @Transactional
    public Map<String, Object> addUser(@RequestAttribute(AuthInterceptor.ME) AppUser me, @RequestBody StaffRequest r) {
        Perms.require(me, "staff");
        String name = Util.trim(r.name());
        if (name.isEmpty()) throw ApiException.bad("Name is required.");
        if (!Perms.ROLES.contains(r.role())) throw ApiException.bad("Choose a role.");
        PublicController.checkPin(r.pin());
        if (users.findByNameIgnoreCase(name).isPresent()) throw ApiException.conflict("A staff member with this name already exists.");
        AppUser u = new AppUser();
        u.name = Util.cut(name, 100);
        u.role = r.role();
        u.pinHash = PinHasher.hash(r.pin());
        u.createdAt = Util.now();
        users.save(u);
        audit.log(me, "Created", "Staff", u.name, AuditService.ROLE_NAMES.get(u.role));
        return userView(u);
    }

    @PutMapping("/users/{id}")
    @Transactional
    public Map<String, Object> updateUser(@RequestAttribute(AuthInterceptor.ME) AppUser me, @PathVariable Long id, @RequestBody StaffRequest r) {
        Perms.require(me, "staff");
        AppUser u = users.findById(id).orElseThrow(() -> ApiException.notFound("Staff member"));
        if (u.id.equals(me.id)) throw ApiException.bad("Use “Change my PIN” for your own account.");
        String name = Util.trim(r.name());
        if (name.isEmpty()) throw ApiException.bad("Name is required.");
        if (!Perms.ROLES.contains(r.role())) throw ApiException.bad("Choose a role.");
        users.findByNameIgnoreCase(name).ifPresent(o -> {
            if (!o.id.equals(u.id)) throw ApiException.conflict("A staff member with this name already exists.");
        });
        List<String> changes = new ArrayList<>();
        boolean signOut = false;
        if (!u.name.equals(name)) changes.add("Name " + u.name + " → " + name);
        if (!u.role.equals(r.role())) { changes.add("Role " + AuditService.ROLE_NAMES.get(u.role) + " → " + AuditService.ROLE_NAMES.get(r.role())); signOut = true; }
        boolean active = r.active() == null || r.active();
        if (u.active != active) { changes.add(active ? "Activated" : "Deactivated"); signOut = true; }
        if (!Util.blank(r.pin())) {
            PublicController.checkPin(r.pin());
            u.pinHash = PinHasher.hash(r.pin());
            u.failedAttempts = 0;
            u.lockedUntil = 0;
            changes.add("PIN reset");
            signOut = true;
        }
        u.name = Util.cut(name, 100);
        u.role = r.role();
        u.active = active;
        if (signOut) u.tokenVersion++;
        users.save(u);
        if (!changes.isEmpty()) audit.log(me, "Edited", "Staff", u.name, String.join("; ", changes));
        return userView(u);
    }

    public record PinRequest(String oldPin, String newPin) { }

    @PostMapping("/me/pin")
    @Transactional
    public Map<String, Object> changePin(@RequestAttribute(AuthInterceptor.ME) AppUser me, @RequestBody PinRequest r) {
        if (!PinHasher.matches(r.oldPin(), me.pinHash)) throw ApiException.bad("Current PIN is wrong.");
        PublicController.checkPin(r.newPin());
        me.pinHash = PinHasher.hash(r.newPin());
        users.save(me);
        audit.log(me, "PIN changed", "Staff", me.name, "");
        return Map.of("ok", true);
    }

    /* ---------- settings ---------- */

    @PutMapping("/settings")
    @Transactional
    public Settings saveSettings(@RequestAttribute(AuthInterceptor.ME) AppUser me, @RequestBody Settings in) {
        Perms.require(me, "settings");
        Settings s = settings.get();
        if (Util.blank(in.businessName)) throw ApiException.bad("Business name is required.");
        s.businessName = Util.cut(in.businessName.trim(), 200);
        s.halls = clean(in.halls, s.halls);
        s.eventTypes = clean(in.eventTypes, s.eventTypes);
        s.expenseCategories = clean(in.expenseCategories, s.expenseCategories);
        if (in.restaurantGst != null) s.restaurantGst = in.restaurantGst;
        if (in.defaultBanquetGst != null) s.defaultBanquetGst = in.defaultBanquetGst;
        if (in.nextBookingNo > 0) s.nextBookingNo = in.nextBookingNo;
        settings.save(s);
        audit.log(me, "Edited", "Settings", "", "Business settings updated");
        return s;
    }

    private static List<String> clean(List<String> in, List<String> fallback) {
        if (in == null) return fallback;
        List<String> out = new ArrayList<>();
        for (String x : in) {
            String t = x == null ? "" : x.trim().replace("\n", " ");
            if (!t.isEmpty() && !out.contains(t)) out.add(t);
        }
        return out.isEmpty() ? fallback : out;
    }

    /* ---------- audit ---------- */

    @GetMapping("/audit")
    public List<AuditLog> auditLog(@RequestAttribute(AuthInterceptor.ME) AppUser me, @RequestParam(required = false) String entity) {
        Perms.require(me, "audit");
        return Util.blank(entity) || "All".equals(entity) ? auditRepo.findTop300ByOrderByIdDesc() : auditRepo.findTop300ByEntityOrderByIdDesc(entity);
    }

    /* ---------- backup ---------- */

    @GetMapping("/export")
    @Transactional(readOnly = true)
    public Map<String, Object> export(@RequestAttribute(AuthInterceptor.ME) AppUser me) {
        Perms.require(me, "backup");
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("format", "rb-manager-backup-1");
        out.put("exportedAt", Util.now());
        out.put("settings", settings.get());
        List<Map<String, Object>> us = new ArrayList<>();
        for (AppUser u : users.findAll(Sort.by("id"))) {
            Map<String, Object> m = userView(u);
            m.put("pinHash", u.pinHash);
            m.put("createdAt", u.createdAt);
            us.add(m);
        }
        out.put("users", us);
        out.put("sales", sales.findAll(Sort.by("date")));
        List<Booking> bks = bookings.findAll(Sort.by("id"));
        bks.forEach(b -> { b.services.size(); b.payments.size(); });
        out.put("bookings", bks);
        out.put("expenses", expenses.findAll(Sort.by("id")));
        out.put("audit", auditRepo.findAll(Sort.by("id")));
        audit.log(me, "Backup", "Settings", "", "Backup exported");
        return out;
    }

    /**
     * Replaces ALL data with a backup. Accepts this server's export and the backup
     * text from the earlier on-phone version of the app (users with plain "pin").
     */
    @PostMapping("/import")
    @Transactional
    @SuppressWarnings("unchecked")
    public Map<String, Object> importAll(@RequestAttribute(AuthInterceptor.ME) AppUser me, @RequestBody Map<String, Object> data) {
        Perms.require(me, "backup");
        if (!(data.get("settings") instanceof Map) || !(data.get("users") instanceof List)) {
            throw ApiException.bad("That is not a valid backup.");
        }
        List<Map<String, Object>> userMaps = (List<Map<String, Object>>) data.get("users");
        boolean hasOwner = userMaps.stream().anyMatch(u -> "owner".equals(u.get("role")) && !Boolean.FALSE.equals(u.get("active")));
        if (!hasOwner) throw ApiException.bad("The backup has no active owner account.");

        bookings.deleteAll();
        sales.deleteAll();
        expenses.deleteAll();
        auditRepo.deleteAll();
        users.deleteAll();
        bookings.flush();

        Map<String, Object> sm = new HashMap<>((Map<String, Object>) data.get("settings"));
        Settings s = mapper.convertValue(sm, Settings.class);
        settings.save(s);

        Set<String> seen = new HashSet<>();
        for (Map<String, Object> m : userMaps) {
            String name = String.valueOf(m.getOrDefault("name", "")).trim();
            if (name.isEmpty() || !seen.add(name.toLowerCase())) continue;
            AppUser u = new AppUser();
            u.name = name;
            u.role = Perms.ROLES.contains(String.valueOf(m.get("role"))) ? String.valueOf(m.get("role")) : "cashier";
            u.active = !Boolean.FALSE.equals(m.get("active"));
            u.createdAt = m.get("createdAt") == null ? Util.now() : String.valueOf(m.get("createdAt"));
            if (m.get("pinHash") != null) u.pinHash = String.valueOf(m.get("pinHash"));
            else if (m.get("pin") != null) u.pinHash = PinHasher.hash(String.valueOf(m.get("pin")));
            else continue;
            users.save(u);
        }
        int nSales = 0, nBookings = 0, nExpenses = 0;
        Set<String> saleDates = new HashSet<>();
        for (Map<String, Object> m : list(data.get("sales"))) {
            DailySale x = mapper.convertValue(withoutId(m), DailySale.class);
            if (x.date == null || !saleDates.add(x.date)) continue;
            sales.save(x);
            nSales++;
        }
        int maxNo = s.nextBookingNo - 1;
        for (Map<String, Object> m : list(data.get("bookings"))) {
            Map<String, Object> c = withoutId(m);
            if ("".equals(c.get("guests"))) c.put("guests", null);
            Booking b = mapper.convertValue(c, Booking.class);
            if (b.services == null) b.services = new ArrayList<>();
            if (b.payments == null) b.payments = new ArrayList<>();
            bookings.save(b);
            nBookings++;
            if (b.no != null && b.no.startsWith("BQ-")) {
                try { maxNo = Math.max(maxNo, Integer.parseInt(b.no.substring(3))); } catch (NumberFormatException ignored) { }
            }
        }
        if (s.nextBookingNo <= maxNo) {
            s.nextBookingNo = maxNo + 1;
            settings.save(s);
        }
        for (Map<String, Object> m : list(data.get("expenses"))) {
            expenses.save(mapper.convertValue(withoutId(m), Expense.class));
            nExpenses++;
        }
        List<Map<String, Object>> auditMaps = new ArrayList<>(list(data.get("audit")));
        auditMaps.sort(Comparator.comparing(m -> String.valueOf(m.getOrDefault("at", ""))));
        for (Map<String, Object> m : auditMaps) {
            auditRepo.save(mapper.convertValue(withoutId(m), AuditLog.class));
        }
        audit.log(null, "Restore", "Settings", "", "Data restored from backup by " + me.name
                + ": " + nSales + " sales days, " + nBookings + " bookings, " + nExpenses + " expenses");
        return Map.of("ok", true, "sales", nSales, "bookings", nBookings, "expenses", nExpenses);
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> list(Object o) {
        if (!(o instanceof List<?> l)) return List.of();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object x : l) if (x instanceof Map) out.add((Map<String, Object>) x);
        return out;
    }

    private static Map<String, Object> withoutId(Map<String, Object> m) {
        Map<String, Object> c = new HashMap<>(m);
        c.remove("id");
        return c;
    }

    @SuppressWarnings("unused")
    private static BigDecimal zero() { return BigDecimal.ZERO; }
}
