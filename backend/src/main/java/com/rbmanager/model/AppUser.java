package com.rbmanager.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;

@Entity
@Table(name = "app_user")
public class AppUser {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;

    @Column(nullable = false, unique = true)
    public String name;

    /** owner | operator | cashier */
    @Column(nullable = false)
    public String role;

    public boolean active = true;

    public String createdAt;

    @JsonIgnore
    @Column(nullable = false)
    public String pinHash;

    @JsonIgnore
    public int tokenVersion = 1;

    @JsonIgnore
    public int failedAttempts = 0;

    @JsonIgnore
    public long lockedUntil = 0L;
}
