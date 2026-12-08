package com.rbmanager.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.math.BigDecimal;

@Embeddable
public class Payment {
    @Column(name = "pay_id")
    public String id;
    @Column(name = "pay_amount")
    public BigDecimal amount;
    @Column(name = "pay_mode")
    public String mode;
    @Column(name = "pay_type")
    public String type;
    @Column(name = "pay_date", length = 10)
    public String date;
    @Column(name = "pay_ref")
    public String ref;
    @Column(name = "pay_by")
    public String by;
    @Column(name = "pay_at")
    public String at;
}
