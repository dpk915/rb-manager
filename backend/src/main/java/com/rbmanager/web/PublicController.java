package com.rbmanager.web;

import com.rbmanager.model.AppUser;
import com.rbmanager.model.Settings;
import com.rbmanager.repo.AppUserRepo;
import com.rbmanager.security.PinHasher;
import com.rbmanager.security.TokenService;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/** Endpoints that work without signing in: first-time setup, staff list for the login screen, and login. */
@RestController
@RequestMapping("/api/public")
public class PublicController {
    private static final int MAX_ATTEMPTS = 5;
    private static final long LOCK_MS = 15L * 60 * 1000;

    private final AppUserRepo users;
    private final SettingsService settings;
    private final TokenService tokens;
    private final AuditService audit;

    public PublicController(AppUserRepo users, SettingsService settings, TokenService tokens, AuditService audit) {
        this.users = users;
        this.settings = settings;
        this.tokens = tokens;
        this.audit = audit;
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        boolean setupDone = users.count() > 0;
        Map<String, Object> out = new HashMap<>();
        out.put("setupDone", setupDone);
        out.put("businessName", setupDone ? settings.get().businessName : "");
        return out;
    }

    public record SetupRequest(String business, String name, String pin, List<String> halls) { }

    @PostMapping("/setup")
    @Transactional
    public synchronized Map<String, Object> setup(@RequestBody SetupRequest r) {
        if (users.count() > 0) throw ApiException.conflict("Setup is already done. Please sign in.");
        if (Util.blank(r.business()) || Util.blank(r.name())) throw ApiException.bad("Business name and owner name are required.");
        checkPin(r.pin());
        Settings s = settings.get();
        s.businessName = r.business().trim();
        if (r.halls() != null) {
            List<String> halls = r.halls().stream().map(String::trim).filter(x -> !x.isEmpty()).toList();
            if (!halls.isEmpty()) s.halls = new ArrayList<>(halls);
        }
        settings.save(s);
        AppUser owner = new AppUser();
        owner.name = r.name().trim();
        owner.role = "owner";
        owner.pinHash = PinHasher.hash(r.pin());
        owner.createdAt = Util.now();
        users.save(owner);
        audit.log(owner, "Setup", "Settings", "", "Business created");
        return Map.of("token", tokens.issue(owner));
    }

    @GetMapping("/users")
    public List<Map<String, Object>> activeUsers() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (AppUser u : users.findByActiveTrueOrderByNameAsc()) {
            out.add(Map.of("id", u.id, "name", u.name, "role", u.role));
        }
        return out;
    }

    public record LoginRequest(Long userId, String pin) { }

    @PostMapping("/login")
    @Transactional
    public Map<String, Object> login(@RequestBody LoginRequest r) {
        AppUser u = r.userId() == null ? null : users.findById(r.userId()).orElse(null);
        if (u == null || !u.active) throw new ApiException(401, "Wrong PIN");
        long now = System.currentTimeMillis();
        if (u.lockedUntil > now) {
            long mins = Math.max(1, (u.lockedUntil - now) / 60000);
            throw new ApiException(429, "Too many wrong PINs. Try again in " + mins + " min.");
        }
        if (!PinHasher.matches(r.pin(), u.pinHash)) {
            u.failedAttempts++;
            if (u.failedAttempts >= MAX_ATTEMPTS) {
                u.failedAttempts = 0;
                u.lockedUntil = now + LOCK_MS;
                audit.log(u, "Locked", "Session", u.name, "Too many wrong PINs");
            }
            users.save(u);
            throw new ApiException(401, "Wrong PIN");
        }
        u.failedAttempts = 0;
        u.lockedUntil = 0;
        users.save(u);
        audit.log(u, "Login", "Session", "", "");
        return Map.of("token", tokens.issue(u));
    }

    static void checkPin(String pin) {
        if (pin == null || !pin.matches("\\d{4,6}")) throw ApiException.bad("PIN must be 4 to 6 digits.");
    }
}
