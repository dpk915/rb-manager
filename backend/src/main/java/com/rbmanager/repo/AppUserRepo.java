package com.rbmanager.repo;

import com.rbmanager.model.AppUser;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface AppUserRepo extends JpaRepository<AppUser, Long> {
    List<AppUser> findByActiveTrueOrderByNameAsc();
    Optional<AppUser> findByNameIgnoreCase(String name);
}
