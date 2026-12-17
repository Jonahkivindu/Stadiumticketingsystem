package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.LoyaltySettings;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LoyaltySettingsRepository extends JpaRepository<LoyaltySettings, Long> {
}
