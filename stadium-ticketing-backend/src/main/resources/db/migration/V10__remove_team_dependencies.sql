ALTER TABLE matches
    DROP COLUMN home_team_id CASCADE,
    DROP COLUMN away_team_id CASCADE;

DROP TABLE teams;
