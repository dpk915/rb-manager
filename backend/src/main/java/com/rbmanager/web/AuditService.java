package com.rbmanager.web;

import com.rbmanager.model.AppUser;
import com.rbmanager.model.AuditLog;
import com.rbmanager.repo.AuditLogRepo;
import org.springframework.stereotype.Service;

import java.util.Map;

@Service
public class AuditService {
    public static final Map<String, String> ROLE_NAMES = Map.of(
            "owner", "Owner / Admin", "operator", "Booking Operator", "cashier", "Cashier");

    private final AuditLogRepo repo;

    public AuditService(AuditLogRepo repo) {
        this.repo = repo;
    }

    public void log(AppUser me, String action, String entity, String ref, String details) {
        AuditLog a = new AuditLog();
        a.at = Util.now();
        a.user = me == null ? "System" : me.name + " (" + ROLE_NAMES.getOrDefault(me.role, me.role) + ")";
        a.action = action;
        a.entity = entity;
        a.ref = Util.cut(ref, 250);
        a.details = Util.cut(details == null ? "" : details, 2000);
        repo.save(a);
    }
}
