package com.stadium_ticketing.service;

import com.stadium_ticketing.dto.response.AuditHistoryEntry;
import com.stadium_ticketing.security.SecurityUser;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.OffsetDateTime;
import java.util.List;

@Service
public class AuditService {
    private final JdbcTemplate jdbc;

    public AuditService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void recordCurrentUser(String action, String entityType, Long entityId, String description) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        Long userId = authentication != null && authentication.getPrincipal() instanceof SecurityUser user
                ? user.user().getId() : null;
        String ipAddress = null;
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes) {
            ipAddress = attributes.getRequest().getRemoteAddr();
        }
        record(userId, action, entityType, entityId, description, ipAddress);
    }

    public void record(Long userId, String action, String entityType, Long entityId,
                       String description, String ipAddress) {
        jdbc.update("""
                INSERT INTO audit_logs (user_id, action, entity_type, entity_id, description, ip_address)
                VALUES (?, ?, ?, ?, ?, ?)
                """, userId, action, entityType, entityId, description, ipAddress);
    }

    public List<AuditHistoryEntry> history(String entityType, Long entityId) {
        return jdbc.query("""
                SELECT audit_id, action, user_id, description, created_at
                FROM audit_logs
                WHERE entity_type = ? AND entity_id = ?
                ORDER BY created_at, audit_id
                """, (resultSet, rowNumber) -> {
            long actorId = resultSet.getLong("user_id");
            Long nullableActorId = resultSet.wasNull() ? null : actorId;
            return new AuditHistoryEntry(
                    resultSet.getLong("audit_id"),
                    resultSet.getString("action"),
                    nullableActorId,
                    resultSet.getString("description"),
                    resultSet.getObject("created_at", OffsetDateTime.class));
        }, entityType, entityId);
    }
}
