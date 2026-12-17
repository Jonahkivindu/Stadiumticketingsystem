package com.stadium_ticketing.repository;

import com.stadium_ticketing.entity.AppUser;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.List;

public interface AppUserRepository extends JpaRepository<AppUser, Long> {
    Optional<AppUser> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
    boolean existsByPhoneNumber(String phoneNumber);

    @Query("""
            select u from AppUser u
            where u.accountType = 'CUSTOMER'
            order by u.createdAt desc
            """)
    List<AppUser> findCustomers();

    @Query("""
            select u from AppUser u
            where u.accountType = 'CUSTOMER'
              and (lower(u.fullName) like lower(concat('%', :search, '%')) or
                   lower(u.email) like lower(concat('%', :search, '%')) or
                   u.phoneNumber like concat('%', :search, '%'))
            order by u.createdAt desc
            """)
    List<AppUser> searchCustomers(@Param("search") String search);
}
