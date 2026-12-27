-- =====================================================================
-- 05_enforcement.sql : inspections, risk scoring, alerts (FR12 - FR14)
-- The FR15 reports are in queries.sql.
-- =====================================================================
USE vcms;

-- Newest score of every vessel
CREATE VIEW vw_latest_risk AS
SELECT rs.vessel_id, rs.computed_at, rs.score, rs.gap_component, rs.encounter_component,
       rs.inspection_component, rs.ownership_component,
       CASE WHEN rs.score >= fn_setting('high_risk_score')   THEN 'High'
            WHEN rs.score >= fn_setting('medium_risk_score') THEN 'Medium'
            ELSE 'Low' END AS risk_level
FROM risk_score rs
WHERE rs.computed_at = (SELECT MAX(r2.computed_at) FROM risk_score r2
                        WHERE r2.vessel_id = rs.vessel_id);

CREATE VIEW vw_alert_detail AS
SELECT a.alert_id, a.vessel_id, v.name AS vessel_name, a.alert_type, a.severity, a.status,
       a.created_at, a.gap_id, a.encounter_id,
       g.gap_start, g.gap_end, g.duration_hours, z.name AS zone_name,
       e.start_time AS encounter_start, e.end_time AS encounter_end,
       other.name AS other_vessel
FROM alert a
JOIN vessel v              ON v.vessel_id    = a.vessel_id
LEFT JOIN signal_gap g     ON g.gap_id       = a.gap_id
LEFT JOIN protected_zone z ON z.zone_id      = g.zone_id
LEFT JOIN encounter e      ON e.encounter_id = a.encounter_id
LEFT JOIN vessel other     ON other.vessel_id = IF(e.vessel_a_id = a.vessel_id, e.vessel_b_id, e.vessel_a_id);

DELIMITER $$

-- ---------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------
CREATE TRIGGER trg_inspection_validate
BEFORE INSERT ON inspection
FOR EACH ROW
BEGIN
    IF NEW.inspection_date > UTC_DATE() + INTERVAL 1 DAY THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Inspection date is in the future';
    END IF;
END$$

CREATE TRIGGER trg_inspection_raise_alert
AFTER INSERT ON inspection
FOR EACH ROW
BEGIN
    IF NEW.outcome IN ('Failed', 'Detained') THEN
        INSERT INTO alert (vessel_id, alert_type, severity)
        VALUES (NEW.vessel_id, 'Failed Inspection',
                IF(NEW.outcome = 'Detained', 'Critical', 'High'));
    END IF;
END$$

-- Raise one alert at the moment a vessel crosses the high-risk line,
-- not on every later calculation while it stays above it.
CREATE TRIGGER trg_risk_raise_alert
AFTER INSERT ON risk_score
FOR EACH ROW
BEGIN
    DECLARE v_limit DECIMAL(10,2) DEFAULT fn_setting('high_risk_score');
    DECLARE v_previous DECIMAL(5,2);
    SET v_previous = (SELECT score FROM risk_score
                      WHERE vessel_id = NEW.vessel_id AND computed_at < NEW.computed_at
                      ORDER BY computed_at DESC LIMIT 1);
    IF NEW.score >= v_limit AND COALESCE(v_previous, 0) < v_limit THEN
        INSERT INTO alert (vessel_id, alert_type, severity, created_at)
        VALUES (NEW.vessel_id, 'High Risk', 'High', NEW.computed_at);
    END IF;
END$$

-- FR14: a resolved alert must be reviewed again before it can be reopened
CREATE TRIGGER trg_alert_status_flow
BEFORE UPDATE ON alert
FOR EACH ROW
BEGIN
    IF OLD.status = 'Resolved' AND NEW.status = 'Open' THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'A resolved alert must go back to Under Review, not directly to Open';
    END IF;
END$$

-- ---------------------------------------------------------------------
-- FR13: risk score of one vessel (0 - 100)
--
--   Signal gaps & zones (max 40): zone gap 12, +4 if long; other gap 3;
--                                 each day of a zone violation 4
--   Encounters          (max 25): dark 15, normal 6
--   Inspections         (max 20): detained 12, failed 8, minor deficiencies 3
--   Ownership           (max 15): suspected shell in the chain 7,
--                                 3 or more ownership layers 4,
--                                 2 or more earlier owners 4
--
-- p_as_of = NULL calculates the score now. A past date rebuilds the score as
-- it would have been on that date, which is how the sample history was made.
-- ---------------------------------------------------------------------
CREATE PROCEDURE sp_compute_risk(IN p_vessel_id INT UNSIGNED, IN p_as_of DATETIME)
BEGIN
    DECLARE v_to, v_from, v_now DATETIME;
    DECLARE v_gap, v_zone, v_enc, v_insp, v_own DECIMAL(8,2) DEFAULT 0;
    DECLARE v_shell, v_layers, v_past_owners INT DEFAULT 0;

    SET v_now  = COALESCE(p_as_of, UTC_TIMESTAMP());
    SET v_to   = COALESCE(p_as_of, fn_data_clock(), v_now);
    SET v_from = v_to - INTERVAL fn_setting('risk_window_days') DAY;

    SELECT COALESCE(SUM(CASE WHEN zone_id IS NULL THEN 3
                             WHEN duration_hours >= fn_setting('critical_gap_hours') THEN 16
                             ELSE 12 END), 0)
    INTO v_gap
    FROM signal_gap
    WHERE vessel_id = p_vessel_id AND gap_start BETWEEN v_from AND v_to;

    SELECT COALESCE(SUM(is_violation), 0) * 4 INTO v_zone
    FROM vw_zone_incursion
    WHERE vessel_id = p_vessel_id AND incursion_date BETWEEN DATE(v_from) AND DATE(v_to);

    SELECT COALESCE(SUM(IF(signal_off_flag, 15, 6)), 0) INTO v_enc
    FROM encounter
    WHERE (vessel_a_id = p_vessel_id OR vessel_b_id = p_vessel_id)
      AND start_time BETWEEN v_from AND v_to;

    SELECT COALESCE(SUM(CASE outcome WHEN 'Detained' THEN 12
                                     WHEN 'Failed' THEN 8
                                     WHEN 'Minor Deficiencies' THEN 3
                                     ELSE 0 END), 0)
    INTO v_insp
    FROM inspection
    WHERE vessel_id = p_vessel_id
      AND inspection_date BETWEEN DATE(v_now) - INTERVAL fn_setting('inspection_window_days') DAY
                              AND DATE(v_now);

    -- walk up the ownership chain of the owners in force on that date
    WITH RECURSIVE chain AS (
        SELECT c.company_id, c.parent_company_id, c.is_shell_suspected, 1 AS layer
        FROM ownership o JOIN company c ON c.company_id = o.company_id
        WHERE o.vessel_id = p_vessel_id
          AND o.role IN ('Registered Owner', 'Beneficial Owner')
          AND o.start_date <= DATE(v_now)
          AND (o.end_date IS NULL OR o.end_date >= DATE(v_now))
        UNION ALL
        SELECT p.company_id, p.parent_company_id, p.is_shell_suspected, ch.layer + 1
        FROM chain ch JOIN company p ON p.company_id = ch.parent_company_id
    )
    SELECT COALESCE(MAX(is_shell_suspected), 0), COALESCE(MAX(layer), 0)
    INTO v_shell, v_layers FROM chain;

    SELECT COUNT(*) INTO v_past_owners
    FROM ownership
    WHERE vessel_id = p_vessel_id AND role = 'Registered Owner' AND end_date < DATE(v_now);

    SET v_own = IF(v_shell, 7, 0) + IF(v_layers >= 3, 4, 0) + IF(v_past_owners >= 2, 4, 0);

    INSERT INTO risk_score (vessel_id, computed_at, gap_component, encounter_component,
                            inspection_component, ownership_component)
    VALUES (p_vessel_id, v_now, LEAST(40, v_gap + v_zone), LEAST(25, v_enc),
            LEAST(20, v_insp), LEAST(15, v_own)) AS new
    ON DUPLICATE KEY UPDATE                       -- calculated twice within one second
        gap_component        = new.gap_component,
        encounter_component  = new.encounter_component,
        inspection_component = new.inspection_component,
        ownership_component  = new.ownership_component;
END$$

-- Scores the whole fleet. Uses a CURSOR inside a TRANSACTION: either every
-- vessel gets a new score or none does.
CREATE PROCEDURE sp_compute_all_risk(IN p_as_of DATETIME)
BEGIN
    DECLARE v_done BOOLEAN DEFAULT FALSE;
    DECLARE v_id INT UNSIGNED;
    DECLARE cur_vessels CURSOR FOR
        SELECT vessel_id FROM vessel WHERE status <> 'Decommissioned';
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = TRUE;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;
    OPEN cur_vessels;
    vessel_loop: LOOP
        FETCH cur_vessels INTO v_id;
        IF v_done THEN
            LEAVE vessel_loop;
        END IF;
        CALL sp_compute_risk(v_id, p_as_of);
    END LOOP;
    CLOSE cur_vessels;
    COMMIT;
END$$

-- ---------------------------------------------------------------------
-- FR12: record an inspection. The inspection, the vessel's status, the alert
-- (from the trigger) and the new risk score are saved as one TRANSACTION.
-- ---------------------------------------------------------------------
CREATE PROCEDURE sp_record_inspection(
    IN p_vessel_id    INT UNSIGNED,
    IN p_authority_id INT UNSIGNED,
    IN p_port_id      INT UNSIGNED,
    IN p_date         DATE,
    IN p_outcome      VARCHAR(20),
    IN p_notes        TEXT)
BEGIN
    DECLARE v_id INT UNSIGNED;
    DECLARE v_latest DATE;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    SELECT MAX(inspection_date) INTO v_latest FROM inspection WHERE vessel_id = p_vessel_id;

    INSERT INTO inspection (vessel_id, authority_id, port_id, inspection_date, outcome, notes)
    VALUES (p_vessel_id, p_authority_id, p_port_id, p_date, p_outcome, p_notes);
    SET v_id = LAST_INSERT_ID();

    -- only the newest inspection decides the vessel's current status
    IF v_latest IS NULL OR p_date >= v_latest THEN
        IF p_outcome = 'Detained' THEN
            UPDATE vessel SET status = 'Detained' WHERE vessel_id = p_vessel_id;
        ELSEIF p_outcome = 'Passed' THEN
            UPDATE vessel SET status = 'Active'
            WHERE vessel_id = p_vessel_id AND status = 'Detained';
        END IF;
    END IF;

    CALL sp_compute_risk(p_vessel_id, NULL);

    COMMIT;
    SELECT v_id AS inspection_id;
END$$

DELIMITER ;
