-- =====================================================================
-- optimization.sql : index and query optimization analysis
--
-- MySQL can hide an index from the optimizer (INVISIBLE) without dropping it,
-- which gives a fair before/after comparison. Run each block in order and
-- compare the "actual time" and "rows" values of EXPLAIN ANALYZE.
-- =====================================================================
USE vcms;
ANALYZE TABLE position_ping, signal_gap, alert;

-- ---------------------------------------------------------------------
-- 1. Encounter self-join: idx_ping_time (ping_time, vessel_id, latitude, longitude)
--    It is a COVERING index: the join never has to open the table itself.
-- ---------------------------------------------------------------------
ALTER TABLE position_ping ALTER INDEX idx_ping_time INVISIBLE;
EXPLAIN ANALYZE
SELECT COUNT(*) FROM position_ping p1
JOIN position_ping p2 ON p2.ping_time = p1.ping_time AND p2.vessel_id > p1.vessel_id
WHERE p1.ping_time >= '2026-12-10' AND p1.ping_time < '2026-12-11'
  AND ABS(p1.latitude - p2.latitude) < 0.005;

ALTER TABLE position_ping ALTER INDEX idx_ping_time VISIBLE;
EXPLAIN ANALYZE
SELECT COUNT(*) FROM position_ping p1
JOIN position_ping p2 ON p2.ping_time = p1.ping_time AND p2.vessel_id > p1.vessel_id
WHERE p1.ping_time >= '2026-12-10' AND p1.ping_time < '2026-12-11'
  AND ABS(p1.latitude - p2.latitude) < 0.005;

-- ---------------------------------------------------------------------
-- 2. Pings inside a zone: idx_ping_location (latitude, longitude)
-- ---------------------------------------------------------------------
ALTER TABLE position_ping ALTER INDEX idx_ping_location INVISIBLE;
EXPLAIN ANALYZE
SELECT vessel_id, ping_time FROM position_ping
WHERE latitude BETWEEN 20.0 AND 20.8 AND longitude BETWEEN 58.95 AND 59.5;

ALTER TABLE position_ping ALTER INDEX idx_ping_location VISIBLE;
EXPLAIN ANALYZE
SELECT vessel_id, ping_time FROM position_ping
WHERE latitude BETWEEN 20.0 AND 20.8 AND longitude BETWEEN 58.95 AND 59.5;

-- ---------------------------------------------------------------------
-- 3. Query rewrite: a function on the column hides it from the index.
--    The second version asks for the same rows as a range.
-- ---------------------------------------------------------------------
EXPLAIN ANALYZE
SELECT vessel_id, latitude, longitude FROM position_ping WHERE DATE(ping_time) = '2026-12-10';

EXPLAIN ANALYZE
SELECT vessel_id, latitude, longitude FROM position_ping
WHERE ping_time >= '2026-12-10' AND ping_time < '2026-12-11';

-- ---------------------------------------------------------------------
-- 4. Previous ping of a vessel. This runs inside the trigger on EVERY insert.
--    The UNIQUE (vessel_id, ping_time) key answers it by reading one row.
-- ---------------------------------------------------------------------
EXPLAIN ANALYZE
SELECT ping_id FROM position_ping
WHERE vessel_id = 3 AND ping_time < '2026-12-15'
ORDER BY ping_time DESC LIMIT 1;
