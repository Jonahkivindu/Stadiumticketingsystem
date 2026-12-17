package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.Stadium;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StadiumRepository extends JpaRepository<Stadium, Long> {
}
