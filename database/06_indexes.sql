-- =====================================================================
-- 06_indexes.sql : secondary indexes
--
-- PRIMARY KEY, UNIQUE and FOREIGN KEY constraints already have indexes.
-- These are the extra ones, each added for a specific query.
-- See optimization.sql and docs/ENFORCEMENT.md for before/after results.
-- =====================================================================
USE vcms;

-- Encounter self-join: find other vessels' pings around the same time
CREATE INDEX idx_ping_time      ON position_ping (ping_time, vessel_id, latitude, longitude);

-- Zone incursions: pings inside a bounding box
CREATE INDEX idx_ping_location  ON position_ping (latitude, longitude);

-- Reports on gaps in a period
CREATE INDEX idx_gap_start      ON signal_gap (gap_start);

-- Alert queue: filtered by status, newest first
CREATE INDEX idx_alert_queue    ON alert (status, created_at);

-- Inspection history in a period
CREATE INDEX idx_inspection_date ON inspection (inspection_date);

-- Vessel search by name
CREATE INDEX idx_vessel_name    ON vessel (name);
