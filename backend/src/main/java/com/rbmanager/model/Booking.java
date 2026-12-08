package com.rbmanager.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "booking")
public class Booking {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    /** Human booking ID, e.g. BQ-1001 */
    @Column(name = "booking_no", unique = true)
    public String no;

    public String customer;
    public String mobile;
    public String alt;
    public String eventType;

    @Column(name = "event_date", length = 10)
    public String date;
    @Column(name = "start_time", length = 5)
    public String start;
    @Column(name = "end_time", length = 5)
    public String end;

    public String hall;
    public Integer guests;

    public BigDecimal initial = BigDecimal.ZERO;
    public BigDecimal discount = BigDecimal.ZERO;
    public BigDecimal gstRate = BigDecimal.ZERO;

    /** Enquiry | Confirmed | Event Completed | Cancelled */
    public String status;

    @Column(length = 2000)
    public String instructions;
    @Column(length = 2000)
    public String remarks;

    @ElementCollection
    @CollectionTable(name = "booking_service", joinColumns = @JoinColumn(name = "booking_id"))
    @OrderColumn(name = "svc_order")
    public List<ServiceItem> services = new ArrayList<>();

    @ElementCollection
    @CollectionTable(name = "booking_payment", joinColumns = @JoinColumn(name = "booking_id"))
    @OrderColumn(name = "pay_order")
    public List<Payment> payments = new ArrayList<>();

    public String createdBy;
    public String createdAt;
    public String updatedBy;
    public String updatedAt;
}
