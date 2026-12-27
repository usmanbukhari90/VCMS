-- =====================================================================
-- 10_seed_enforcement.sql : authorities, inspections, risk history
-- =====================================================================
USE vcms;

INSERT INTO authority (authority_id, name, country_id) VALUES
(1,  'Pakistan Coastal Inspection Service', 1), (2,  'Karachi Port State Control',  1),
(3,  'Oman Maritime Safety Office',         2), (4,  'Fujairah Harbour Authority',  3),
(5,  'Indian Ocean Fisheries Patrol',       4), (6,  'Mumbai Port State Control',   4),
(7,  'Colombo Harbour Inspectorate',        5), (8,  'Maldives Reef Protection Unit', 9),
(9,  'Mombasa Port Control',               10), (10, 'Duqm Port Inspection Office', 2);

INSERT INTO inspection (vessel_id, authority_id, port_id, inspection_date, outcome, notes) VALUES
(3,  1, 3,    '2025-06-14', 'Failed',             'Catch log incomplete. AIS unit had been switched off by hand.'),
(4,  4, 5,    '2025-08-02', 'Minor Deficiencies', 'Expired lifeboat equipment certificate.'),
(12, 10, 7,   '2025-09-21', 'Failed',             'Protected species found in the hold.'),
(1,  2, 1,    '2025-11-05', 'Passed',             NULL),
(11, 3, 4,    '2026-01-17', 'Minor Deficiencies', 'Cargo records do not match declared fish weight.'),
(6,  6, 8,    '2026-02-11', 'Passed',             NULL),
(13, 9, 11,   '2026-03-08', 'Failed',             'Bunker delivery notes missing for two voyages.'),
(5,  4, 5,    '2026-04-19', 'Detained',           'Forged cargo documents. Released after correction.'),
(7,  7, 9,    '2026-05-30', 'Minor Deficiencies', 'Fishing licence renewal pending.'),
(2,  1, NULL, '2026-06-22', 'Passed',             'Boarded at sea, nets and catch in order.'),
(14, 3, 4,    '2026-08-13', 'Passed',             NULL),
(8,  7, 9,    '2026-09-04', 'Passed',             NULL),
(3,  5, NULL, '2026-10-09', 'Minor Deficiencies', 'Boarded at sea. Tracker working, crew list outdated.'),
(15, 4, 5,    '2026-12-03', 'Passed',             NULL),
(10, 2, 1,    '2026-12-09', 'Passed',             NULL),
(12, 10, 7,   '2026-12-20', 'Detained',           'Illegal catch from Masirah reserve confirmed on board.');

UPDATE vessel SET status = 'Detained' WHERE vessel_id = 12;

-- Sample data only: date the inspection alerts to the inspection itself
UPDATE alert a
SET a.created_at = (SELECT MAX(i.inspection_date) FROM inspection i
                    WHERE i.vessel_id = a.vessel_id
                      AND i.outcome = IF(a.severity = 'Critical', 'Detained', 'Failed'))
WHERE a.alert_type = 'Failed Inspection';

-- Risk history: rebuild the score as it was every few days
CALL sp_compute_all_risk('2026-12-02 12:00:00');
CALL sp_compute_all_risk('2026-12-05 12:00:00');
CALL sp_compute_all_risk('2026-12-08 12:00:00');
CALL sp_compute_all_risk('2026-12-11 12:00:00');
CALL sp_compute_all_risk('2026-12-14 12:00:00');
CALL sp_compute_all_risk('2026-12-17 12:00:00');
CALL sp_compute_all_risk('2026-12-20 12:00:00');

-- Some alerts have already been handled
UPDATE alert SET status = 'Resolved'     WHERE created_at < '2026-12-04';
UPDATE alert SET status = 'Under Review' WHERE created_at BETWEEN '2026-12-04' AND '2026-12-10';
