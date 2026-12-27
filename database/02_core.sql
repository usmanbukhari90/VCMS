-- =====================================================================
-- 02_core.sql : configuration function and account safety trigger
-- =====================================================================
USE vcms;

DELIMITER $$

-- Returns one configured threshold. Every detection rule reads its limits here,
-- so an admin can tune the system without changing SQL code.
CREATE FUNCTION fn_setting(p_key VARCHAR(40))
RETURNS DECIMAL(10,2)
READS SQL DATA
BEGIN
    DECLARE v_value DECIMAL(10,2);
    SELECT setting_value INTO v_value FROM system_setting WHERE setting_key = p_key;
    IF v_value IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Unknown system setting';
    END IF;
    RETURN v_value;
END$$

-- The system must always keep at least one active administrator.
CREATE TRIGGER trg_user_keep_admin
BEFORE UPDATE ON app_user
FOR EACH ROW
BEGIN
    IF OLD.role = 'Admin' AND OLD.is_active
       AND (NEW.role <> 'Admin' OR NOT NEW.is_active)
       AND (SELECT COUNT(*) FROM app_user
            WHERE role = 'Admin' AND is_active AND user_id <> OLD.user_id) = 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'At least one active administrator is required';
    END IF;
END$$

DELIMITER ;
