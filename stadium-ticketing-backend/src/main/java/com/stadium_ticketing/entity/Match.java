package com.stadium_ticketing.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.OffsetDateTime;

@Entity
@Table(name = "matches")
@Getter
@Setter
public class Match {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "match_id")
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "stadium_id", nullable = false)
    private Stadium stadium;

    @Column(name = "match_title", length = 200)
    private String title;

    @Column(name = "match_description")
    private String description;

    @Column(name = "kickoff_at", nullable = false)
    private OffsetDateTime kickoffAt;

    @Column(name = "sales_open_at")
    private OffsetDateTime salesOpenAt;

    @Column(name = "sales_close_at")
    private OffsetDateTime salesCloseAt;

    @Column(name = "match_status", nullable = false, length = 25)
    private String matchStatus = "SCHEDULED";

    @Column(name = "publication_status", nullable = false, length = 20)
    private String publicationStatus = "DRAFT";

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

}
