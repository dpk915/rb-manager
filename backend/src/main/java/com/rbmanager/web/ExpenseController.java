package com.rbmanager.web;

import com.rbmanager.model.AppUser;
import com.rbmanager.model.Expense;
import com.rbmanager.repo.ExpenseRepo;
import com.rbmanager.security.AuthInterceptor;
import com.rbmanager.security.Perms;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {
    private final ExpenseRepo repo;
    private final AuditService audit;

    public ExpenseController(ExpenseRepo repo, AuditService audit) {
        this.repo = repo;
        this.audit = audit;
    }

    @PostMapping
    @Transactional
    public Expense create(@RequestAttribute(AuthInterceptor.ME) AppUser me, @RequestBody Expense in) {
        Perms.require(me, "expenses");
        Expense e = new Expense();
        apply(e, in);
        e.createdBy = me.name;
        e.createdAt = Util.now();
        repo.save(e);
        audit.log(me, "Created", "Expense", e.category, Util.money(e.amount) + " · " + e.date + (Util.blank(e.note) ? "" : " · " + e.note));
        return e;
    }

    @PutMapping("/{id}")
    @Transactional
    public Expense update(@RequestAttribute(AuthInterceptor.ME) AppUser me, @PathVariable Long id, @RequestBody Expense in) {
        Perms.require(me, "expenses");
        Expense e = repo.findById(id).orElseThrow(() -> ApiException.notFound("Expense"));
        Expense old = new Expense();
        old.amount = e.amount; old.category = e.category; old.unit = e.unit; old.mode = e.mode;
        old.date = e.date; old.payee = e.payee; old.note = e.note;
        apply(e, in);
        String d = new Util.Diff().add("Amount", old.amount, e.amount).add("Category", old.category, e.category)
                .add("Unit", old.unit, e.unit).add("Mode", old.mode, e.mode).add("Date", old.date, e.date)
                .add("Paid to", old.payee, e.payee).add("Note", old.note, e.note).toString();
        e.updatedBy = me.name;
        e.updatedAt = Util.now();
        repo.save(e);
        if (!d.isEmpty()) audit.log(me, "Edited", "Expense", e.category, d);
        return e;
    }

    @DeleteMapping("/{id}")
    @Transactional
    public Map<String, Object> delete(@RequestAttribute(AuthInterceptor.ME) AppUser me, @PathVariable Long id) {
        Perms.require(me, "expenses");
        Expense e = repo.findById(id).orElseThrow(() -> ApiException.notFound("Expense"));
        repo.delete(e);
        audit.log(me, "Deleted", "Expense", e.category, Util.money(e.amount) + " · " + e.date);
        return Map.of("ok", true);
    }

    private static void apply(Expense e, Expense in) {
        e.amount = Util.nz(in.amount);
        if (e.amount.signum() <= 0) throw ApiException.bad("Enter an expense amount.");
        if (Util.blank(in.category)) throw ApiException.bad("Category is required.");
        e.category = Util.cut(in.category.trim(), 100);
        e.unit = Util.blank(in.unit) ? "Common" : Util.cut(in.unit.trim(), 40);
        e.mode = Util.blank(in.mode) ? "Cash" : Util.cut(in.mode.trim(), 40);
        e.date = Util.date(in.date, "Expense date");
        e.payee = Util.cut(Util.trim(in.payee), 200);
        e.note = Util.cut(Util.trim(in.note), 1000);
    }
}
