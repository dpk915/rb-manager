package com.rbmanager.model;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "daily_sale")
public class DailySale {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    /** yyyy-MM-dd, one summary per business date */
    @Column(name = "sale_date", nullable = false, unique = true, length = 10)
    public String date;

    public BigDecimal total = BigDecimal.ZERO;
    public BigDecimal taxable = BigDecimal.ZERO;
    public BigDecimal cgst = BigDecimal.ZERO;
    public BigDecimal sgst = BigDecimal.ZERO;
    public BigDecimal igst = BigDecimal.ZERO;
    public BigDecimal cash = BigDecimal.ZERO;
    public BigDecimal upi = BigDecimal.ZERO;
    public BigDecimal card = BigDecimal.ZERO;
    public BigDecimal other = BigDecimal.ZERO;
    public BigDecimal discount = BigDecimal.ZERO;

    @Column(length = 1000)
    public String remarks;

    public String createdBy;
    public String createdAt;
    public String updatedBy;
    public String updatedAt;
}
