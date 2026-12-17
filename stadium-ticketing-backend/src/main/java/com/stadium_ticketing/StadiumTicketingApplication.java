package com.stadium_ticketing;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class StadiumTicketingApplication {

	public static void main(String[] args) {
		SpringApplication.run(StadiumTicketingApplication.class, args);
	}

}
