-- =====================================================================
-- 09_seed_detection.sql : zones, ports, simulated AIS tracks, port visits
--
-- The tracks are SIMULATED: hourly pings between waypoints, 1 - 20 Dec 2026.
-- Zone boxes are approximate and for demonstration only.
-- Signal gaps and alerts are NOT inserted here. The triggers create them while
-- the pings load, and sp_run_detection finds the encounters at the end.
-- =====================================================================
USE vcms;

INSERT INTO protected_zone (zone_id, name, zone_type, min_lat, max_lat, min_lon, max_lon, max_silence_hours) VALUES
(1,  'Astola Island Marine Reserve',      'Marine Reserve',     24.95, 25.25, 63.55, 64.10, 2),
(2,  'Churna Island Marine Reserve',      'Marine Reserve',     24.80, 24.95, 66.50, 66.66, 2),
(3,  'Indus Canyon Fishing Restriction',  'Fishing Restricted', 23.20, 23.90, 66.60, 67.50, 3),
(4,  'Arabian Sea Exercise Area',         'Military Zone',      22.00, 22.80, 63.50, 64.80, 1.5),
(5,  'Masirah Turtle Reserve',            'Marine Reserve',     20.00, 20.80, 58.95, 59.50, 2),
(6,  'Daymaniyat Islands Reserve',        'Marine Reserve',     23.75, 23.95, 57.90, 58.30, 2),
(7,  'Gulf of Kutch Marine Park',         'Marine Reserve',     22.30, 22.70, 69.00, 70.00, 2),
(8,  'Mumbai Offshore Platform Zone',     'Exclusion Zone',     19.20, 19.80, 71.00, 71.60, 1.5),
(9,  'Lakshadweep Reef Reserve',          'Marine Reserve',     10.00, 11.20, 72.00, 73.00, 2),
(10, 'Gulf of Mannar Biosphere Reserve',  'Marine Reserve',      8.80,  9.20, 78.20, 79.20, 2),
(11, 'Kiunga Marine Reserve',             'Marine Reserve',     -2.10, -1.70, 41.20, 41.60, 2),
(12, 'Ari Atoll Fishing Restriction',     'Fishing Restricted',  3.40,  3.70, 72.70, 73.00, 3);

INSERT INTO port (port_id, name, country_id, latitude, longitude) VALUES
(1,  'Karachi',        1,  24.80, 66.97), (2,  'Port Qasim', 1,  24.77, 67.33),
(3,  'Gwadar',         1,  25.11, 62.33), (4,  'Muscat',     2,  23.63, 58.57),
(5,  'Fujairah',       3,  25.17, 56.37), (6,  'Salalah',    2,  16.94, 54.00),
(7,  'Duqm',           2,  19.67, 57.72), (8,  'Mumbai',     4,  18.94, 72.85),
(9,  'Colombo',        5,   6.95, 79.84), (10, 'Male',       9,   4.17, 73.50),
(11, 'Mombasa',        10, -4.06, 39.67), (12, 'Mormugao',   4,  15.41, 73.80);

-- ---------------------------------------------------------------------
-- Track generator. These helper procedures are dropped at the end.
-- Session variables hold the ship's state: @t time, @la latitude, @lo longitude.
-- ---------------------------------------------------------------------
DELIMITER $$

CREATE PROCEDURE seed_ping(IN p_v INT, IN p_lat DOUBLE, IN p_lon DOUBLE, IN p_speed DOUBLE, IN p_head DOUBLE)
BEGIN
    INSERT INTO position_ping (vessel_id, ping_time, latitude, longitude, speed_knots, heading)
    VALUES (p_v, @t, p_lat, p_lon, ROUND(p_speed, 1), MOD(ROUND(p_head), 360));
END$$

-- Sail to a waypoint, one ping per hour
CREATE PROCEDURE seed_sail(IN p_v INT, IN p_lat DOUBLE, IN p_lon DOUBLE, IN p_knots DOUBLE)
BEGIN
    DECLARE v_km DOUBLE DEFAULT fn_distance_km(@la, @lo, p_lat, p_lon);
    DECLARE v_hours INT DEFAULT GREATEST(1, CEIL(v_km / (p_knots * 1.852)));
    DECLARE v_i INT DEFAULT 1;
    DECLARE v_head DOUBLE DEFAULT DEGREES(ATAN2(
        SIN(RADIANS(p_lon - @lo)) * COS(RADIANS(p_lat)),
        COS(RADIANS(@la)) * SIN(RADIANS(p_lat))
        - SIN(RADIANS(@la)) * COS(RADIANS(p_lat)) * COS(RADIANS(p_lon - @lo)))) + 360;
    WHILE v_i <= v_hours DO
        SET @t = @t + INTERVAL 1 HOUR;
        CALL seed_ping(p_v, @la + (p_lat - @la) * v_i / v_hours, @lo + (p_lon - @lo) * v_i / v_hours,
                       v_km / 1.852 / v_hours, v_head);
        SET v_i = v_i + 1;
    END WHILE;
    SET @la = p_lat, @lo = p_lon;
END$$

-- Stay around one spot until a given time (drifting, fishing or in port)
CREATE PROCEDURE seed_stay(IN p_v INT, IN p_until DATETIME, IN p_radius DOUBLE, IN p_speed DOUBLE)
BEGIN
    DECLARE v_i INT DEFAULT 1;
    WHILE @t < p_until DO
        SET @t = @t + INTERVAL 1 HOUR;
        CALL seed_ping(p_v, @la + p_radius * SIN(v_i * 0.7), @lo + p_radius * SIN(v_i * 1.1),
                       p_speed * (0.75 + 0.25 * SIN(v_i)), MOD(v_i * 47, 360));
        SET v_i = v_i + 1;
    END WHILE;
END$$

-- Tracker off for some hours, then back on at the given position
CREATE PROCEDURE seed_dark(IN p_v INT, IN p_hours INT, IN p_lat DOUBLE, IN p_lon DOUBLE)
BEGIN
    SET @t = @t + INTERVAL p_hours HOUR, @la = p_lat, @lo = p_lon;
    CALL seed_ping(p_v, @la, @lo, 1.5, 90);
END$$

-- Enter port, stay, leave. NULL = has not left yet.
CREATE PROCEDURE seed_port(IN p_v INT, IN p_port INT, IN p_until DATETIME)
BEGIN
    DECLARE v_lat, v_lon DOUBLE;
    SELECT latitude, longitude INTO v_lat, v_lon FROM port WHERE port_id = p_port;
    IF @la IS NULL THEN                       -- first position of this vessel
        SET @la = v_lat, @lo = v_lon;
        CALL seed_ping(p_v, @la, @lo, 0, 0);
    ELSE
        CALL seed_sail(p_v, v_lat, v_lon, 9);
    END IF;
    INSERT INTO port_visit (vessel_id, port_id, arrival_time, departure_time)
    VALUES (p_v, p_port, @t, IF(p_until > @t, p_until, NULL));
    CALL seed_stay(p_v, COALESCE(p_until, @end), 0.0005, 0.1);
END$$

CREATE PROCEDURE seed_begin(IN p_start DATETIME)
BEGIN
    SET @t = p_start, @la = NULL, @lo = NULL;
END$$

DELIMITER ;

SET @end = '2026-12-20 12:00:00';
START TRANSACTION;

-- 1. MV Karakoram Pride: ordinary cargo run, always visible
CALL seed_begin('2026-12-01 00:00:00');
CALL seed_port(1, 1, '2026-12-02 06:00:00');
CALL seed_sail(1, 24.50, 66.30, 12);  CALL seed_sail(1, 24.20, 61.00, 12);  CALL seed_sail(1, 23.90, 58.90, 12);
CALL seed_port(1, 4, '2026-12-06 08:00:00');
CALL seed_sail(1, 24.00, 58.80, 10);  CALL seed_sail(1, 25.05, 57.00, 12);
CALL seed_port(1, 5, '2026-12-10 04:00:00');
CALL seed_sail(1, 25.00, 57.10, 11);  CALL seed_sail(1, 24.30, 60.50, 12);  CALL seed_sail(1, 24.50, 66.30, 12);
CALL seed_port(1, 1, NULL);

-- 2. FV Noor-e-Sahil: legal fishing with a partner boat, one day inside a restricted area
CALL seed_begin('2026-12-01 00:00:00');
CALL seed_port(2, 1, '2026-12-02 04:00:00');
CALL seed_sail(2, 24.50, 66.30, 8);   CALL seed_sail(2, 24.200, 65.600, 8);
CALL seed_stay(2, '2026-12-03 20:00:00', 0.0008, 1.5);
CALL seed_stay(2, '2026-12-06 04:00:00', 0.05, 3.5);
CALL seed_sail(2, 24.50, 66.30, 8);   CALL seed_port(2, 1, '2026-12-10 04:00:00');
CALL seed_sail(2, 24.50, 66.40, 8);   CALL seed_sail(2, 23.60, 66.90, 8);
CALL seed_stay(2, '2026-12-11 18:00:00', 0.04, 3);
CALL seed_sail(2, 24.100, 65.800, 8); CALL seed_stay(2, '2026-12-13 12:00:00', 0.0008, 1.5);
CALL seed_sail(2, 24.50, 66.30, 8);   CALL seed_port(2, 1, NULL);

-- 3. FV Blue Marlin Star: goes dark inside the Astola reserve, twice, and meets a reefer in the dark
CALL seed_begin('2026-12-01 00:00:00');
CALL seed_port(3, 3, '2026-12-02 12:00:00');
CALL seed_sail(3, 24.90, 62.90, 8);   CALL seed_sail(3, 25.05, 63.70, 8);
CALL seed_dark(3, 14, 25.02, 63.95);
CALL seed_sail(3, 24.70, 64.30, 7);   CALL seed_stay(3, '2026-12-06 00:00:00', 0.05, 3.5);
CALL seed_sail(3, 25.04, 63.80, 7);   CALL seed_dark(3, 5, 25.00, 63.62);
CALL seed_sail(3, 23.602, 63.000, 8); CALL seed_stay(3, '2026-12-10 06:00:00', 0.0008, 0.8);
CALL seed_dark(3, 8, 23.602, 63.000); CALL seed_stay(3, '2026-12-10 18:00:00', 0.0008, 0.8);
CALL seed_sail(3, 24.80, 62.40, 8);   CALL seed_port(3, 3, '2026-12-14 02:00:00');
CALL seed_sail(3, 24.80, 62.40, 8);   CALL seed_sail(3, 23.202, 62.200, 8);
CALL seed_stay(3, '2026-12-16 06:00:00', 0.0008, 0.8);
CALL seed_dark(3, 7, 23.202, 62.200); CALL seed_stay(3, '2026-12-16 18:00:00', 0.0008, 0.8);
CALL seed_sail(3, 24.80, 62.40, 8);   CALL seed_port(3, 3, NULL);

-- 4. MT Gulf Horizon: two ship-to-ship meetings with Desert Pearl, both trackers off
CALL seed_begin('2026-12-01 00:00:00');
CALL seed_port(4, 5, '2026-12-03 00:00:00');
CALL seed_sail(4, 25.00, 57.10, 11);  CALL seed_sail(4, 24.00, 60.00, 11);  CALL seed_sail(4, 23.000, 61.500, 11);
CALL seed_stay(4, '2026-12-06 00:00:00', 0.0008, 0.5);
CALL seed_dark(4, 10, 23.000, 61.500); CALL seed_stay(4, '2026-12-06 14:00:00', 0.0008, 0.5);
CALL seed_sail(4, 22.00, 60.80, 11);  CALL seed_sail(4, 19.75, 59.80, 11);
CALL seed_port(4, 7, '2026-12-11 00:00:00');
CALL seed_sail(4, 19.75, 59.80, 11);  CALL seed_sail(4, 21.500, 61.800, 11);
CALL seed_stay(4, '2026-12-14 12:00:00', 0.0008, 0.5);
CALL seed_dark(4, 9, 21.500, 61.800); CALL seed_stay(4, '2026-12-15 00:00:00', 0.0008, 0.5);
CALL seed_sail(4, 22.60, 60.60, 11);  CALL seed_sail(4, 23.90, 58.90, 11);
CALL seed_port(4, 4, NULL);

-- 5. MT Desert Pearl: the partner of Gulf Horizon, later meets Falcon Crest
CALL seed_begin('2026-12-01 00:00:00');
CALL seed_port(5, 6, '2026-12-02 00:00:00');
CALL seed_sail(5, 16.60, 54.60, 12);  CALL seed_sail(5, 19.60, 60.00, 12);  CALL seed_sail(5, 23.002, 61.500, 12);
CALL seed_stay(5, '2026-12-06 00:00:00', 0.0008, 0.5);
CALL seed_dark(5, 10, 23.002, 61.500); CALL seed_stay(5, '2026-12-06 14:00:00', 0.0008, 0.5);
CALL seed_sail(5, 24.00, 60.00, 11);  CALL seed_sail(5, 25.00, 57.10, 11);
CALL seed_port(5, 5, '2026-12-11 06:00:00');
CALL seed_sail(5, 25.00, 57.10, 11);  CALL seed_sail(5, 24.00, 60.00, 12);  CALL seed_sail(5, 21.502, 61.800, 12);
CALL seed_stay(5, '2026-12-14 12:00:00', 0.0008, 0.5);
CALL seed_dark(5, 9, 21.502, 61.800); CALL seed_stay(5, '2026-12-15 00:00:00', 0.0008, 0.5);
CALL seed_sail(5, 19.002, 63.000, 11); CALL seed_stay(5, '2026-12-17 06:00:00', 0.0008, 0.5);
CALL seed_sail(5, 16.60, 54.60, 12);  CALL seed_stay(5, @end, 0.01, 1);

-- 6. MV Indus Carrier: container service Karachi - Mumbai - Colombo
CALL seed_begin('2026-12-01 00:00:00');
CALL seed_port(6, 2, '2026-12-01 18:00:00');
CALL seed_sail(6, 24.50, 67.00, 10);  CALL seed_sail(6, 22.50, 66.40, 15);  CALL seed_sail(6, 20.50, 68.50, 15);
CALL seed_sail(6, 18.60, 71.50, 15);  CALL seed_port(6, 8, '2026-12-06 12:00:00');
CALL seed_sail(6, 18.50, 72.20, 12);  CALL seed_sail(6, 12.00, 73.60, 15);  CALL seed_sail(6, 7.40, 77.00, 15);
CALL seed_sail(6, 6.90, 79.60, 15);   CALL seed_port(6, 9, '2026-12-12 10:00:00');
CALL seed_sail(6, 6.90, 79.60, 12);   CALL seed_sail(6, 7.40, 77.00, 15);   CALL seed_sail(6, 12.00, 73.60, 15);
CALL seed_sail(6, 18.50, 72.20, 15);  CALL seed_port(6, 8, NULL);

-- 7. FV Golden Tuna: dark gap that starts and ends OUTSIDE a reserve but crosses it
CALL seed_begin('2026-12-01 00:00:00');
CALL seed_port(7, 9, '2026-12-01 20:00:00');
CALL seed_sail(7, 6.90, 79.50, 9);    CALL seed_sail(7, 7.40, 77.00, 9);    CALL seed_sail(7, 9.70, 72.50, 9);
CALL seed_dark(7, 11, 11.45, 72.60);  CALL seed_stay(7, '2026-12-08 00:00:00', 0.05, 3.5);
CALL seed_dark(7, 8, 11.90, 72.30);   CALL seed_stay(7, '2026-12-11 00:00:00', 0.05, 3.5);
CALL seed_sail(7, 11.90, 73.60, 9);   CALL seed_sail(7, 7.40, 77.00, 9);    CALL seed_sail(7, 6.90, 79.50, 9);
CALL seed_port(7, 9, NULL);

-- 8. MV Silk Route: one ordinary gap in open ocean (weak satellite cover)
CALL seed_begin('2026-12-02 00:00:00');
CALL seed_port(8, 9, '2026-12-03 00:00:00');
CALL seed_sail(8, 6.70, 79.60, 11);   CALL seed_sail(8, 5.70, 80.00, 12);   CALL seed_sail(8, 7.60, 73.00, 13);
CALL seed_sail(8, 11.00, 65.00, 13);  CALL seed_dark(8, 8, 11.90, 63.50);
CALL seed_sail(8, 16.60, 54.60, 13);  CALL seed_port(8, 6, '2026-12-15 00:00:00');
CALL seed_sail(8, 16.60, 54.60, 11);  CALL seed_sail(8, 11.00, 65.00, 13);  CALL seed_stay(8, @end, 0.01, 1);

-- 9. RV Ocean Sentinel: research survey, always visible
CALL seed_begin('2026-12-01 00:00:00');
CALL seed_port(9, 12, '2026-12-03 06:00:00');
CALL seed_sail(9, 15.00, 72.00, 9);   CALL seed_sail(9, 14.20, 72.00, 6);   CALL seed_sail(9, 14.20, 71.00, 6);
CALL seed_sail(9, 15.00, 71.00, 6);   CALL seed_sail(9, 15.00, 70.00, 6);   CALL seed_sail(9, 14.20, 70.00, 6);
CALL seed_sail(9, 14.80, 72.80, 9);   CALL seed_port(9, 12, NULL);

-- 10. FV Samandar Raja: partner boat of Noor-e-Sahil, one gap in open water
CALL seed_begin('2026-12-01 00:00:00');
CALL seed_port(10, 1, '2026-12-02 04:00:00');
CALL seed_sail(10, 24.50, 66.30, 8);  CALL seed_sail(10, 24.202, 65.600, 8);
CALL seed_stay(10, '2026-12-03 20:00:00', 0.0008, 1.5);
CALL seed_sail(10, 24.00, 65.00, 7);  CALL seed_dark(10, 7, 24.10, 64.80);
CALL seed_stay(10, '2026-12-07 00:00:00', 0.05, 3.5);
CALL seed_sail(10, 24.50, 66.30, 8);  CALL seed_port(10, 1, '2026-12-11 08:00:00');
CALL seed_sail(10, 24.50, 66.30, 8);  CALL seed_sail(10, 24.102, 65.800, 8);
CALL seed_stay(10, '2026-12-13 12:00:00', 0.0008, 1.5);
CALL seed_sail(10, 24.302, 64.900, 8); CALL seed_stay(10, '2026-12-14 20:00:00', 0.0008, 1.5);
CALL seed_sail(10, 24.50, 66.30, 8);  CALL seed_port(10, 1, NULL);

-- 11. MV Coral Breeze: reefer that collects fish at sea from several boats
CALL seed_begin('2026-12-01 00:00:00');
CALL seed_port(11, 4, '2026-12-03 00:00:00');
CALL seed_sail(11, 23.90, 58.90, 9);  CALL seed_sail(11, 22.60, 60.80, 10); CALL seed_sail(11, 21.000, 62.000, 10);
CALL seed_stay(11, '2026-12-07 18:00:00', 0.0008, 0.5);
CALL seed_sail(11, 23.600, 63.000, 10); CALL seed_stay(11, '2026-12-11 06:00:00', 0.0008, 0.5);
CALL seed_sail(11, 24.300, 64.900, 10); CALL seed_stay(11, '2026-12-14 22:00:00', 0.0008, 0.5);
CALL seed_sail(11, 23.200, 62.200, 11); CALL seed_stay(11, '2026-12-17 00:00:00', 0.0008, 0.5);
CALL seed_sail(11, 21.300, 61.000, 11); CALL seed_stay(11, '2026-12-18 12:00:00', 0.0008, 0.5);
CALL seed_sail(11, 22.60, 60.60, 11); CALL seed_sail(11, 23.90, 58.90, 11); CALL seed_port(11, 4, NULL);

-- 12. FV Red Snapper: fishes and goes dark inside the Masirah reserve
CALL seed_begin('2026-12-01 00:00:00');
CALL seed_port(12, 7, '2026-12-04 00:00:00');
CALL seed_sail(12, 19.75, 59.80, 8);  CALL seed_sail(12, 21.002, 62.000, 8);
CALL seed_stay(12, '2026-12-07 18:00:00', 0.0008, 0.5);
CALL seed_sail(12, 20.40, 59.80, 8);  CALL seed_sail(12, 20.40, 59.30, 6);
CALL seed_stay(12, '2026-12-10 12:00:00', 0.05, 3);
CALL seed_dark(12, 13, 20.45, 59.25); CALL seed_stay(12, '2026-12-12 12:00:00', 0.05, 3);
CALL seed_dark(12, 6, 20.30, 59.35);
CALL seed_sail(12, 20.30, 59.80, 7);  CALL seed_sail(12, 21.302, 61.000, 8);
CALL seed_stay(12, '2026-12-18 12:00:00', 0.0008, 0.5);
CALL seed_sail(12, 19.75, 59.80, 10); CALL seed_port(12, 7, NULL);

-- 13. MT Falcon Crest: disappears inside a military zone and is still dark
CALL seed_begin('2026-12-01 00:00:00');
CALL seed_port(13, 11, '2026-12-05 00:00:00');
CALL seed_sail(13, -3.50, 42.00, 12); CALL seed_sail(13, 4.00, 53.00, 13);  CALL seed_sail(13, 12.50, 58.00, 13);
CALL seed_sail(13, 19.000, 63.000, 14); CALL seed_stay(13, '2026-12-17 06:00:00', 0.0008, 0.5);
CALL seed_sail(13, 22.30, 64.10, 12);

-- 14. MV Monsoon Trader: coastal trade in Oman
CALL seed_begin('2026-12-01 00:00:00');
CALL seed_port(14, 6, '2026-12-02 12:00:00');
CALL seed_sail(14, 16.60, 54.60, 11); CALL seed_sail(14, 18.60, 58.20, 12); CALL seed_port(14, 7, '2026-12-06 12:00:00');
CALL seed_sail(14, 19.75, 59.80, 12); CALL seed_sail(14, 22.60, 60.40, 12); CALL seed_sail(14, 23.90, 58.90, 12);
CALL seed_port(14, 4, '2026-12-13 12:00:00');
CALL seed_sail(14, 23.90, 58.90, 11); CALL seed_sail(14, 22.60, 60.40, 12); CALL seed_sail(14, 19.75, 59.80, 12);
CALL seed_port(14, 7, NULL);

-- 15. MV Harbor Queen: passenger shuttle Fujairah - Muscat
CALL seed_begin('2026-12-01 00:00:00');
CALL seed_port(15, 5, '2026-12-02 06:00:00');
CALL seed_sail(15, 25.05, 57.00, 16); CALL seed_sail(15, 24.05, 58.70, 16); CALL seed_port(15, 4, '2026-12-05 06:00:00');
CALL seed_sail(15, 24.05, 58.70, 16); CALL seed_sail(15, 25.05, 57.00, 16); CALL seed_port(15, 5, '2026-12-09 06:00:00');
CALL seed_sail(15, 25.05, 57.00, 16); CALL seed_sail(15, 24.05, 58.70, 16); CALL seed_port(15, 4, '2026-12-13 06:00:00');
CALL seed_sail(15, 24.05, 58.70, 16); CALL seed_sail(15, 25.05, 57.00, 16); CALL seed_port(15, 5, NULL);

-- 16. Tug Keti Bandar: laid up in Karachi (Inactive), visible in port
CALL seed_begin('2026-12-01 00:00:00');
CALL seed_port(16, 1, NULL);
COMMIT;

DROP PROCEDURE seed_begin;
DROP PROCEDURE seed_port;
DROP PROCEDURE seed_dark;
DROP PROCEDURE seed_stay;
DROP PROCEDURE seed_sail;
DROP PROCEDURE seed_ping;

-- Find encounters and vessels that are still silent
CALL sp_run_detection(NULL, NULL);

-- Sample data only: date the alerts to when the event was noticed, not to today
UPDATE alert a JOIN signal_gap g ON g.gap_id = a.gap_id
SET a.created_at = COALESCE(g.gap_end, fn_data_clock());
UPDATE alert a JOIN encounter e ON e.encounter_id = a.encounter_id
SET a.created_at = e.end_time;
