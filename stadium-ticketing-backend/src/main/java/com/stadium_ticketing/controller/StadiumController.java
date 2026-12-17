package com.stadium_ticketing.controller;

import com.stadium_ticketing.entity.Stadium;
import com.stadium_ticketing.repository.StadiumRepository;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
public class StadiumController {
    private final StadiumRepository stadiums;

    public StadiumController(StadiumRepository stadiums) {
        this.stadiums = stadiums;
    }

    @GetMapping("/stadium")
    public Stadium stadium() {
        return stadiums.findAll().stream().findFirst().orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "STADIUM_NOT_FOUND"));
    }
}
