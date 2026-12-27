# Detection (FR6 - FR11)

Files: `database/04_detection.sql`, `09_seed_detection.sql`, `server/routes/detection.js`,
`server/ais-import.js`, pages *Live map*, *Signal gaps*, *Encounters*, *Protected zones*,
*Ports and visits*, *Position data*.

## Signal gaps

```
INSERT position_ping
  → trg_ping_detect_gap → sp_process_ping
       compares the new ping with the one before it
       too long? → INSERT signal_gap
                     → trg_gap_raise_alert → INSERT alert
```

- **How long is too long?** 6 hours in open sea (`gap_threshold_hours`). If the silence
  touches a protected zone, the zone's own `max_silence_hours` applies when it is stricter.
- **Which zone?** FR9 covers gaps that start in, end in or lie within a zone.
  `fn_gap_zone` checks 21 points on the straight line from the last to the next ping.
  FV Golden Tuna is caught this way: it went dark south of a reserve and
  reappeared north of it.
- **Late pings.** AIS data can arrive out of order. If a ping falls inside a recorded
  gap, the gap is shortened, or removed together with its alert.
- **Still silent.** A trigger only fires when a ping arrives. A ship that never comes back
  sends none, so `sp_scan_silent_vessels` opens a gap with `gap_end = NULL`. The
  trigger closes it when the ship reappears.

| | Shorter than 12 h | 12 h or more |
|---|---|---|
| Outside zones | Low | Medium |
| Touches a zone | High | Critical |

## Encounters

`sp_detect_encounters` **self-joins** `position_ping` to find two ships within 500 m at
about the same time, away from ports. A **cursor** then walks through these pairs and
joins neighbouring ones into one meeting. Meetings under 2 hours are ignored.

If both trackers are off there are no pings to compare. When a pair is close before and
after a gap, and neither ship was seen elsewhere meanwhile, it counts as one meeting and
`signal_off_flag` is set.

Running detection twice gives the same result: a known encounter is widened, not
inserted again.

## Zone violations

`vw_zone_incursion` lists each day a ship was seen inside a zone. Any presence in an
exclusion or military zone is a violation. In reserves, passing through is allowed, but a
fishing vessel slower than 5 knots is probably fishing.

## Importing AIS data

`npm run import -- file.csv`, or the *Position data* page. Required columns: `mmsi`,
`timestamp` (or `BaseDateTime`), `latitude`, `longitude`. Optional: `speed` (or `SOG`),
`heading`. Rows are sorted by time and inserted in one transaction. Duplicates, unknown
ships and invalid coordinates are counted and skipped.
