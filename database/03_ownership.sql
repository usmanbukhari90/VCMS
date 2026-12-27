-- =====================================================================
-- 03_ownership.sql : vessels, companies and ownership logic (FR1 - FR5)
-- =====================================================================
USE vcms;

DELIMITER $$

-- ---------------------------------------------------------------------
-- FR16: no overlapping ownership records for the same vessel and role
-- Two periods overlap when each one starts before the other one ends.
-- end_date is the last day of ownership, so a new owner starts the day after.
-- ---------------------------------------------------------------------
CREATE TRIGGER trg_ownership_no_overlap_ins
BEFORE INSERT ON ownership
FOR EACH ROW
BEGIN
    IF EXISTS (SELECT 1 FROM ownership o
               WHERE o.vessel_id = NEW.vessel_id
                 AND o.role      = NEW.role
                 AND o.start_date <= COALESCE(NEW.end_date, '9999-12-31')
                 AND COALESCE(o.end_date, '9999-12-31') >= NEW.start_date) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'This vessel already has an owner in that role for the given period';
    END IF;
END$$

CREATE TRIGGER trg_ownership_no_overlap_upd
BEFORE UPDATE ON ownership
FOR EACH ROW
BEGIN
    IF EXISTS (SELECT 1 FROM ownership o
               WHERE o.ownership_id <> OLD.ownership_id
                 AND o.vessel_id = NEW.vessel_id
                 AND o.role      = NEW.role
                 AND o.start_date <= COALESCE(NEW.end_date, '9999-12-31')
                 AND COALESCE(o.end_date, '9999-12-31') >= NEW.start_date) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'This vessel already has an owner in that role for the given period';
    END IF;
END$$

-- ---------------------------------------------------------------------
-- A company can never be its own ancestor. Without this rule a loop
-- (A owns B, B owns A) would break every recursive ownership query.
-- ---------------------------------------------------------------------
CREATE TRIGGER trg_company_no_cycle
BEFORE UPDATE ON company
FOR EACH ROW
BEGIN
    IF NEW.parent_company_id IS NOT NULL AND EXISTS (
        WITH RECURSIVE ancestors AS (
            SELECT company_id, parent_company_id
            FROM company WHERE company_id = NEW.parent_company_id
            UNION                                  -- UNION (not ALL) stops on repeats
            SELECT c.company_id, c.parent_company_id
            FROM company c JOIN ancestors a ON c.company_id = a.parent_company_id
        )
        SELECT 1 FROM ancestors WHERE company_id = NEW.company_id
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'A company cannot be its own parent or ancestor';
    END IF;
END$$

-- Top-level company at the end of the parent chain.
CREATE FUNCTION fn_ultimate_parent(p_company_id INT UNSIGNED)
RETURNS INT UNSIGNED
READS SQL DATA
BEGIN
    DECLARE v_current INT UNSIGNED DEFAULT p_company_id;
    DECLARE v_parent  INT UNSIGNED;
    SELECT parent_company_id INTO v_parent FROM company WHERE company_id = v_current;
    WHILE v_parent IS NOT NULL DO
        SET v_current = v_parent;
        SELECT parent_company_id INTO v_parent FROM company WHERE company_id = v_current;
    END WHILE;
    RETURN v_current;
END$$

-- ---------------------------------------------------------------------
-- FR4: trace a vessel's ownership chain up to the top parent company
-- ---------------------------------------------------------------------
CREATE PROCEDURE sp_trace_ownership(IN p_vessel_id INT UNSIGNED)
BEGIN
    WITH RECURSIVE chain AS (
        -- anchor: companies that hold a current role on this vessel
        SELECT o.role, c.company_id, c.name, c.parent_company_id,
               c.registered_country_id, c.is_shell_suspected, 0 AS depth
        FROM ownership o
        JOIN company c ON c.company_id = o.company_id
        WHERE o.vessel_id = p_vessel_id
          AND o.start_date <= UTC_DATE()
          AND (o.end_date IS NULL OR o.end_date >= UTC_DATE())
        UNION ALL
        -- recursive step: climb to the parent
        SELECT ch.role, p.company_id, p.name, p.parent_company_id,
               p.registered_country_id, p.is_shell_suspected, ch.depth + 1
        FROM chain ch
        JOIN company p ON p.company_id = ch.parent_company_id
    )
    SELECT ch.role, ch.depth, ch.company_id, ch.name, co.name AS country,
           ch.is_shell_suspected, (ch.parent_company_id IS NULL) AS is_ultimate_owner
    FROM chain ch
    JOIN country co ON co.country_id = ch.registered_country_id
    ORDER BY ch.role, ch.depth;
END$$

-- ---------------------------------------------------------------------
-- Transfer a role to a new company. Closing the old record and opening the
-- new one must both happen or neither: a TRANSACTION with rollback on error.
-- ---------------------------------------------------------------------
CREATE PROCEDURE sp_transfer_ownership(
    IN p_vessel_id      INT UNSIGNED,
    IN p_new_company_id INT UNSIGNED,
    IN p_role           VARCHAR(20),
    IN p_transfer_date  DATE)
BEGIN
    DECLARE v_old_id    INT UNSIGNED;
    DECLARE v_old_start DATE;
    DECLARE v_old_comp  INT UNSIGNED;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

    SELECT MAX(ownership_id) INTO v_old_id
    FROM ownership
    WHERE vessel_id = p_vessel_id AND role = p_role AND end_date IS NULL;

    IF v_old_id IS NOT NULL THEN
        SELECT start_date, company_id INTO v_old_start, v_old_comp
        FROM ownership WHERE ownership_id = v_old_id FOR UPDATE;

        IF v_old_comp = p_new_company_id THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This company already holds that role';
        END IF;
        IF p_transfer_date <= v_old_start THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Transfer date must be after the current owner''s start date';
        END IF;

        UPDATE ownership
        SET end_date = DATE_SUB(p_transfer_date, INTERVAL 1 DAY)
        WHERE ownership_id = v_old_id;
    END IF;

    INSERT INTO ownership (vessel_id, company_id, role, start_date)
    VALUES (p_vessel_id, p_new_company_id, p_role, p_transfer_date);

    COMMIT;
END$$

DELIMITER ;

-- ---------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------

-- Ownership records that are in force today
CREATE VIEW vw_current_ownership AS
SELECT o.ownership_id, o.vessel_id, o.role, o.start_date,
       c.company_id, c.name AS company_name, c.is_shell_suspected,
       co.name AS company_country
FROM ownership o
JOIN company c  ON c.company_id  = o.company_id
JOIN country co ON co.country_id = c.registered_country_id
WHERE o.start_date <= UTC_DATE()
  AND (o.end_date IS NULL OR o.end_date >= UTC_DATE());

-- One row per vessel with everything the list screens need
CREATE VIEW vw_vessel_overview AS
SELECT v.vessel_id, v.imo_number, v.mmsi, v.name, v.status,
       v.type_id, vt.type_name, v.flag_country_id,
       c.name AS flag_country, c.iso_code AS flag_iso,
       v.gross_tonnage, v.build_year,
       own.company_name AS registered_owner,
       COALESCE(rs.score, 0) AS risk_score,
       CASE WHEN rs.score >= fn_setting('high_risk_score')   THEN 'High'
            WHEN rs.score >= fn_setting('medium_risk_score') THEN 'Medium'
            ELSE 'Low' END AS risk_level,
       (SELECT COUNT(*) FROM alert a
        WHERE a.vessel_id = v.vessel_id AND a.status <> 'Resolved') AS active_alerts
FROM vessel v
JOIN vessel_type vt ON vt.type_id  = v.type_id
JOIN country c      ON c.country_id = v.flag_country_id
LEFT JOIN vw_current_ownership own
       ON own.vessel_id = v.vessel_id AND own.role = 'Registered Owner'
LEFT JOIN risk_score rs
       ON rs.vessel_id = v.vessel_id
      AND rs.computed_at = (SELECT MAX(r2.computed_at) FROM risk_score r2
                            WHERE r2.vessel_id = v.vessel_id);

-- FR5: top-level companies that control more than one vessel through
-- different companies underneath them
CREATE VIEW vw_hidden_controllers AS
WITH RECURSIVE tree AS (
    SELECT company_id AS root_id, company_id
    FROM company WHERE parent_company_id IS NULL
    UNION ALL
    SELECT t.root_id, c.company_id
    FROM tree t JOIN company c ON c.parent_company_id = t.company_id
)
SELECT root.company_id AS controller_id, root.name AS controller, co.name AS country,
       COUNT(DISTINCT cur.vessel_id)  AS vessels_controlled,
       COUNT(DISTINCT cur.company_id) AS companies_used,
       COUNT(DISTINCT CASE WHEN cur.is_shell_suspected THEN cur.company_id END) AS suspected_shells,
       GROUP_CONCAT(DISTINCT v.name ORDER BY v.name SEPARATOR ', ')               AS vessels,
       GROUP_CONCAT(DISTINCT cur.company_name ORDER BY cur.company_name SEPARATOR ', ') AS through_companies
FROM tree t
JOIN company root ON root.company_id = t.root_id
JOIN country co   ON co.country_id   = root.registered_country_id
JOIN vw_current_ownership cur ON cur.company_id = t.company_id
JOIN vessel v     ON v.vessel_id = cur.vessel_id
GROUP BY root.company_id, root.name, co.name
HAVING vessels_controlled > 1 AND companies_used > 1;
