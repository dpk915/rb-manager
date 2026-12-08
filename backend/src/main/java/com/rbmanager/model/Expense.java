package com.rbmanager.model;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "expense")
public class Expense {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    public BigDecimal amount = BigDecimal.ZERO;
    public String category;
    /** Restaurant | Banquet | Common */
    public String unit;
    public String mode;

    @Column(name = "expense_date", length = 10)
    public String date;

    public String payee;
    @Column(length = 1000)
    public String note;

    public String createdBy;
    public String createdAt;
    public String updatedBy;
    public String updatedAt;
}
