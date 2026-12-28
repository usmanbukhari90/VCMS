# Vessel Compliance Monitoring System (VCMS)

CS-220 Database Systems, semester project, BESE-16B, Fall 2026.

Ships broadcast their position through a device called AIS. Some switch it off to
fish in protected areas or to transfer cargo unseen, and hide their owners behind
shell companies. VCMS stores ships, owners, positions, protected zones, ports and
inspections in one MySQL database. The database itself detects suspicious
behaviour, raises alerts and gives every ship a risk score. A website shows the
results.

## Run it

You need [Node.js](https://nodejs.org) 20 or newer and MySQL 8.0 (running).

```
npm install
npm run setup
npm start
```

`npm run setup` asks for your MySQL user and password the first time, saves them in
`.env` (never committed), and builds the database `vcms` with sample data. It takes
about 20 seconds. Then open <http://localhost:3000>.

| Username | Role | Can do |
|---|---|---|
| `admin` | Admin | Everything, including users and settings |
| `analyst` | Analyst | Vessels, owners, zones, positions, detection, alerts |
| `inspector` | Inspector | Inspections, port visits, alerts |
| `viewer` | Viewer | Read everything, run reports |

The password of all demo accounts is `Vcms@2026`. These accounts are for a local
demo only.

To start again with fresh sample data, run `npm run setup` again and answer `yes`.

If you already have a `vcms` database from an older version, run `npm run update` once.
It adds the descriptions of companies and ports and keeps all your data.

**If something goes wrong**

- *MySQL refused the login*: correct `DB_PASSWORD` in `.env`.
- *Port 3000 is already in use*: change `PORT` in `.env`.

## Online version

https://vessel-vcms.vercel.app

Vercel serves the website files in `public/` and passes `/api` and `/lib` on to Railway,
which runs the server and MySQL (see `vercel.json`). The demo passwords do not work there.

## What is in the project

| Folder | Content |
|---|---|
| `database/01` to `11` | Tables, functions, triggers, procedures, views, indexes, sample data. Setup runs them in order. |
| `database/queries.sql` | 15 analytical queries, also shown on the Reports page |
| `database/transactions.sql` | Transaction examples |
| `database/optimization.sql` | Index and query optimization analysis |
| `server/` | Web server (Express). Contains no detection rules, it calls the database. |
| `public/` | Website (HTML, CSS, JavaScript, no framework) |
| `scripts/` | Database setup and AIS import |
| `docs/` | Design documentation |

The numbered SQL files can also be run one by one in MySQL Workbench.

## Documentation

- [Schema and normalization](docs/SCHEMA.md)
- [Vessels and ownership](docs/OWNERSHIP.md)
- [Detection](docs/DETECTION.md)
- [Enforcement, reports and optimization](docs/ENFORCEMENT.md)

## Pictures and maps

- The ships are 3D models built in code (`public/js/3d`) with [three.js](https://threejs.org), MIT licence.
  The small pictures in `public/img/ships` were made from the same models.
- Satellite map: NASA Blue Marble, public domain. Coastlines: Natural Earth, public domain.
- Flags: [flag-icons](https://github.com/lipis/flag-icons), MIT licence.
- Port photos: Wikimedia Commons. Author and licence are shown with each photo and listed in
  `public/js/port-photos.js`.
- Company logos and zone signs were drawn for this project. All companies and vessels are invented.

## Where each requirement is implemented

| Requirement | Database | Page |
|---|---|---|
| FR1 vessels | `vessel`, `vw_vessel_overview` | Vessels |
| FR2 companies and parents | `company` (recursive FK), `trg_company_no_cycle` | Companies |
| FR3 ownership history | `ownership`, `sp_transfer_ownership` | Ownership |
| FR4 trace ownership chain | `sp_trace_ownership` (recursive CTE) | Vessel page |
| FR5 hidden controllers | `vw_hidden_controllers` | Companies |
| FR6 position pings | `position_ping` | Live map, Position data |
| FR7 protected zones | `protected_zone` | Protected zones |
| FR8 signal gaps | `trg_ping_detect_gap`, `sp_process_ping`, `sp_scan_silent_vessels` | Signal gaps |
| FR9 zone alerts | `fn_gap_zone`, `trg_gap_raise_alert` | Alerts |
| FR10 encounters | `sp_detect_encounters` (self-join) | Encounters |
| FR11 port visits | `port_visit`, `trg_visit_no_overlap_*` | Ports and visits |
| FR12 inspections | `sp_record_inspection` | Inspections |
| FR13 risk score history | `sp_compute_risk`, `sp_compute_all_risk` | Risk scores |
| FR14 alert status | `alert`, `trg_alert_status_flow` | Alerts |
| FR15 reports | `queries.sql` | Reports |
| FR16 integrity | CHECK, UNIQUE, FOREIGN KEY, triggers | all forms |

## Demo in five minutes

1. **Live map**: move the slider to 5 December and press Play. Two tankers meet at
   sea and both trackers go dark.
2. **FV Blue Marlin Star** (Vessels): it goes dark inside the Astola reserve. Its owner
   is a suspected shell company under Meridian Apex Holdings.
3. **Companies**: Meridian Apex Holdings controls five ships through shell companies.
4. **Position data**: import `data/sample-ais.csv`. MT Falcon Crest, missing since
   18 December, reappears. The trigger closes its open gap.
5. **Inspections**: record a failed inspection. The alert and the new risk score are
   saved in the same transaction.
6. **Reports**: open any report and select *Show the SQL*.

## About the data

All vessels, companies and authorities are invented, and the tracks are simulated.
IMO numbers deliberately fail the official check-digit rule so they cannot match a
real ship. Zone borders are approximate. Real AIS data can be loaded as CSV with
`npm run import -- file.csv` (vessels are matched by MMSI). Coastlines: Natural
Earth, public domain.

## Known limits

- Zones are rectangles, and a zone cannot cross the 180° meridian.
- During a gap a ship's real path is unknown, so a straight line is assumed.
- "Still dark" is measured against the newest position in the database, not
  today's date, because the AIS data is a one-time copy.

## Team

Shahzaib Ali, Syed Muhammad Usman Shah, Muhammad Nouman Majeed, Mudassir Azam
