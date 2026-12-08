package com.rbmanager.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.math.BigDecimal;

@Embeddable
public class ServiceItem {
    @Column(name = "svc_id")
    public String id;
    @Column(name = "svc_name")
    public String name;
    @Column(name = "svc_qty")
    public BigDecimal qty;
    @Column(name = "svc_rate")
    public BigDecimal rate;
    @Column(name = "svc_by")
    public String by;
    @Column(name = "svc_at")
    public String at;
}
