-- =====================================================================
-- 04_detection.sql : positions, zones, gaps, encounters, ports (FR6 - FR11)
--
-- Signal gaps are detected by a TRIGGER every time a position ping arrives.
-- Encounters are detected by a PROCEDURE that self-joins position_ping.
-- =====================================================================
USE vcms;

DELIMITER $$

-- ---------------------------------------------------------------------
-- Geography helpers
-- ---------------------------------------------------------------------

-- Great-circle distance in kilometres (haversine formula)
CREATE FUNCTION fn_distance_km(
    p_lat1 DOUBLE, p_lon1 DOUBLE, p_lat2 DOUBLE, p_lon2 DOUBLE)
RETURNS DOUBLE
DETERMINISTIC NO SQL
BEGIN
    DECLARE v_h DOUBLE;
    SET v_h = POW(SIN(RADIANS(p_lat2 - p_lat1) / 2), 2)
            + COS(RADIANS(p_lat1)) * COS(RADIANS(p_lat2))
            * POW(SIN(RADIANS(p_lon2 - p_lon1) / 2), 2);
    RETURN 2 * 6371 * ASIN(SQRT(LEAST(1, v_h)));
END$$

-- Zone that contains a point (the strictest one if zones overlap), or NULL
CREATE FUNCTION fn_zone_at(p_lat DOUBLE, p_lon DOUBLE)
RETURNS INT UNSIGNED
READS SQL DATA
BEGIN
    RETURN (SELECT zone_id FROM protected_zone
            WHERE p_lat BETWEEN min_lat AND max_lat
              AND p_lon BETWEEN min_lon AND max_lon
            ORDER BY max_silence_hours, zone_id
            LIMIT 1);
END$$

-- Distance from a point to the nearest edge of a zone (0 when inside)
CREATE FUNCTION fn_distance_to_zone(p_lat DOUBLE, p_lon DOUBLE, p_zone_id INT UNSIGNED)
RETURNS DOUBLE
READS SQL DATA
BEGIN
    RETURN (SELECT fn_distance_km(p_lat, p_lon,
                       GREATEST(min_lat, LEAST(max_lat, p_lat)),
                       GREATEST(min_lon, LEAST(max_lon, p_lon)))
            FROM protected_zone WHERE zone_id = p_zone_id);
END$$

-- Zone touched by a silent period: where it started, where it ended, or
-- anywhere on the straight line in between (checked at 20 equal steps).
CREATE FUNCTION fn_gap_zone(
    p_lat1 DOUBLE, p_lon1 DOUBLE, p_lat2 DOUBLE, p_lon2 DOUBLE)
RETURNS INT UNSIGNED
READS SQL DATA
BEGIN
    DECLARE v_step INT DEFAULT 0;
    DECLARE v_zone INT UNSIGNED;
    WHILE v_zone IS NULL AND v_step <= 20 DO
        SET v_zone = fn_zone_at(p_lat1 + (p_lat2 - p_lat1) * v_step / 20,
                                p_lon1 + (p_lon2 - p_lon1) * v_step / 20);
        SET v_step = v_step + 1;
    END WHILE;
    RETURN v_zone;
END$$

-- Allowed silence in hours: the general limit, or the zone's own if stricter
CREATE FUNCTION fn_silence_limit(p_zone_id INT UNSIGNED)
RETURNS DECIMAL(10,2)
READS SQL DATA
BEGIN
    DECLARE v_limit DECIMAL(10,2) DEFAULT fn_setting('gap_threshold_hours');
    DECLARE v_zone_limit DECIMAL(10,2);
    SELECT MIN(max_silence_hours) INTO v_zone_limit
    FROM protected_zone WHERE zone_id = p_zone_id;
    RETURN LEAST(v_limit, COALESCE(v_zone_limit, v_limit));
END$$

CREATE FUNCTION fn_is_near_port(p_lat DOUBLE, p_lon DOUBLE)
RETURNS BOOLEAN
READS SQL DATA
BEGIN
    DECLARE v_km DOUBLE DEFAULT fn_setting('port_radius_km');
    RETURN EXISTS (SELECT 1 FROM port
                   WHERE ABS(latitude - p_lat) <= v_km / 110      -- cheap test first
                     AND fn_distance_km(p_lat, p_lon, latitude, longitude) <= v_km);
END$$

-- Time of the newest ping in the system. Detection measures "still silent"
-- against this instead of the wall clock because the AIS data is a loaded copy.
CREATE FUNCTION fn_data_clock()
RETURNS DATETIME
READS SQL DATA
BEGIN
    RETURN (SELECT MAX(ping_time) FROM position_ping);
END$$

-- ---------------------------------------------------------------------
-- FR8: signal gap detection
-- ---------------------------------------------------------------------

-- Compares two consecutive pings. Returns whether the silence between them
-- is a gap, and which protected zone it touched.
CREATE PROCEDURE sp_check_silence(
    IN  p_from_ping BIGINT UNSIGNED,
    IN  p_to_ping   BIGINT UNSIGNED,
    OUT p_is_gap    BOOLEAN,
    OUT p_zone_id   INT UNSIGNED)
BEGIN
    DECLARE v_lat1, v_lon1, v_lat2, v_lon2 DOUBLE;
    DECLARE v_t1, v_t2 DATETIME;
    DECLARE v_hours DOUBLE;
    DECLARE v_strictest DECIMAL(10,2);

    SELECT ping_time, latitude, longitude INTO v_t1, v_lat1, v_lon1
    FROM position_ping WHERE ping_id = p_from_ping;
    SELECT ping_time, latitude, longitude INTO v_t2, v_lat2, v_lon2
    FROM position_ping WHERE ping_id = p_to_ping;

    SET v_hours   = TIMESTAMPDIFF(SECOND, v_t1, v_t2) / 3600;
    SET p_is_gap  = FALSE;
    SET p_zone_id = NULL;

    -- cheap test first: most pings arrive on time and stop here
    SELECT LEAST(fn_setting('gap_threshold_hours'), COALESCE(MIN(max_silence_hours), 9999))
    INTO v_strictest FROM protected_zone;

    IF v_hours > v_strictest THEN
        SET p_zone_id = fn_gap_zone(v_lat1, v_lon1, v_lat2, v_lon2);
        SET p_is_gap  = v_hours > fn_silence_limit(p_zone_id);
    END IF;
END$$

-- Called by the trigger for every new ping.
CREATE PROCEDURE sp_process_ping(
    IN p_ping_id   BIGINT UNSIGNED,
    IN p_vessel_id INT UNSIGNED,
    IN p_time      DATETIME)
BEGIN
    DECLARE v_prev, v_next BIGINT UNSIGNED;
    DECLARE v_gap_id INT UNSIGNED;
    DECLARE v_before, v_after BOOLEAN DEFAULT FALSE;
    DECLARE v_zone_before, v_zone_after INT UNSIGNED;

    -- the pings directly before and after the new one
    SET v_prev = (SELECT ping_id FROM position_ping
                  WHERE vessel_id = p_vessel_id AND ping_time < p_time
                  ORDER BY ping_time DESC LIMIT 1);
    SET v_next = (SELECT ping_id FROM position_ping
                  WHERE vessel_id = p_vessel_id AND ping_time > p_time
                  ORDER BY ping_time LIMIT 1);

    IF v_prev IS NOT NULL THEN
        CALL sp_check_silence(v_prev, p_ping_id, v_before, v_zone_before);
    END IF;
    IF v_next IS NOT NULL THEN          -- only for pings that arrive late
        CALL sp_check_silence(p_ping_id, v_next, v_after, v_zone_after);
    END IF;

    -- a gap already recorded over this moment (still open, or split by a late ping)
    SET v_gap_id = (SELECT gap_id FROM signal_gap WHERE last_ping_id = v_prev);

    IF v_gap_id IS NOT NULL THEN
        IF v_before THEN
            UPDATE signal_gap
            SET next_ping_id = p_ping_id, gap_end = p_time, zone_id = v_zone_before
            WHERE gap_id = v_gap_id;
        ELSE
            DELETE FROM signal_gap WHERE gap_id = v_gap_id;   -- vessel was not silent after all
        END IF;
    ELSEIF v_before THEN
        INSERT INTO signal_gap (vessel_id, last_ping_id, next_ping_id, gap_start, gap_end, zone_id)
        SELECT p_vessel_id, ping_id, p_ping_id, ping_time, p_time, v_zone_before
        FROM position_ping WHERE ping_id = v_prev;
    END IF;

    IF v_after THEN
        INSERT INTO signal_gap (vessel_id, last_ping_id, next_ping_id, gap_start, gap_end, zone_id)
        SELECT p_vessel_id, p_ping_id, ping_id, p_time, ping_time, v_zone_after
        FROM position_ping WHERE ping_id = v_next;
    END IF;
END$$

CREATE TRIGGER trg_ping_validate
BEFORE INSERT ON position_ping
FOR EACH ROW
BEGIN
    IF NEW.ping_time > UTC_TIMESTAMP() + INTERVAL 1 DAY THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Ping time is in the future';
    END IF;
END$$

CREATE TRIGGER trg_ping_detect_gap
AFTER INSERT ON position_ping
FOR EACH ROW
BEGIN
    CALL sp_process_ping(NEW.ping_id, NEW.vessel_id, NEW.ping_time);
END$$

-- Vessels that are silent right now have no "next ping" to fire the trigger,
-- so this procedure opens a gap for each of them (gap_end stays NULL).
CREATE PROCEDURE sp_scan_silent_vessels(IN p_as_of DATETIME)
BEGIN
    INSERT INTO signal_gap (vessel_id, last_ping_id, gap_start, zone_id)
    SELECT p.vessel_id, p.ping_id, p.ping_time, fn_zone_at(p.latitude, p.longitude)
    FROM position_ping p
    JOIN (SELECT vessel_id, MAX(ping_time) AS last_time
          FROM position_ping GROUP BY vessel_id) latest
      ON latest.vessel_id = p.vessel_id AND latest.last_time = p.ping_time
    JOIN vessel v ON v.vessel_id = p.vessel_id
    WHERE v.status = 'Active'
      AND TIMESTAMPDIFF(MINUTE, p.ping_time, p_as_of) / 60
          > fn_silence_limit(fn_zone_at(p.latitude, p.longitude))
      AND NOT EXISTS (SELECT 1 FROM signal_gap g WHERE g.last_ping_id = p.ping_id);
END$$

-- ---------------------------------------------------------------------
-- FR9: alerts raised automatically from signal gaps
-- ---------------------------------------------------------------------
CREATE FUNCTION fn_gap_severity(p_zone_id INT UNSIGNED, p_hours DECIMAL(8,2))
RETURNS VARCHAR(10)
READS SQL DATA
BEGIN
    DECLARE v_long BOOLEAN DEFAULT COALESCE(p_hours, 0) >= fn_setting('critical_gap_hours');
    IF p_zone_id IS NOT NULL THEN
        RETURN IF(v_long, 'Critical', 'High');
    END IF;
    RETURN IF(v_long, 'Medium', 'Low');
END$$

CREATE TRIGGER trg_gap_raise_alert
AFTER INSERT ON signal_gap
FOR EACH ROW
BEGIN
    INSERT INTO alert (vessel_id, gap_id, alert_type, severity)
    VALUES (NEW.vessel_id, NEW.gap_id,
            IF(NEW.zone_id IS NULL, 'Signal Gap', 'Zone Gap'),
            fn_gap_severity(NEW.zone_id, NEW.duration_hours));
END$$

-- When an open gap closes, the zone and duration become known: re-grade its alert.
CREATE TRIGGER trg_gap_update_alert
AFTER UPDATE ON signal_gap
FOR EACH ROW
BEGIN
    UPDATE alert
    SET alert_type = IF(NEW.zone_id IS NULL, 'Signal Gap', 'Zone Gap'),
        severity   = fn_gap_severity(NEW.zone_id, NEW.duration_hours)
    WHERE gap_id = NEW.gap_id;
END$$

-- ---------------------------------------------------------------------
-- FR10: encounters
-- ---------------------------------------------------------------------

-- Stores one encounter, or widens the stored one if it was found before.
CREATE PROCEDURE sp_save_encounter(
    IN p_a INT UNSIGNED, IN p_b INT UNSIGNED,
    IN p_start DATETIME, IN p_end DATETIME,
    IN p_lat DOUBLE, IN p_lon DOUBLE)
BEGIN
    DECLARE v_id  INT UNSIGNED;
    DECLARE v_off BOOLEAN;

    IF TIMESTAMPDIFF(MINUTE, p_start, p_end) >= fn_setting('encounter_min_minutes') THEN
        SET v_off = EXISTS (SELECT 1 FROM signal_gap
                            WHERE vessel_id IN (p_a, p_b)
                              AND gap_start < p_end
                              AND (gap_end IS NULL OR gap_end > p_start));
        SELECT MIN(encounter_id) INTO v_id
        FROM encounter
        WHERE vessel_a_id = p_a AND vessel_b_id = p_b
          AND start_time <= p_end AND end_time >= p_start;

        IF v_id IS NULL THEN
            INSERT INTO encounter (vessel_a_id, vessel_b_id, start_time, end_time,
                                   latitude, longitude, signal_off_flag)
            VALUES (p_a, p_b, p_start, p_end, p_lat, p_lon, v_off);
        ELSE
            UPDATE encounter
            SET start_time = LEAST(start_time, p_start),
                end_time   = GREATEST(end_time, p_end),
                signal_off_flag = signal_off_flag OR v_off
            WHERE encounter_id = v_id;
        END IF;
    END IF;
END$$

-- Self-join: pairs of pings from two different vessels, close in time and
-- space and away from any port. A cursor walks the pairs in time order and
-- joins neighbouring ones into a single meeting. Needs idx_ping_time (06_indexes.sql).
CREATE PROCEDURE sp_detect_encounters(IN p_from DATETIME, IN p_to DATETIME)
BEGIN
    DECLARE v_done BOOLEAN DEFAULT FALSE;
    DECLARE v_max_km DOUBLE DEFAULT fn_setting('encounter_distance_km');
    DECLARE v_match  INT    DEFAULT fn_setting('encounter_match_minutes');
    DECLARE v_merge  INT    DEFAULT fn_setting('encounter_merge_minutes');
    DECLARE v_a, v_b, v_cur_a, v_cur_b INT UNSIGNED;
    DECLARE v_time, v_start, v_last DATETIME;
    DECLARE v_lat, v_lon, v_cur_lat, v_cur_lon DOUBLE;
    DECLARE v_same BOOLEAN;

    DECLARE cur_pairs CURSOR FOR
        SELECT p1.vessel_id, p2.vessel_id, p1.ping_time,
               (p1.latitude + p2.latitude) / 2, (p1.longitude + p2.longitude) / 2
        FROM position_ping p1
        JOIN position_ping p2 FORCE INDEX (idx_ping_time)
          ON p2.vessel_id > p1.vessel_id                       -- each pair once
         AND p2.ping_time BETWEEN p1.ping_time - INTERVAL v_match MINUTE
                              AND p1.ping_time + INTERVAL v_match MINUTE
        WHERE p1.ping_time BETWEEN p_from AND p_to
          -- cheap filter before the function calls: a few hundred metres of latitude
          AND ABS(p2.latitude - p1.latitude) <= v_max_km / 110
          AND fn_distance_km(p1.latitude, p1.longitude, p2.latitude, p2.longitude) <= v_max_km
          AND NOT fn_is_near_port(p1.latitude, p1.longitude)
        ORDER BY 1, 2, 3;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = TRUE;

    OPEN cur_pairs;
    pair_loop: LOOP
        FETCH cur_pairs INTO v_a, v_b, v_time, v_lat, v_lon;
        IF v_done THEN
            LEAVE pair_loop;
        END IF;

        SET v_same = FALSE;
        IF v_a = v_cur_a AND v_b = v_cur_b THEN
            IF TIMESTAMPDIFF(MINUTE, v_last, v_time) <= v_merge THEN
                SET v_same = TRUE;
            -- Long break: still one meeting if a tracker was off for the whole
            -- break and neither vessel was seen somewhere else meanwhile.
            ELSEIF EXISTS (SELECT 1 FROM signal_gap
                           WHERE vessel_id IN (v_a, v_b)
                             AND gap_start <= v_last + INTERVAL v_match MINUTE
                             AND gap_end   >= v_time - INTERVAL v_match MINUTE)
               AND NOT EXISTS (SELECT 1 FROM position_ping
                               WHERE vessel_id IN (v_a, v_b)
                                 AND ping_time > v_last AND ping_time < v_time
                                 AND fn_distance_km(latitude, longitude, v_cur_lat, v_cur_lon)
                                     > 2 * v_max_km) THEN
                SET v_same = TRUE;
            END IF;
        END IF;

        IF NOT v_same THEN
            IF v_cur_a IS NOT NULL THEN
                CALL sp_save_encounter(v_cur_a, v_cur_b, v_start, v_last, v_cur_lat, v_cur_lon);
            END IF;
            SET v_cur_a = v_a, v_cur_b = v_b, v_start = v_time,
                v_cur_lat = v_lat, v_cur_lon = v_lon;
        END IF;
        SET v_last = v_time;
    END LOOP;
    CLOSE cur_pairs;

    IF v_cur_a IS NOT NULL THEN
        CALL sp_save_encounter(v_cur_a, v_cur_b, v_start, v_last, v_cur_lat, v_cur_lon);
    END IF;
END$$

-- An encounter concerns two vessels, so each of them gets an alert.
CREATE TRIGGER trg_encounter_raise_alert
AFTER INSERT ON encounter
FOR EACH ROW
BEGIN
    INSERT INTO alert (vessel_id, encounter_id, alert_type, severity)
    VALUES (NEW.vessel_a_id, NEW.encounter_id,
            IF(NEW.signal_off_flag, 'Dark Encounter', 'Encounter'),
            IF(NEW.signal_off_flag, 'Critical', 'Medium')),
           (NEW.vessel_b_id, NEW.encounter_id,
            IF(NEW.signal_off_flag, 'Dark Encounter', 'Encounter'),
            IF(NEW.signal_off_flag, 'Critical', 'Medium'));
END$$

CREATE TRIGGER trg_encounter_update_alert
AFTER UPDATE ON encounter
FOR EACH ROW
BEGIN
    IF NEW.signal_off_flag AND NOT OLD.signal_off_flag THEN
        UPDATE alert SET alert_type = 'Dark Encounter', severity = 'Critical'
        WHERE encounter_id = NEW.encounter_id;
    END IF;
END$$

-- Runs all batch detection. This is what the "Run detection" button calls.
CREATE PROCEDURE sp_run_detection(IN p_from DATETIME, IN p_to DATETIME)
BEGIN
    DECLARE v_gaps INT DEFAULT (SELECT COUNT(*) FROM signal_gap);
    DECLARE v_encs INT DEFAULT (SELECT COUNT(*) FROM encounter);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;
    CALL sp_scan_silent_vessels(fn_data_clock());
    CALL sp_detect_encounters(COALESCE(p_from, '1000-01-01'), COALESCE(p_to, fn_data_clock()));
    COMMIT;

    SELECT (SELECT COUNT(*) FROM signal_gap) - v_gaps AS new_gaps,
           (SELECT COUNT(*) FROM encounter)  - v_encs AS new_encounters;
END$$

-- ---------------------------------------------------------------------
-- FR11: a vessel cannot be in two ports at the same time
-- ---------------------------------------------------------------------
CREATE TRIGGER trg_visit_no_overlap_ins
BEFORE INSERT ON port_visit
FOR EACH ROW
BEGIN
    IF EXISTS (SELECT 1 FROM port_visit pv
               WHERE pv.vessel_id = NEW.vessel_id
                 AND pv.arrival_time < COALESCE(NEW.departure_time, '9999-12-31')
                 AND COALESCE(pv.departure_time, '9999-12-31') > NEW.arrival_time) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This vessel is already in a port during that time';
    END IF;
END$$

CREATE TRIGGER trg_visit_no_overlap_upd
BEFORE UPDATE ON port_visit
FOR EACH ROW
BEGIN
    IF EXISTS (SELECT 1 FROM port_visit pv
               WHERE pv.visit_id <> OLD.visit_id
                 AND pv.vessel_id = NEW.vessel_id
                 AND pv.arrival_time < COALESCE(NEW.departure_time, '9999-12-31')
                 AND COALESCE(pv.departure_time, '9999-12-31') > NEW.arrival_time) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This vessel is already in a port during that time';
    END IF;
END$$

DELIMITER ;

-- ---------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------

-- Last known position of every vessel, for the live map
CREATE VIEW vw_latest_position AS
SELECT p.vessel_id, p.ping_time, p.latitude, p.longitude, p.speed_knots, p.heading,
       EXISTS (SELECT 1 FROM signal_gap g
               WHERE g.vessel_id = p.vessel_id AND g.gap_end IS NULL) AS is_dark
FROM vessel v                     -- starting from vessel needs 1 index lookup per ship
JOIN position_ping p ON p.vessel_id = v.vessel_id
 AND p.ping_time = (SELECT MAX(p2.ping_time) FROM position_ping p2
                    WHERE p2.vessel_id = v.vessel_id);

-- Each day a vessel was seen inside a protected zone.
-- Exclusion and military zones are closed to everyone. In marine reserves and
-- restricted fishing areas passing through is legal, but a fishing vessel
-- moving slower than 5 knots is most likely fishing.
CREATE VIEW vw_zone_incursion AS
SELECT p.vessel_id, z.zone_id, z.name AS zone_name, z.zone_type,
       DATE(p.ping_time) AS incursion_date,
       MIN(p.ping_time) AS first_seen, MAX(p.ping_time) AS last_seen,
       COUNT(*) AS pings, ROUND(MIN(p.speed_knots), 1) AS min_speed,
       MAX(z.zone_type IN ('Exclusion Zone', 'Military Zone')
           OR (vt.type_name = 'Fishing Vessel' AND p.speed_knots < 5)) AS is_violation
FROM protected_zone z
JOIN position_ping p ON p.latitude  BETWEEN z.min_lat AND z.max_lat
                    AND p.longitude BETWEEN z.min_lon AND z.max_lon
JOIN vessel v        ON v.vessel_id = p.vessel_id
JOIN vessel_type vt  ON vt.type_id  = v.type_id
GROUP BY p.vessel_id, z.zone_id, z.name, z.zone_type, DATE(p.ping_time);

-- Signal gaps with their start and end positions
CREATE VIEW vw_gap_detail AS
SELECT g.gap_id, g.vessel_id, v.name AS vessel_name, g.gap_start, g.gap_end, g.duration_hours,
       g.zone_id, z.name AS zone_name, z.zone_type,
       p1.latitude AS start_lat, p1.longitude AS start_lon,
       p2.latitude AS end_lat,   p2.longitude AS end_lon,
       (g.gap_end IS NULL) AS is_ongoing
FROM signal_gap g
JOIN vessel v              ON v.vessel_id = g.vessel_id
JOIN position_ping p1      ON p1.ping_id  = g.last_ping_id
LEFT JOIN position_ping p2 ON p2.ping_id  = g.next_ping_id
LEFT JOIN protected_zone z ON z.zone_id   = g.zone_id;

CREATE VIEW vw_encounter_detail AS
SELECT e.encounter_id, e.vessel_a_id, a.name AS vessel_a, e.vessel_b_id, b.name AS vessel_b,
       e.start_time, e.end_time,
       ROUND(TIMESTAMPDIFF(MINUTE, e.start_time, e.end_time) / 60, 1) AS duration_hours,
       e.latitude, e.longitude, e.signal_off_flag
FROM encounter e
JOIN vessel a ON a.vessel_id = e.vessel_a_id
JOIN vessel b ON b.vessel_id = e.vessel_b_id;
