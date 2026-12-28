# Schema and normalization

## Relational schema

Primary keys are **bold**, foreign keys are *italic*, `?` marks a column that may be NULL.

| Relation | Attributes |
|---|---|
| country | **country_id**, name, iso_code |
| vessel_type | **type_id**, type_name, description? |
| vessel | **vessel_id**, imo_number, mmsi, name, *type_id*, *flag_country_id*, gross_tonnage?, build_year?, status |
| company | **company_id**, name, *registered_country_id*, *parent_company_id*?, is_shell_suspected, incorporation_date?, description? |
| ownership | **ownership_id**, *vessel_id*, *company_id*, role, start_date, end_date? |
| position_ping | **ping_id**, *vessel_id*, ping_time, latitude, longitude, speed_knots?, heading? |
| protected_zone | **zone_id**, name, zone_type, min_lat, max_lat, min_lon, max_lon, max_silence_hours |
| port | **port_id**, name, *country_id*, latitude, longitude, description? |
| port_visit | **visit_id**, *vessel_id*, *port_id*, arrival_time, departure_time? |
| signal_gap | **gap_id**, *vessel_id*, *last_ping_id*, *next_ping_id*?, gap_start, gap_end?, duration_hours (generated), *zone_id*? |
| encounter | **encounter_id**, *vessel_a_id*, *vessel_b_id*, start_time, end_time, latitude, longitude, signal_off_flag |
| authority | **authority_id**, name, *country_id* |
| inspection | **inspection_id**, *vessel_id*, *authority_id*, *port_id*?, inspection_date, outcome, notes? |
| risk_score | **score_id**, *vessel_id*, computed_at, four components, score (generated) |
| alert | **alert_id**, *vessel_id*, *gap_id*?, *encounter_id*?, alert_type, severity, created_at, status |

Two supporting tables are not part of the ER model: `app_user` (login accounts) and
`system_setting` (the configurable thresholds that FR8 asks for).

## From the ER diagram to tables

- **1:N** relationships became a foreign key on the N side, for example `vessel.flag_country_id`.
- **M:N** relationships became their own table: `ownership` (Vessel-Company),
  `port_visit` (Vessel-Port), `encounter` (Vessel-Vessel).
- **Recursive 1:N** (company parent) became `company.parent_company_id`. NULL means a top-level owner.
- **Recursive M:N** (encounter) stores each pair once, enforced by `CHECK (vessel_a_id < vessel_b_id)`.
- **Total participation** became `NOT NULL`, **partial participation** became a nullable foreign key,
  such as `inspection.port_id` (NULL = inspected at sea).

## Functional dependencies and normal forms

**1NF.** Every column holds one atomic value and every table has a primary key.

**2NF.** Every primary key is a single column. The composite candidate keys listed
below have no attribute that depends on only a part of them.

**3NF / BCNF.** In BCNF the left side of every non-trivial dependency is a superkey.

| Relation | Candidate keys (all other attributes depend on each of them) | Result |
|---|---|---|
| country | {country_id}, {name}, {iso_code} | BCNF |
| vessel_type | {type_id}, {type_name} | BCNF |
| vessel | {vessel_id}, {imo_number}, {mmsi} | BCNF |
| company | {company_id}, {name, registered_country_id} | BCNF |
| ownership | {ownership_id}, {vessel_id, role, start_date} | BCNF |
| position_ping | {ping_id}, {vessel_id, ping_time} | BCNF |
| protected_zone | {zone_id}, {name} | BCNF |
| port | {port_id}, {name, country_id} | BCNF |
| port_visit | {visit_id}, {vessel_id, arrival_time} | BCNF |
| signal_gap | {gap_id}, {last_ping_id} | BCNF, except the generated column |
| encounter | {encounter_id}, {vessel_a_id, vessel_b_id, start_time} | BCNF |
| authority | {authority_id}, {name, country_id} | BCNF |
| inspection | {inspection_id}, {vessel_id, authority_id, inspection_date} | BCNF |
| risk_score | {score_id}, {vessel_id, computed_at} | BCNF, except the generated column |
| alert | {alert_id} | 2NF, see below |

### Why signal_gap does not break BCNF

`last_ping_id` determines `vessel_id` and `gap_start`, which looks like a transitive
dependency. But a ping can be the start of only one gap. The constraint
`UNIQUE (last_ping_id)` makes it a candidate key, so the left side is a superkey. The
same applies to `next_ping_id` for closed gaps.

### Deliberate exceptions

1. **Generated columns.** `duration_hours` depends on (gap_start, gap_end) and `score`
   depends on the four components. MySQL calculates both itself (`GENERATED ALWAYS ...
   STORED`) and nobody can write to them, so they can never disagree with their source.
   They are stored because reports filter and sort by them.
2. **`alert.vessel_id`.** For an alert with a gap, `gap_id → vessel_id` holds although
   `gap_id` is not a key of alert, so alert is strictly in 2NF. The column is still
   needed, because *Failed Inspection* and *High Risk* alerts have no gap or encounter,
   and an encounter involves two vessels. The composite foreign key
   `(gap_id, vessel_id) → signal_gap (gap_id, vessel_id)` makes it impossible for the
   two to disagree. The usual danger of redundancy, an update anomaly, cannot occur.

## Constraints (FR16)

| Rule | Enforced by |
|---|---|
| Valid coordinates | `CHECK` on ping, port, zone, encounter |
| No duplicate pings | `UNIQUE (vessel_id, ping_time)` |
| No overlapping owners for the same vessel and role | `trg_ownership_no_overlap_ins` / `_upd` |
| No inspection or alert without a valid vessel | `NOT NULL` + `FOREIGN KEY` |
| Company cannot be its own ancestor | `trg_company_no_cycle` |
| A vessel is in one port at a time | `trg_visit_no_overlap_ins` / `_upd` |
| At least one active admin | `trg_user_keep_admin` |

A `CHECK` can only look at its own row. Rules that compare several rows, such as
overlapping dates, therefore need a trigger.

## Login and accounts

- Passwords are stored as bcrypt hashes, never as text.
- The browser holds only a random session id in an `HttpOnly`, `SameSite=Strict` cookie.
- The user's role is read from the database on every request.
- After five wrong passwords a username is blocked for five minutes.
- All SQL uses placeholders, so input cannot change a query.
