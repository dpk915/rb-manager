package com.rbmanager.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "settings")
public class Settings {
    @Id
    public Long id = 1L;

    public String businessName = "My Business";

    @Convert(converter = StringListConverter.class)
    @Column(length = 4000)
    public List<String> halls = new ArrayList<>(List.of("Hall A", "Hall B"));

    @Convert(converter = StringListConverter.class)
    @Column(length = 4000)
    public List<String> eventTypes = new ArrayList<>(List.of("Wedding", "Reception", "Engagement", "Birthday", "Anniversary", "Corporate", "Other"));

    @Convert(converter = StringListConverter.class)
    @Column(length = 4000)
    public List<String> expenseCategories = new ArrayList<>(List.of("Groceries", "Staff Salary", "Electricity", "Gas / Fuel", "Rent", "Maintenance", "Decoration", "Marketing", "Others"));

    public int nextBookingNo = 1001;
    public BigDecimal defaultBanquetGst = new BigDecimal("18");
    public BigDecimal restaurantGst = new BigDecimal("5");
}
