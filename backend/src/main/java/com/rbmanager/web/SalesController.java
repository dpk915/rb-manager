package com.rbmanager.web;

import com.rbmanager.model.AppUser;
import com.rbmanager.model.DailySale;
import com.rbmanager.repo.DailySaleRepo;
import com.rbmanager.security.AuthInterceptor;
import com.rbmanager.security.Perms;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** Restaurant daily sales summary — one entry per business date. */
@RestController
@RequestMapping("/api/sales")
public class SalesController {
    private final DailySaleRepo repo;
    private final AuditService audit;

    public SalesController(DailySaleRepo repo, AuditService audit) {
        this.repo = repo;
        this.audit = audit;
    }

    @PostMapping
    @Transactional
    public DailySale create(@RequestAttribute(AuthInterceptor.ME) AppUser me, @RequestBody DailySale in) {
        Perms.require(me, "sales");
        DailySale s = new DailySale();
        apply(s, in);
        checkDuplicate(s.date, null);
        s.createdBy = me.name;
        s.createdAt = Util.now();
        repo.save(s);
        audit.log(me, "Created", "Daily sales", s.date, "Total " + Util.money(s.total));
        return s;
    }

    @PutMapping("/{id}")
    @Transactional
    public DailySale update(@RequestAttribute(AuthInterceptor.ME) AppUser me, @PathVariable Long id, @RequestBody DailySale in) {
        Perms.require(me, "sales");
        DailySale s = repo.findById(id).orElseThrow(() -> ApiException.notFound("Sales entry"));
        DailySale old = copy(s);
        apply(s, in);
        checkDuplicate(s.date, id);
        String d = new Util.Diff()
                .add("Date", old.date, s.date).add("Total", old.total, s.total).add("Taxable", old.taxable, s.taxable)
                .add("CGST", old.cgst, s.cgst).add("SGST", old.sgst, s.sgst).add("IGST", old.igst, s.igst)
                .add("Cash", old.cash, s.cash).add("UPI", old.upi, s.upi).add("Card", old.card, s.card)
                .add("Other", old.other, s.other).add("Discount", old.discount, s.discount).add("Remarks", old.remarks, s.remarks)
                .toString();
        s.updatedBy = me.name;
        s.updatedAt = Util.now();
        repo.save(s);
        if (!d.isEmpty()) audit.log(me, "Edited", "Daily sales", s.date, d);
        return s;
    }

    @DeleteMapping("/{id}")
    @Transactional
    public Map<String, Object> delete(@RequestAttribute(AuthInterceptor.ME) AppUser me, @PathVariable Long id) {
        Perms.require(me, "sales_delete");
        DailySale s = repo.findById(id).orElseThrow(() -> ApiException.notFound("Sales entry"));
        repo.delete(s);
        audit.log(me, "Deleted", "Daily sales", s.date, "Total " + Util.money(s.total));
        return Map.of("ok", true);
    }

    private void checkDuplicate(String date, Long selfId) {
        repo.findByDate(date).ifPresent(other -> {
            if (!other.id.equals(selfId)) {
                throw ApiException.conflict("A sales summary for " + date + " already exists. Edit that entry instead.");
            }
        });
    }

    private static void apply(DailySale s, DailySale in) {
        s.date = Util.date(in.date, "Sales date");
        s.total = Util.nz(in.total);
        s.taxable = Util.nz(in.taxable);
        s.cgst = Util.nz(in.cgst);
        s.sgst = Util.nz(in.sgst);
        s.igst = Util.nz(in.igst);
        s.cash = Util.nz(in.cash);
        s.upi = Util.nz(in.upi);
        s.card = Util.nz(in.card);
        s.other = Util.nz(in.other);
        s.discount = Util.nz(in.discount);
        s.remarks = Util.cut(Util.trim(in.remarks), 1000);
        Util.nonNegative(s.total, "Total sales");
        for (java.math.BigDecimal v : new java.math.BigDecimal[]{s.taxable, s.cgst, s.sgst, s.igst, s.cash, s.upi, s.card, s.other, s.discount}) {
            Util.nonNegative(v, "Amounts");
        }
    }

    private static DailySale copy(DailySale s) {
        DailySale c = new DailySale();
        c.date = s.date; c.total = s.total; c.taxable = s.taxable; c.cgst = s.cgst; c.sgst = s.sgst; c.igst = s.igst;
        c.cash = s.cash; c.upi = s.upi; c.card = s.card; c.other = s.other; c.discount = s.discount; c.remarks = s.remarks;
        return c;
    }
}
