package com.rbmanager.repo;

import com.rbmanager.model.Booking;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface BookingRepo extends JpaRepository<Booking, Long> {
    List<Booking> findByHallAndDateAndStatus(String hall, String date, String status);
}
