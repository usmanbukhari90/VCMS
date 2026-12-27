-- =====================================================================
-- transactions.sql : transaction handling examples
-- Run one example at a time in MySQL Workbench. Every example ends with
-- ROLLBACK or undoes its change, so the sample data stays as it was.
-- =====================================================================
USE vcms;

-- ---------------------------------------------------------------------
-- Example 1 - Atomicity: a change of owner is two statements that belong together
-- ---------------------------------------------------------------------
START TRANSACTION;
UPDATE ownership SET end_date = '2026-11-30'
WHERE vessel_id = 8 AND role = 'Registered Owner' AND end_date IS NULL;
INSERT INTO ownership (vessel_id, company_id, role, start_date)
VALUES (8, 15, 'Registered Owner', '2026-12-01');
SELECT company_id, role, start_date, end_date FROM ownership WHERE vessel_id = 8;   -- both rows visible
ROLLBACK;
SELECT company_id, role, start_date, end_date FROM ownership WHERE vessel_id = 8;   -- original row again

-- ---------------------------------------------------------------------
-- Example 2 - SAVEPOINT: undo one step and keep the rest
-- ---------------------------------------------------------------------
START TRANSACTION;
UPDATE vessel SET status = 'Inactive' WHERE vessel_id = 14;
SAVEPOINT after_status;
UPDATE vessel SET name = 'WRONG NAME' WHERE vessel_id = 14;
ROLLBACK TO SAVEPOINT after_status;
SELECT name, status FROM vessel WHERE vessel_id = 14;     -- old name, new status
ROLLBACK;

-- ---------------------------------------------------------------------
-- Example 3 - Rollback inside a procedure
-- The new company (999) does not exist, so the INSERT fails after the UPDATE
-- already ran. The procedure's EXIT HANDLER rolls the UPDATE back.
-- Expected: "Cannot add or update a child row", then end_date is still NULL.
-- ---------------------------------------------------------------------
CALL sp_transfer_ownership(8, 999, 'Registered Owner', '2026-12-01');
SELECT company_id, role, start_date, end_date FROM ownership WHERE vessel_id = 8;

-- ---------------------------------------------------------------------
-- Example 4 - Isolation (needs two Workbench connections, A and B)
-- ---------------------------------------------------------------------
-- A: START TRANSACTION;
-- A: SELECT status FROM alert WHERE alert_id = 1 FOR UPDATE;      -- locks the row
-- B: UPDATE alert SET status = 'Under Review' WHERE alert_id = 1; -- waits for A
-- A: COMMIT;                                                     -- now B continues
-- With FOR UPDATE two analysts cannot overwrite each other's decision unseen.
