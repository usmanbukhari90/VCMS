# Enforcement, reports and optimization (FR12 - FR15)

Files: `database/05_enforcement.sql`, `06_indexes.sql`, `10_seed_enforcement.sql`,
`queries.sql`, `optimization.sql`, `server/routes/enforcement.js`, `server/reports.js`,
pages *Dashboard*, *Alerts*, *Inspections*, *Risk scores*, *Reports*.

## Risk score

`sp_compute_risk` adds four parts. Each has a limit, so one bad habit alone cannot
fill the whole score.

| Part | Limit | Points |
|---|---|---|
| Gaps and zones | 40 | Zone gap 12 (16 if 12 h or longer), other gap 3, day with a zone violation 4 |
| Encounters | 25 | With a tracker off 15, otherwise 6 |
| Inspections | 20 | Detained 12, failed 8, minor deficiencies 3 |
| Ownership | 15 | Suspected shell in the chain 7, three or more layers 4, two or more earlier owners 4 |

Gaps, violations and encounters count for 90 days, inspections for two years. 50 points
or more is high risk, 25 or more is medium. Every calculation adds a row, so the history is
kept. `sp_compute_all_risk` scores the fleet with a cursor inside one transaction.

These weights are our own judgement. They are not an official standard.

## Triggers

| Trigger | Purpose |
|---|---|
| `trg_inspection_raise_alert` | Alert for a failed inspection or a detention |
| `trg_risk_raise_alert` | Alert when a score *crosses* the high-risk line, not each time it stays above |
| `trg_alert_status_flow` | A resolved alert must be reviewed again before it can be open |
| `trg_inspection_validate` | No inspection dates in the future |

`sp_record_inspection` saves the inspection, the vessel status, the alert and the new score
in one transaction.

## Queries

`queries.sql` holds 15 queries. Together they use inner, outer, self and anti-joins,
correlated and nested subqueries, `HAVING`, conditional aggregation, views, recursive
CTEs and relational division. The Reports page reads the same file.

## Index and query optimization

Measured with `EXPLAIN ANALYZE` on MySQL 8.0.43 with 7,309 pings (`optimization.sql`).
Times differ between computers. The number of rows read is the better comparison.

| Query | Before | After | Reason |
|---|---|---|---|
| Encounter self-join, one day | 1,189 ms | 6.4 ms | `idx_ping_time` finds the 15 pings of the same hour directly. Without it about 5,400 rows were read for each of 366 pings. |
| Pings on one day | 9.9 ms, 7,309 rows read | 0.35 ms, 366 rows read | `DATE(ping_time) = ...` hides the column from the index. A range `>= ... AND < ...` can use it. |
| Previous ping of a vessel | | 0.13 ms, 1 row read | Uses `UNIQUE (vessel_id, ping_time)` backwards. It runs in the trigger on every insert. |

`idx_ping_time` also contains `vessel_id`, `latitude` and `longitude`. It is a *covering
index*: the join is answered from the index alone.

Two more improvements came from measuring the website:

- **Latest position of each ship** (`vw_latest_position`): the live map took 2.9 s. The
  subquery ran for every ping. Starting from `vessel` runs it once per ship, and the map
  now loads in 0.3 s.
- **Encounter detection**: 10.6 s, because a stored function was called for every pair of
  pings. A simple comparison of latitudes now removes most pairs first: 3.3 s.

Indexes are not free, because every insert must update them. Each index in
`06_indexes.sql` was therefore added for a named query.
