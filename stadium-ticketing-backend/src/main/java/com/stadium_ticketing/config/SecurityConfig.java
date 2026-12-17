
package com.stadium_ticketing.config;

import com.stadium_ticketing.security.JwtAuthenticationFilter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtFilter;

    public SecurityConfig(JwtAuthenticationFilter jwtFilter) {
        this.jwtFilter = jwtFilter;
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {

        http
            .csrf(csrf -> csrf.disable())

            .sessionManagement(session ->
                session.sessionCreationPolicy(SessionCreationPolicy.STATELESS)
            )

            .authorizeHttpRequests(auth -> auth

                // Public general endpoints
                .requestMatchers("/", "/error").permitAll()

                // Public authentication endpoints
                .requestMatchers(
                    "/api/v1/auth/register",
                    "/api/v1/auth/login",
                    "/api/v1/auth/refresh",
                    "/api/v1/auth/forgot-password",
                    "/api/v1/auth/reset-password"
                ).permitAll()

                // Public match information
                .requestMatchers("/api/v1/matches/**").permitAll()
                .requestMatchers(
                    "/api/v1/stadium",
                    "/api/v1/discounts"
                ).permitAll()

                // M-Pesa callback endpoints (support both URL patterns)
                .requestMatchers(
                    "/api/payments/mpesa/callback",
                    "/api/payments/mpesa/callback/**",
                    "/api/v1/payments/mpesa/callback",
                    "/api/v1/payments/mpesa/callback/**",
                    "/api/v1/payments/mpesa/reversal-callback/**",
                    "/api/v1/payments/mpesa/reversal-timeout/**"
                ).permitAll()

                // Swagger and OpenAPI documentation
                .requestMatchers(
                    "/swagger-ui.html",
                    "/swagger-ui/**",
                    "/v3/api-docs",
                    "/v3/api-docs/**"
                ).permitAll()

                // Health checks
                .requestMatchers(
                    "/actuator/health",
                    "/actuator/health/**"
                ).permitAll()

                // Authenticated endpoints
                .requestMatchers("/api/v1/auth/logout").authenticated()

                // Admin endpoints
                .requestMatchers("/api/v1/admin/**")
                    .authenticated()

                // Gate staff endpoints
                .requestMatchers("/api/v1/gate/**")
                    .hasAnyRole("GATE_ATTENDANT", "SUPER_ADMIN")

                // Customer and transaction endpoints
                .requestMatchers(
                    HttpMethod.GET,
                    "/api/v1/customers/me/**",
                    "/api/v1/tickets/**",
                    "/api/v1/reservations/**",
                    "/api/v1/payments/**"
                ).authenticated()

                // Everything else requires authentication
                .anyRequest().authenticated()
            )

            .cors(cors -> {})

            .addFilterBefore(
                jwtFilter,
                UsernamePasswordAuthenticationFilter.class
            );

        return http.build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    AuthenticationManager authenticationManager(
            AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }
}
