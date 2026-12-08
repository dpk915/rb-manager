package com.rbmanager.repo;

import com.rbmanager.model.DailySale;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface DailySaleRepo extends JpaRepository<DailySale, Long> {
    Optional<DailySale> findByDate(String date);
}
