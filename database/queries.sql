-- =====================================================================
-- queries.sql : 15 analytical queries (Phase 3, FR15)
--
-- Run them here in Workbench, or from the Reports page of the website, which
-- reads this same file. Lines starting with "-- @" describe each report.
-- =====================================================================
USE vcms;

-- Default parameters (the website overrides them from its filter fields)
SET @zone_id    = 1;
SET @country_id = 2;
SET @near_km    = 50;
SET @from_date  = '2026-12-01';
SET @to_date    = '2026-12-31';

-- @report dark-near-zone
-- @title Vessels that went dark near a zone
-- @about Silent periods that touched the chosen zone, or started or ended within the given distance of it.
-- @concepts multi-table JOIN, user functions, HAVING on an alias
-- @params zone_id, near_km, from_date, to_date
SELECT d.vessel_name, d.gap_start, d.gap_end, d.duration_hours,
       ROUND(LEAST(fn_distance_to_zone(d.start_lat, d.start_lon, @zone_id),
                   COALESCE(fn_distance_to_zone(d.end_lat, d.end_lon, @zone_id), 99999)), 1) AS nearest_km,
       IF(d.zone_id = @zone_id, 'Yes', 'No') AS touched_zone
FROM vw_gap_detail d
WHERE d.gap_start < DATE_ADD(@to_date, INTERVAL 1 DAY)
  AND (d.gap_end IS NULL OR d.gap_end >= @from_date)
HAVING nearest_km <= @near_km OR touched_zone = 'Yes'
ORDER BY d.gap_start DESC;

-- @report owners-by-risk
-- @title Owners ranked by high-risk vessels
-- @about Every vessel is credited to the company at the very top of its ownership chain, so shell companies cannot dilute the ranking.
-- @concepts recursive CTE, conditional aggregation, GROUP BY
WITH RECURSIVE tree AS (
    SELECT company_id AS root_id, company_id FROM company WHERE parent_company_id IS NULL
    UNION ALL
    SELECT t.root_id, c.company_id
    FROM tree t JOIN company c ON c.parent_company_id = t.company_id
),
controlled AS (
    SELECT DISTINCT t.root_id, o.vessel_id
    FROM tree t JOIN vw_current_ownership o ON o.company_id = t.company_id
    WHERE o.role <> 'Operator'
)
SELECT c.name AS ultimate_owner, co.name AS country,
       COUNT(*) AS vessels,
       SUM(r.risk_level = 'High')   AS high_risk_vessels,
       SUM(r.risk_level = 'Medium') AS medium_risk_vessels,
       ROUND(AVG(r.score), 1)       AS average_score
FROM controlled ct
JOIN company c        ON c.company_id  = ct.root_id
JOIN country co       ON co.country_id = c.registered_country_id
JOIN vw_latest_risk r ON r.vessel_id   = ct.vessel_id
GROUP BY c.company_id, c.name, co.name
ORDER BY high_risk_vessels DESC, average_score DESC;

-- @report ports-flagged
-- @title Ports most visited by flagged vessels
-- @about A vessel is flagged when its risk is not low or it has an unresolved high or critical alert.
-- @concepts JOIN, IN subquery with UNION, COUNT DISTINCT
SELECT p.name AS port, c.name AS country,
       COUNT(*)                     AS visits,
       COUNT(DISTINCT pv.vessel_id) AS flagged_vessels,
       MAX(pv.arrival_time)         AS latest_arrival
FROM port_visit pv
JOIN port p    ON p.port_id    = pv.port_id
JOIN country c ON c.country_id = p.country_id
WHERE pv.vessel_id IN (SELECT vessel_id FROM vw_latest_risk WHERE risk_level <> 'Low'
                       UNION
                       SELECT vessel_id FROM alert
                       WHERE status <> 'Resolved' AND severity IN ('High', 'Critical'))
GROUP BY p.port_id, p.name, c.name
ORDER BY visits DESC, flagged_vessels DESC;

-- @report ownership-paths
-- @title Full ownership path of every vessel
-- @about Climbs from the registered owner to the top-level parent and prints the whole path.
-- @concepts recursive CTE, string building
WITH RECURSIVE path AS (
    SELECT o.vessel_id, c.parent_company_id, 1 AS layers, CAST(c.name AS CHAR(600)) AS ownership_path
    FROM vw_current_ownership o JOIN company c ON c.company_id = o.company_id
    WHERE o.role = 'Registered Owner'
    UNION ALL
    SELECT p.vessel_id, c.parent_company_id, p.layers + 1, CONCAT(p.ownership_path, '  >  ', c.name)
    FROM path p JOIN company c ON c.company_id = p.parent_company_id
)
SELECT v.name AS vessel, p.layers, p.ownership_path
FROM path p JOIN vessel v ON v.vessel_id = p.vessel_id
WHERE p.parent_company_id IS NULL
ORDER BY p.layers DESC, v.name;

-- @report hidden-controllers
-- @title Companies controlling vessels through other companies
-- @about Top-level companies that hold more than one vessel through different companies underneath them.
-- @concepts VIEW over a recursive CTE, HAVING, GROUP_CONCAT
SELECT controller, country, vessels_controlled, companies_used, suspected_shells, vessels, through_companies
FROM vw_hidden_controllers
ORDER BY suspected_shells DESC, vessels_controlled DESC;

-- @report dark-meetings
-- @title Meetings at sea with a tracker off
-- @about Encounters where at least one vessel was silent, and which one it was.
-- @concepts two JOINs to the same table, correlated EXISTS
SELECT a.name AS vessel_a, b.name AS vessel_b, e.start_time, e.end_time,
       ROUND(TIMESTAMPDIFF(MINUTE, e.start_time, e.end_time) / 60, 1) AS hours_together,
       IF(EXISTS (SELECT 1 FROM signal_gap g WHERE g.vessel_id = e.vessel_a_id AND g.gap_start < e.end_time
                  AND (g.gap_end IS NULL OR g.gap_end > e.start_time)), 'Yes', 'No') AS a_was_dark,
       IF(EXISTS (SELECT 1 FROM signal_gap g WHERE g.vessel_id = e.vessel_b_id AND g.gap_start < e.end_time
                  AND (g.gap_end IS NULL OR g.gap_end > e.start_time)), 'Yes', 'No') AS b_was_dark
FROM encounter e
JOIN vessel a ON a.vessel_id = e.vessel_a_id
JOIN vessel b ON b.vessel_id = e.vessel_b_id
WHERE e.signal_off_flag
ORDER BY hours_together DESC;

-- @report inspect-first
-- @title Which ships should be inspected first
-- @about Vessels with medium or high risk that have not been inspected in the last 60 days.
-- @concepts NOT EXISTS anti-join, scalar subqueries
SELECT v.name AS vessel, v.imo_number, r.score, r.risk_level,
       (SELECT MAX(i.inspection_date) FROM inspection i WHERE i.vessel_id = v.vessel_id) AS last_inspection,
       (SELECT p.name FROM port_visit pv JOIN port p ON p.port_id = pv.port_id
        WHERE pv.vessel_id = v.vessel_id ORDER BY pv.arrival_time DESC LIMIT 1) AS last_port
FROM vessel v
JOIN vw_latest_risk r ON r.vessel_id = v.vessel_id
WHERE r.risk_level <> 'Low'
  AND v.status = 'Active'
  AND NOT EXISTS (SELECT 1 FROM inspection i
                  WHERE i.vessel_id = v.vessel_id
                    AND i.inspection_date >= UTC_DATE() - INTERVAL 60 DAY)
ORDER BY r.score DESC;

-- @report flag-states
-- @title Behaviour by flag state
-- @about Signal gaps and average risk of the vessels under each flag.
-- @concepts LEFT JOIN to a derived table, aggregation of an aggregate
SELECT c.name AS flag_state, COUNT(*) AS vessels,
       SUM(COALESCE(g.gaps, 0))                     AS signal_gaps,
       ROUND(SUM(COALESCE(g.gaps, 0)) / COUNT(*), 2) AS gaps_per_vessel,
       ROUND(AVG(COALESCE(r.score, 0)), 1)          AS average_score
FROM country c
JOIN vessel v ON v.flag_country_id = c.country_id
LEFT JOIN (SELECT vessel_id, COUNT(*) AS gaps FROM signal_gap GROUP BY vessel_id) g
       ON g.vessel_id = v.vessel_id
LEFT JOIN vw_latest_risk r ON r.vessel_id = v.vessel_id
GROUP BY c.country_id, c.name
ORDER BY gaps_per_vessel DESC, average_score DESC;

-- @report risk-change
-- @title Risk change since the first score
-- @about Compares each vessel's first and latest score to show who is getting worse.
-- @concepts self-join, correlated subqueries
SELECT v.name AS vessel, f.score AS first_score, l.score AS latest_score,
       l.score - f.score AS change_in_score, f.computed_at AS first_computed, l.computed_at AS last_computed
FROM vessel v
JOIN risk_score f ON f.vessel_id = v.vessel_id
 AND f.computed_at = (SELECT MIN(computed_at) FROM risk_score WHERE vessel_id = v.vessel_id)
JOIN risk_score l ON l.vessel_id = v.vessel_id
 AND l.computed_at = (SELECT MAX(computed_at) FROM risk_score WHERE vessel_id = v.vessel_id)
WHERE l.score <> f.score
ORDER BY change_in_score DESC;

-- @report above-average-silence
-- @title Vessels silent for longer than average
-- @about Total silent hours per vessel, compared with the average of all vessels that had gaps.
-- @concepts HAVING with a nested subquery
SELECT v.name AS vessel, vt.type_name AS vessel_type, COUNT(*) AS gaps, SUM(g.duration_hours) AS silent_hours
FROM signal_gap g
JOIN vessel v       ON v.vessel_id = g.vessel_id
JOIN vessel_type vt ON vt.type_id  = v.type_id
GROUP BY v.vessel_id, v.name, vt.type_name
HAVING SUM(g.duration_hours) > (SELECT AVG(total) FROM
                                (SELECT SUM(duration_hours) AS total FROM signal_gap GROUP BY vessel_id) t)
ORDER BY silent_hours DESC;

-- @report zone-activity
-- @title Activity in protected zones
-- @about Vessels seen, violation days and signal gaps for each zone, including zones with no activity.
-- @concepts two LEFT JOINs to derived tables, COALESCE
SELECT z.name AS zone, z.zone_type,
       COALESCE(i.vessels_seen, 0)   AS vessels_seen,
       COALESCE(i.violation_days, 0) AS violation_days,
       COALESCE(g.gaps, 0)           AS signal_gaps
FROM protected_zone z
LEFT JOIN (SELECT zone_id, COUNT(DISTINCT vessel_id) AS vessels_seen, SUM(is_violation) AS violation_days
           FROM vw_zone_incursion GROUP BY zone_id) i ON i.zone_id = z.zone_id
LEFT JOIN (SELECT zone_id, COUNT(*) AS gaps FROM signal_gap GROUP BY zone_id) g ON g.zone_id = z.zone_id
ORDER BY signal_gaps DESC, violation_days DESC, z.name;

-- @report authority-outcomes
-- @title Inspection results by authority
-- @about One column per outcome, with the share of inspections that found a serious problem.
-- @concepts pivot with conditional aggregation, LEFT JOIN
SELECT a.name AS authority, c.name AS country, COUNT(i.inspection_id) AS inspections,
       COALESCE(SUM(i.outcome = 'Passed'), 0)             AS passed,
       COALESCE(SUM(i.outcome = 'Minor Deficiencies'), 0) AS minor,
       COALESCE(SUM(i.outcome = 'Failed'), 0)             AS failed,
       COALESCE(SUM(i.outcome = 'Detained'), 0)           AS detained,
       ROUND(100 * SUM(i.outcome IN ('Failed', 'Detained')) / NULLIF(COUNT(i.inspection_id), 0)) AS serious_percent
FROM authority a
JOIN country c         ON c.country_id   = a.country_id
LEFT JOIN inspection i ON i.authority_id = a.authority_id
GROUP BY a.authority_id, a.name, c.name
ORDER BY inspections DESC, authority;

-- @report visited-all-ports
-- @title Vessels that visited every port of a country
-- @about Finds vessels for which no port of the chosen country is missing from their visits.
-- @concepts relational division with double NOT EXISTS
-- @params country_id
SELECT v.name AS vessel, v.imo_number
FROM vessel v
WHERE EXISTS (SELECT 1 FROM port WHERE country_id = @country_id)
  AND NOT EXISTS (SELECT 1 FROM port p
                  WHERE p.country_id = @country_id
                    AND NOT EXISTS (SELECT 1 FROM port_visit pv
                                    WHERE pv.vessel_id = v.vessel_id AND pv.port_id = p.port_id))
ORDER BY v.name;

-- @report related-meetings
-- @title Meetings between ships of the same hidden owner
-- @about Two ships with different registered owners that met at sea although the same company controls both.
-- @concepts multiple JOINs, stored function in the join condition
SELECT a.name AS vessel_a, oa.company_name AS owner_a, b.name AS vessel_b, ob.company_name AS owner_b,
       top.name AS common_controller, COUNT(*) AS meetings, SUM(e.signal_off_flag) AS with_tracker_off
FROM encounter e
JOIN vessel a ON a.vessel_id = e.vessel_a_id
JOIN vessel b ON b.vessel_id = e.vessel_b_id
JOIN vw_current_ownership oa ON oa.vessel_id = a.vessel_id AND oa.role = 'Registered Owner'
JOIN vw_current_ownership ob ON ob.vessel_id = b.vessel_id AND ob.role = 'Registered Owner'
JOIN company top ON top.company_id = fn_ultimate_parent(oa.company_id)
                AND top.company_id = fn_ultimate_parent(ob.company_id)
WHERE oa.company_id <> ob.company_id
GROUP BY a.vessel_id, a.name, oa.company_name, b.vessel_id, b.name, ob.company_name, top.name
ORDER BY with_tracker_off DESC, meetings DESC;

-- @report close-pings
-- @title Raw pings of two ships within 500 m
-- @about The self-join behind encounter detection, before pings are combined into meetings.
-- @concepts SELF-JOIN, user function, aggregation
-- @params from_date, to_date
SELECT v1.name AS vessel_a, v2.name AS vessel_b, COUNT(*) AS close_pings,
       MIN(p1.ping_time) AS first_seen, MAX(p1.ping_time) AS last_seen,
       ROUND(1000 * MIN(fn_distance_km(p1.latitude, p1.longitude, p2.latitude, p2.longitude))) AS closest_metres
FROM position_ping p1
JOIN position_ping p2 ON p2.vessel_id > p1.vessel_id
                     AND p2.ping_time = p1.ping_time
                     AND ABS(p2.latitude - p1.latitude) < 0.005
JOIN vessel v1 ON v1.vessel_id = p1.vessel_id
JOIN vessel v2 ON v2.vessel_id = p2.vessel_id
WHERE p1.ping_time >= @from_date AND p1.ping_time < DATE_ADD(@to_date, INTERVAL 1 DAY)
  AND fn_distance_km(p1.latitude, p1.longitude, p2.latitude, p2.longitude) <= 0.5
  AND NOT fn_is_near_port(p1.latitude, p1.longitude)
GROUP BY v1.vessel_id, v1.name, v2.vessel_id, v2.name
ORDER BY close_pings DESC;
