package com.rbmanager.model;

import jakarta.persistence.*;

@Entity
@Table(name = "audit_log")
public class AuditLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    public String at;
    @Column(name = "user_label")
    public String user;
    public String action;
    public String entity;
    public String ref;
    @Column(length = 2000)
    public String details;
}
