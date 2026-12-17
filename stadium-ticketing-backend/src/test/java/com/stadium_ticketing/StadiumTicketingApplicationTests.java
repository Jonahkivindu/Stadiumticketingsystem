package com.stadium_ticketing;

import com.stadium_ticketing.util.QrCodeService;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootTest
class StadiumTicketingApplicationTests {
	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private QrCodeService qrCodes;

	@Test
	void contextLoads() {
	}

	@Test
	void stadiumInventoryHasRequiredExactCounts() {
		Assertions.assertEquals(1, count("SELECT count(*) FROM stadiums"));
		Assertions.assertEquals(1, count("""
				SELECT count(*) FROM stadiums
				WHERE stadium_id = 1 AND total_capacity = 10000
				"""));
		Assertions.assertEquals(8, count("SELECT count(*) FROM stands"));
		Assertions.assertEquals(4, count("SELECT count(*) FROM ticket_classes"));
		Assertions.assertEquals(32, count("SELECT count(*) FROM sections"));
		Assertions.assertEquals(640, count("SELECT count(*) FROM seat_rows"));
		Assertions.assertEquals(10000, count("SELECT count(*) FROM seats"));
		Assertions.assertEquals(0, count("""
				SELECT count(*) FROM (
					SELECT section.section_id
					FROM sections section
					LEFT JOIN seat_rows row_data ON row_data.section_id = section.section_id
					GROUP BY section.section_id
					HAVING count(row_data.row_id) <> 20
				) invalid_sections
				"""));
		Assertions.assertEquals(0, count("""
				SELECT count(*) FROM (
					SELECT stand.stand_id
					FROM stands stand
					LEFT JOIN sections section ON section.stand_id = stand.stand_id
					LEFT JOIN seat_rows row_data ON row_data.section_id = section.section_id
					LEFT JOIN seats seat ON seat.row_id = row_data.row_id
					GROUP BY stand.stand_id
					HAVING count(DISTINCT section.section_id) <> 4
					    OR count(DISTINCT row_data.row_id) <> 80
					    OR count(seat.seat_id) <> 1250
				) invalid_stands
				"""));
		Assertions.assertEquals(1000, count("""
				SELECT count(*) FROM seats seat
				JOIN seat_rows sr ON sr.row_id = seat.row_id
				JOIN sections sec ON sec.section_id = sr.section_id
				JOIN ticket_classes tc ON tc.ticket_class_id = sec.ticket_class_id
				WHERE tc.class_name = 'VVIP'
				"""));
		Assertions.assertEquals(1000, count("""
				SELECT count(*) FROM seats seat
				JOIN seat_rows sr ON sr.row_id = seat.row_id
				JOIN sections sec ON sec.section_id = sr.section_id
				JOIN ticket_classes tc ON tc.ticket_class_id = sec.ticket_class_id
				WHERE tc.class_name = 'VIP'
				"""));
		Assertions.assertEquals(2000, count("""
				SELECT count(*) FROM seats seat
				JOIN seat_rows sr ON sr.row_id = seat.row_id
				JOIN sections sec ON sec.section_id = sr.section_id
				JOIN ticket_classes tc ON tc.ticket_class_id = sec.ticket_class_id
				WHERE tc.class_name = 'Premium'
				"""));
		Assertions.assertEquals(6000, count("""
				SELECT count(*) FROM seats seat
				JOIN seat_rows sr ON sr.row_id = seat.row_id
				JOIN sections sec ON sec.section_id = sr.section_id
				JOIN ticket_classes tc ON tc.ticket_class_id = sec.ticket_class_id
				WHERE tc.class_name = 'Regular'
				"""));
	}

	@Test
	void qrTokensAreOpaqueAndEncryptedRoundTrip() {
		String token = qrCodes.createOpaqueToken();
		String encrypted = qrCodes.encryptToken(token);
		Assertions.assertNotEquals(token, encrypted);
		Assertions.assertEquals(token, qrCodes.decryptToken(encrypted));
		Assertions.assertNotEquals(qrCodes.hashToken(token), qrCodes.hashToken("different"));
	}

	private int count(String sql) {
		return jdbc.queryForObject(sql, Integer.class);
	}
}
