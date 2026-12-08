package com.rbmanager.web;

import com.rbmanager.model.*;
import com.rbmanager.repo.BookingRepo;
import com.rbmanager.security.AuthInterceptor;
import com.rbmanager.security.Perms;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Banquet bookings, status, additional services and payments. */
@RestController
@RequestMapping("/api/bookings")
public class BookingController {
    public static final List<String> STATUSES = List.of("Enquiry", "Confirmed", "Event Completed", "Cancelled");
    public static final List<String> PAYMENT_TYPES = List.of("Advance", "Installment", "Final settlement", "Refund adjustment");

    private final BookingRepo repo;
    private final SettingsService settings;
    private final AuditService audit;

    public BookingController(BookingRepo repo, SettingsService settings, AuditService audit) {
        this.repo = repo;
        this.settings = settings;
        this.audit = audit;
    }

    @PostMapping
    @Transactional
    public Booking create(@RequestAttribute(AuthInterceptor.ME) AppUser me, @RequestBody Booking in) {
        Perms.require(me, "bookings_edit");
        Booking b = new Booking();
        apply(b, in);
        checkOverlap(b);
        Settings s = settings.get();
        b.no = "BQ-" + s.nextBookingNo;
        s.nextBookingNo++;
        settings.save(s);
        b.createdBy = me.name;
        b.createdAt = Util.now();
        repo.save(b);
        audit.log(me, "Created", "Booking", b.no, b.customer + " · " + b.date + " · " + b.hall + " · " + Util.money(b.initial.subtract(b.discount)));
        return b;
    }

    @PutMapping("/{id}")
    @Transactional
    public Booking update(@RequestAttribute(AuthInterceptor.ME) AppUser me, @PathVariable Long id, @RequestBody Booking in) {
        Perms.require(me, "bookings_edit");
        Booking b = find(id);
        Booking old = new Booking();
        apply(old, b);
        apply(b, in);
        checkOverlap(b);
        String d = new Util.Diff()
                .add("Name", old.customer, b.customer).add("Mobile", old.mobile, b.mobile).add("Alt mobile", old.alt, b.alt)
                .add("Event", old.eventType, b.eventType).add("Date", old.date, b.date).add("Start", old.start, b.start)
                .add("End", old.end, b.end).add("Hall", old.hall, b.hall).add("Guests", old.guests, b.guests)
                .add("Initial amount", old.initial, b.initial).add("Discount", old.discount, b.discount)
                .add("GST %", old.gstRate.stripTrailingZeros().toPlainString(), b.gstRate.stripTrailingZeros().toPlainString())
                .add("Status", old.status, b.status).add("Instructions", old.instructions, b.instructions)
                .add("Remarks", old.remarks, b.remarks).toString();
        b.updatedBy = me.name;
        b.updatedAt = Util.now();
        repo.save(b);
        if (!d.isEmpty()) audit.log(me, "Edited", "Booking", b.no, d);
        return b;
    }

    @DeleteMapping("/{id}")
    @Transactional
    public Map<String, Object> delete(@RequestAttribute(AuthInterceptor.ME) AppUser me, @PathVariable Long id) {
        Perms.require(me, "bookings_delete");
        Booking b = find(id);
        BigDecimal paid = b.payments.stream().map(p -> Util.nz(p.amount)).reduce(BigDecimal.ZERO, BigDecimal::add);
        repo.delete(b);
        audit.log(me, "Deleted", "Booking", b.no, b.customer + " · paid " + Util.money(paid));
        return Map.of("ok", true);
    }

    public record StatusRequest(String status) { }

    @PutMapping("/{id}/status")
    @Transactional
    public Booking status(@RequestAttribute(AuthInterceptor.ME) AppUser me, @PathVariable Long id, @RequestBody StatusRequest r) {
        Perms.require(me, "bookings_edit");
        Booking b = find(id);
        if (!STATUSES.contains(r.status())) throw ApiException.bad("Unknown status.");
        if (r.status().equals(b.status)) return b;
        String old = b.status;
        b.status = r.status();
        checkOverlap(b);
        b.updatedBy = me.name;
        b.updatedAt = Util.now();
        repo.save(b);
        audit.log(me, "Status changed", "Booking", b.no, old + " → " + b.status);
        return b;
    }

    @PostMapping("/{id}/services")
    @Transactional
    public Booking addService(@RequestAttribute(AuthInterceptor.ME) AppUser me, @PathVariable Long id, @RequestBody ServiceItem in) {
        Perms.require(me, "services");
        Booking b = find(id);
        if (Util.blank(in.name)) throw ApiException.bad("Service name is required.");
        ServiceItem s = new ServiceItem();
        s.id = UUID.randomUUID().toString();
        s.name = Util.cut(in.name.trim(), 200);
        s.qty = in.qty == null ? BigDecimal.ONE : in.qty;
        s.rate = Util.nz(in.rate);
        if (s.qty.signum() <= 0) throw ApiException.bad("Quantity must be more than zero.");
        Util.nonNegative(s.rate, "Rate");
        s.by = me.name;
        s.at = Util.now();
        b.services.add(s);
        repo.save(b);
        audit.log(me, "Service added", "Booking", b.no, s.name + " " + s.qty.stripTrailingZeros().toPlainString() + " × " + Util.money(s.rate) + " = " + Util.money(s.qty.multiply(s.rate)));
        return b;
    }

    @DeleteMapping("/{id}/services/{sid}")
    @Transactional
    public Booking removeService(@RequestAttribute(AuthInterceptor.ME) AppUser me, @PathVariable Long id, @PathVariable String sid) {
        Perms.require(me, "services");
        Booking b = find(id);
        ServiceItem s = b.services.stream().filter(x -> sid.equals(x.id)).findFirst().orElseThrow(() -> ApiException.notFound("Service"));
        b.services.remove(s);
        repo.save(b);
        audit.log(me, "Service removed", "Booking", b.no, s.name + " " + Util.money(s.qty.multiply(s.rate)));
        return b;
    }

    @PostMapping("/{id}/payments")
    @Transactional
    public Booking addPayment(@RequestAttribute(AuthInterceptor.ME) AppUser me, @PathVariable Long id, @RequestBody Payment in) {
        Perms.require(me, "payments");
        Booking b = find(id);
        Payment p = new Payment();
        p.id = UUID.randomUUID().toString();
        p.amount = Util.nz(in.amount);
        if (p.amount.signum() <= 0) throw ApiException.bad("Enter a payment amount.");
        p.mode = Util.blank(in.mode) ? "Cash" : Util.cut(in.mode, 40);
        p.type = PAYMENT_TYPES.contains(in.type) ? in.type : "Installment";
        p.date = Util.date(in.date, "Payment date");
        p.ref = Util.cut(Util.trim(in.ref), 200);
        p.by = me.name;
        p.at = Util.now();
        b.payments.add(p);
        repo.save(b);
        audit.log(me, "Payment recorded", "Booking", b.no, p.type + " " + Util.money(p.amount) + " · " + p.mode + " · " + p.date);
        return b;
    }

    @DeleteMapping("/{id}/payments/{pid}")
    @Transactional
    public Booking removePayment(@RequestAttribute(AuthInterceptor.ME) AppUser me, @PathVariable Long id, @PathVariable String pid) {
        Perms.require(me, "payment_delete");
        Booking b = find(id);
        Payment p = b.payments.stream().filter(x -> pid.equals(x.id)).findFirst().orElseThrow(() -> ApiException.notFound("Payment"));
        b.payments.remove(p);
        repo.save(b);
        audit.log(me, "Payment deleted", "Booking", b.no, p.type + " " + Util.money(p.amount) + " · " + p.mode + " · " + p.date);
        return b;
    }

    private Booking find(Long id) {
        return repo.findById(id).orElseThrow(() -> ApiException.notFound("Booking"));
    }

    /** Copies the editable fields with validation. Never touches id, number, services or payments. */
    private static void apply(Booking b, Booking in) {
        if (Util.blank(in.customer)) throw ApiException.bad("Customer name is required.");
        if (Util.blank(in.mobile)) throw ApiException.bad("Mobile number is required.");
        if (Util.blank(in.hall)) throw ApiException.bad("Banquet hall is required.");
        b.customer = Util.cut(in.customer.trim(), 200);
        b.mobile = Util.cut(in.mobile.trim(), 20);
        b.alt = Util.cut(Util.trim(in.alt), 20);
        b.eventType = Util.cut(Util.trim(in.eventType), 100);
        b.date = Util.date(in.date, "Event date");
        b.start = Util.time(in.start, "Start time");
        b.end = Util.time(in.end, "End time");
        if (b.end.compareTo(b.start) <= 0) throw ApiException.bad("End time must be after start time.");
        b.hall = Util.cut(in.hall.trim(), 100);
        b.guests = in.guests != null && in.guests < 0 ? null : in.guests;
        b.initial = Util.nz(in.initial);
        b.discount = Util.nz(in.discount);
        b.gstRate = Util.nz(in.gstRate);
        Util.nonNegative(b.initial, "Initial booking amount");
        Util.nonNegative(b.discount, "Discount");
        if (b.discount.compareTo(b.initial) > 0) throw ApiException.bad("Discount cannot be more than the initial booking amount.");
        if (b.gstRate.signum() < 0 || b.gstRate.compareTo(new BigDecimal("100")) > 0) throw ApiException.bad("GST % must be between 0 and 100.");
        b.status = STATUSES.contains(in.status) ? in.status : "Enquiry";
        b.instructions = Util.cut(Util.trim(in.instructions), 2000);
        b.remarks = Util.cut(Util.trim(in.remarks), 2000);
    }

    /** Business rule: no two Confirmed bookings may overlap in the same hall. */
    private void checkOverlap(Booking b) {
        if (!"Confirmed".equals(b.status)) return;
        for (Booking o : repo.findByHallAndDateAndStatus(b.hall, b.date, "Confirmed")) {
            if (o.id.equals(b.id)) continue;
            if (b.start.compareTo(o.end) < 0 && o.start.compareTo(b.end) < 0) {
                throw ApiException.conflict("Cannot confirm: " + b.hall + " is already booked for " + o.no + " " + o.customer
                        + " (" + o.start + "–" + o.end + ").");
            }
        }
    }
}
