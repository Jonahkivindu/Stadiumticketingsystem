package com.stadium_ticketing.config;

import com.stadium_ticketing.entity.AppUser;
import com.stadium_ticketing.repository.AppUserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration
public class BootstrapAdminConfig {
    @Bean
    ApplicationRunner bootstrapAdmin(
            AppUserRepository users,
            PasswordEncoder passwordEncoder,
            @Value("${app.bootstrap-admin.email:}") String email,
            @Value("${app.bootstrap-admin.phone:}") String phone,
            @Value("${app.bootstrap-admin.name:}") String name,
            @Value("${app.bootstrap-admin.password:}") String password) {
        return args -> {
            if (email.isBlank() && phone.isBlank() && password.isBlank()) {
                return;
            }
            if (email.isBlank() || phone.isBlank() || name.isBlank() || password.length() < 12) {
                throw new IllegalStateException("Bootstrap admin requires name, email, phone, and a 12+ character password");
            }
            if (users.existsByEmailIgnoreCase(email)) {
                return;
            }
            if (users.existsByPhoneNumber(phone)) {
                throw new IllegalStateException("Bootstrap admin phone number is already assigned");
            }
            AppUser admin = new AppUser();
            admin.setFullName(name.trim());
            admin.setEmail(email.trim().toLowerCase());
            admin.setPhoneNumber(phone.trim());
            admin.setPasswordHash(passwordEncoder.encode(password));
            admin.setAccountType("STAFF");
            admin.setStaffRole("SUPER_ADMIN");
            admin.setAccountStatus("ACTIVE");
            users.save(admin);
        };
    }
}
