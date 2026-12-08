package com.rbmanager.repo;

import com.rbmanager.model.AuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AuditLogRepo extends JpaRepository<AuditLog, Long> {
    List<AuditLog> findTop300ByOrderByIdDesc();
    List<AuditLog> findTop300ByEntityOrderByIdDesc(String entity);
}
